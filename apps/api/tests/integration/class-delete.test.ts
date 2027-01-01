// Deleting a class or year level, against DynamoDB Local and files in memory
// (docs/specs/013-class-cleanup/research.md, R4). The clock is made up: waiting moves it on.
//
// The tables are shared by every test, so each test looks only at its own entries.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { STATUSES, type CourseListKind, type Status } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDeleteStore } from '../../src/data/class-delete.ts';
import { createMemoryFileStore, fileKey, pendingKey } from '../../src/data/files.ts';
import { createPeopleStore } from '../../src/data/people.ts';

const PEOPLE = 'hs-ssom-local-people';
const COURSES = 'hs-ssom-local-courses';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);
const files = createMemoryFileStore();
const people = createPeopleStore({ client, tableName: PEOPLE });

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

const LISTS = { class: 'LIST#CLASS', year: 'LIST#YEAR' } as const;
const put = (TableName: string, Item: Record<string, unknown>) =>
  client.send(new PutCommand({ TableName, Item }));

async function entry(kind: CourseListKind, over: Record<string, unknown> = {}) {
  const id: string = randomUUID();
  await put(PEOPLE, {
    pk: LISTS[kind],
    sk: id,
    name: 'Going',
    retired: true,
    ...(kind === 'year' ? { order: 1 } : {}),
    ...over,
  });
  return id;
}

async function placed(classId: string, yearId: string, status: Status = 'approved') {
  const userId: string = randomUUID();
  await put(PEOPLE, {
    pk: `PERSON#${userId}`,
    sk: 'PROFILE',
    userId,
    email: `person.${userId}@example.com`,
    name: 'Ada',
    nameKey: 'ada',
    status,
    roles: ['student'],
    placements: [{ classId, yearId }],
    createdAt: '2026-12-08T12:00:00.000Z',
    version: 1,
  });
  return userId;
}

const bytes = (length: number) => new Uint8Array(length);

/** A course with 2 weeks, 1 text, a syllabus, 2 files, one of them lost, and an upload. */
async function course(classId: string, yearId: string) {
  const pk = `COURSE#${classId}#${yearId}`;
  const uploadId = randomUUID();
  const textId = randomUUID();
  await put(COURSES, { pk, sk: 'OUTLINE', version: 1, sections: [{ id: 1 }, { id: 2 }] });
  await put(COURSES, { pk, sk: 'SYLLABUS', version: 1, body: 'words' });
  await put(COURSES, { pk, sk: `TEXT#${textId}`, version: 1, body: 'words' });
  await put(COURSES, { pk, sk: `UPLOAD#${uploadId}`, uploaderId: 'teacher-1' });
  files.put(fileKey(classId, yearId, randomUUID()), bytes(3));
  files.put(fileKey(classId, yearId, randomUUID()), bytes(4));
  files.put(pendingKey(uploadId), bytes(5));
  return { pk, uploadId, textId };
}

const itemsOf = async (pk: string) => {
  const { Items } = await client.send(
    new QueryCommand({
      TableName: COURSES,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': pk },
      ConsistentRead: true,
    }),
  );
  return Items ?? [];
};

/** Everything a course holds, to compare before and after. */
const contents = async (classId: string, yearId: string) => ({
  items: await itemsOf(`COURSE#${classId}#${yearId}`),
  files: await files.list(`files/${classId}/${yearId}/`),
});
const EMPTY = { items: [], files: [] };

const recordOf = async (kind: CourseListKind, id: string) => {
  const pk = kind === 'class' ? 'DELETED#CLASS' : 'DELETED#YEAR';
  const { Item } = await client.send(
    new GetCommand({ TableName: PEOPLE, Key: { pk, sk: id }, ConsistentRead: true }),
  );
  return Item;
};

interface Setup {
  duringWait?: () => Promise<unknown>;
  /** Called before every write and every removed file. */
  onChange?: () => void;
  /** Seconds that removing one file takes. */
  slow?: number;
}

function setup({ duringWait, onChange, slow = 0 }: Setup = {}) {
  let clock = Date.parse('2026-12-21T12:00:00.000Z');
  const waits: number[] = [];
  const watched = {
    send: (command: object) => {
      if (/^(Put|Delete|Transact)/.test(command.constructor.name)) onChange?.();
      return client.send(command as never);
    },
  } as unknown as DynamoDBDocumentClient;
  const store = createDeleteStore({
    client: watched,
    peopleTable: PEOPLE,
    coursesTable: COURSES,
    people,
    files: {
      list: files.list,
      remove: async (key) => {
        onChange?.();
        clock += slow * 1000;
        await files.remove(key);
      },
    },
    now: () => new Date(clock),
    wait: async (milliseconds) => {
      waits.push(milliseconds);
      clock += milliseconds;
      await duringWait?.();
    },
  });
  const remove = async (
    kind: CourseListKind,
    id: string,
    { state, key = randomUUID() as string }: { state?: string; key?: string } = {},
  ) =>
    store.remove({
      kind,
      id,
      state: state ?? (await store.material(kind, id)).state,
      actorId: 'admin-1',
      requestKey: key,
    });
  return { store, remove, waits };
}

const NOT_FOUND = { status: 404, code: 'not_found' };
const CONFLICT = { status: 409, code: 'conflict' };
const PLACED = { status: 409, code: 'people_placed' };

describe('what a delete would lose', () => {
  it('counts a class over all its year levels, and a year level over all classes', async () => {
    const [one, other] = [await entry('class'), await entry('class')];
    const [first, second] = [await entry('year'), await entry('year')];
    await course(one, first);
    await course(one, second);
    await course(other, first);
    await placed(one, first, 'suspended');
    const { store } = setup();
    const both = { weeks: 4, texts: 4, files: 4, deleting: false };
    expect(await store.material('class', one)).toMatchObject({ people: 1, ...both });
    expect(await store.material('year', first)).toMatchObject({ people: 1, ...both });
    expect(await store.material('class', other)).toMatchObject({
      people: 0,
      weeks: 2,
      texts: 2,
      files: 2,
    });
  });

  it('is refused for one that is active or not there', async () => {
    const { store } = setup();
    const active = await entry('class', { retired: false });
    await expect(store.material('class', active)).rejects.toMatchObject({
      status: 409,
      code: 'not_retired',
    });
    await expect(store.material('class', randomUUID())).rejects.toMatchObject(NOT_FOUND);
    // A class is not a year level.
    await expect(store.material('year', await entry('class'))).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('deleting a class', () => {
  it('removes everything of it at every year level, and nothing else', async () => {
    const [gone, kept] = [await entry('class'), await entry('class')];
    const [first, second] = [await entry('year'), await entry('year')];
    const uploads = [await course(gone, first), await course(gone, second)];
    await course(kept, first);
    const someone = await placed(kept, first);
    const before = {
      course: await contents(kept, first),
      person: await people.get(someone),
      entry: await people.entry('class', kept),
      years: [await people.entry('year', first), await people.entry('year', second)],
    };

    const { remove, waits } = setup();
    const key = randomUUID();
    expect(await remove('class', gone, { key })).toBe(true);

    expect(waits).toEqual([10_000]);
    expect(await contents(gone, first)).toEqual(EMPTY);
    expect(await contents(gone, second)).toEqual(EMPTY);
    for (const { uploadId } of uploads) expect(files.get(pendingKey(uploadId))).toBeUndefined();
    expect(await people.entry('class', gone)).toBeUndefined();
    expect({
      course: await contents(kept, first),
      person: await people.get(someone),
      entry: await people.entry('class', kept),
      years: [await people.entry('year', first), await people.entry('year', second)],
    }).toEqual(before);
    // Who and when, and no name.
    expect(await recordOf('class', gone)).toEqual({
      pk: 'DELETED#CLASS',
      sk: gone,
      startedBy: 'admin-1',
      startedAt: '2026-12-21T12:00:00.000Z',
      finishedBy: 'admin-1',
      finishedAt: '2026-12-21T12:00:10.000Z',
      requestKey: key,
    });
  });

  it('removes one that never had anything', async () => {
    const id = await entry('class');
    expect(await setup().remove('class', id)).toBe(true);
    expect(await people.entry('class', id)).toBeUndefined();
  });

  it('answers the same request again, and tells another that it is gone', async () => {
    const id = await entry('class');
    const { store, remove } = setup();
    const { state } = await store.material('class', id);
    const key = randomUUID();
    expect(await remove('class', id, { state, key })).toBe(true);
    expect(await remove('class', id, { state, key })).toBe(true);
    await expect(remove('class', id, { state })).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('refusing', () => {
  it.each(STATUSES)('while someone who is %s is placed', async (status) => {
    const [id, year] = [await entry('class'), await entry('year')];
    await course(id, year);
    const before = await contents(id, year);
    await placed(id, year, status);
    await expect(setup().remove('class', id)).rejects.toMatchObject({
      ...PLACED,
      message: '1 person is placed here.',
    });
    expect(await contents(id, year)).toEqual(before);
    expect(await people.entry('class', id)).not.toHaveProperty('deleting');
  });

  it('while it is active, or when it changed after it was shown', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    const { store, remove, waits } = setup();
    const { state } = await store.material('class', id);
    await course(id, year);
    const before = await contents(id, year);
    await expect(remove('class', id, { state })).rejects.toMatchObject(CONFLICT);

    const active = await entry('class', { retired: false });
    await expect(remove('class', active, { state })).rejects.toMatchObject({
      code: 'not_retired',
    });
    expect(waits).toEqual([]);
    expect(await contents(id, year)).toEqual(before);
    expect(await people.entry('class', id)).not.toHaveProperty('deleting');
  });

  it.each([
    ['a placement', PLACED, (id: string, year: string) => placed(id, year)],
    [
      'a course save',
      CONFLICT,
      (id: string, year: string) =>
        put(COURSES, { pk: `COURSE#${id}#${year}`, sk: 'OUTLINE', version: 2, sections: [] }),
    ],
    [
      'a new file',
      CONFLICT,
      async (id: string, year: string) => files.put(fileKey(id, year, 'late'), bytes(1)),
    ],
  ])('when %s arrives during the wait, and loses nothing', async (_what, refusal, arrives) => {
    const [id, year] = [await entry('class'), await entry('year')];
    await course(id, year);
    let arrived: unknown;
    const { remove } = setup({
      duringWait: async () => {
        await arrives(id, year);
        arrived = await contents(id, year);
      },
    });
    await expect(remove('class', id)).rejects.toMatchObject(refusal);
    expect(await contents(id, year)).toEqual(arrived);
    expect(await people.entry('class', id)).toEqual({ id, name: 'Going', retired: true });
  });

  it('keeps the entry closed while it waits', async () => {
    const id = await entry('class');
    let during: unknown;
    const { remove } = setup({
      duringWait: async () => {
        during = await people.entry('class', id);
      },
    });
    await remove('class', id);
    expect(during).toMatchObject({ deleting: true });
  });
});

describe('a delete that stops', () => {
  it('is finished by another request, wherever it stopped', async () => {
    let stopped = 0;
    for (let step = 1; ; step += 1) {
      const [id, year] = [await entry('class'), await entry('year')];
      const { uploadId } = await course(id, year);
      const { state } = await setup().store.material('class', id);
      let changes = 0;
      const failing = setup({
        onChange: () => {
          changes += 1;
          if (changes >= step) throw new Error('stopped');
        },
      });
      const first = await failing.remove('class', id, { state }).catch(() => 'stopped');
      if (first === true) break;
      stopped += 1;
      expect(first).toBe('stopped');
      // Until the very end it is still in the list, so it can be found and finished.
      expect(await people.entry('class', id)).toBeDefined();

      expect(await setup().remove('class', id, { state })).toBe(true);
      expect(await contents(id, year)).toEqual(EMPTY);
      expect(files.get(pendingKey(uploadId))).toBeUndefined();
      expect(await people.entry('class', id)).toBeUndefined();
    }
    // The mark, the check, 2 files, the upload, 4 items, and the entry.
    expect(stopped).toBe(10);
    // Longer than the usual 5 seconds: it runs a whole deletion for every change it makes.
  }, 30_000);

  it('checks again when it stopped before the second check', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    const stopping = setup({ duringWait: () => Promise.reject(new Error('stopped')) });
    await expect(stopping.remove('class', id)).rejects.toThrow('stopped');
    expect(await setup().store.material('class', id)).toMatchObject({ deleting: true });
    await placed(id, year);
    await expect(setup().remove('class', id)).rejects.toMatchObject(PLACED);
    expect(await people.entry('class', id)).not.toHaveProperty('deleting');
  });

  it('goes on with the same key when one request is not enough', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    for (let n = 0; n < 80; n += 1) files.put(fileKey(id, year, `${n}`), bytes(1));
    const { store, remove } = setup({ slow: 0.5 });
    const { state } = await store.material('class', id);
    const key = randomUUID();
    const answers: boolean[] = [];
    do answers.push(await remove('class', id, { state, key }));
    while (!answers.at(-1) && answers.length < 20);
    expect(answers.length).toBeGreaterThan(1);
    expect(answers.at(-1)).toBe(true);
    expect(await contents(id, year)).toEqual(EMPTY);
  });
});

describe('two administrators at once', () => {
  it('both end well, and nothing is left', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    await course(id, year);
    const { state } = await setup().store.material('class', id);
    const results = await Promise.allSettled([
      setup().remove('class', id, { state }),
      setup().remove('class', id, { state }),
    ]);
    expect(results.some((one) => one.status === 'fulfilled' && one.value)).toBe(true);
    for (const one of results) {
      if (one.status === 'rejected') expect(one.reason).toMatchObject(NOT_FOUND);
    }
    expect(await contents(id, year)).toEqual(EMPTY);
    expect(await people.entry('class', id)).toBeUndefined();
  });

  it('a late check never takes the mark off a delete that has begun', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    await course(id, year);
    const { state } = await setup().store.material('class', id);
    // While the first waits, the second does the whole check and stops after one file. What
    // the first then finds is not what was confirmed, but it must go on, not refuse.
    let removed = 0;
    const second = setup({
      onChange: () => {
        removed += 1;
        // Its own check, then one file.
        if (removed > 2) throw new Error('stopped');
      },
    });
    const first = setup({
      duringWait: async () => {
        await expect(second.remove('class', id, { state })).rejects.toThrow('stopped');
      },
    });
    expect(await first.remove('class', id, { state })).toBe(true);
    expect(await contents(id, year)).toEqual(EMPTY);
  });
});

describe('deleting a year level', () => {
  it('removes its courses in every class, and nothing else', async () => {
    const [one, other] = [await entry('class', { retired: false }), await entry('class')];
    const [gone, kept] = [await entry('year'), await entry('year')];
    await course(one, gone);
    await course(other, gone);
    await course(one, kept);
    const before = await contents(one, kept);
    expect(await setup().remove('year', gone)).toBe(true);
    expect(await contents(one, gone)).toEqual(EMPTY);
    expect(await contents(other, gone)).toEqual(EMPTY);
    expect(await contents(one, kept)).toEqual(before);
    expect(await people.entry('year', gone)).toBeUndefined();
    expect(await people.entry('class', one)).toBeDefined();
    expect(await people.entry('class', other)).toBeDefined();
    expect(await recordOf('year', gone)).toMatchObject({ sk: gone, startedBy: 'admin-1' });
  });

  it('is refused while anyone is placed in it, in any class', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    await placed(id, year, 'suspended');
    await placed(id, year);
    await expect(setup().remove('year', year)).rejects.toMatchObject({
      ...PLACED,
      message: '2 people are placed here.',
    });
  });

  it('works after its class was deleted, and at the same time', async () => {
    const [id, year] = [await entry('class'), await entry('year')];
    await course(id, year);
    expect(await setup().remove('class', id)).toBe(true);
    expect(await setup().remove('year', year)).toBe(true);

    const [id2, year2] = [await entry('class'), await entry('year')];
    await course(id2, year2);
    const results = await Promise.allSettled([
      setup().remove('class', id2),
      setup().remove('year', year2),
    ]);
    // One may see the other's work as a change and refuse, having lost nothing of its own.
    for (const one of results) {
      if (one.status === 'rejected') expect(one.reason).toMatchObject(CONFLICT);
    }
    for (const [kind, entryId] of [['class', id2] as const, ['year', year2] as const]) {
      if (await people.entry(kind, entryId)) {
        expect(await setup().remove(kind, entryId)).toBe(true);
      }
    }
    expect(await contents(id2, year2)).toEqual(EMPTY);
  });
});

// Built classes (docs/specs/024-class-builder/research.md R3).

async function offering(over: Record<string, unknown> = {}) {
  const id: string = randomUUID();
  await put(PEOPLE, {
    pk: 'LIST#OFFERING',
    sk: id,
    programId: randomUUID(),
    yearId: randomUUID(),
    termId: randomUUID(),
    closed: true,
    version: 1,
    ...over,
  });
  return id;
}

/** Material of a built class: one week, one text, a syllabus, a file, and an upload. */
async function material(id: string) {
  const pk = `COURSE#${id}`;
  const uploadId = randomUUID();
  await put(COURSES, { pk, sk: 'OUTLINE', version: 1, sections: [{ id: 1 }] });
  await put(COURSES, { pk, sk: 'SYLLABUS', version: 1, body: 'words' });
  await put(COURSES, { pk, sk: `TEXT#${randomUUID()}`, version: 1, body: 'words' });
  await put(COURSES, { pk, sk: `UPLOAD#${uploadId}`, uploaderId: 'teacher-1' });
  files.put(`files/${id}/${randomUUID()}`, bytes(3));
  files.put(pendingKey(uploadId), bytes(5));
  return uploadId;
}

const held = async (id: string) => ({
  items: await itemsOf(`COURSE#${id}`),
  files: await files.list(`files/${id}/`),
});
const offeringOf = async (id: string) =>
  (
    await client.send(
      new GetCommand({
        TableName: PEOPLE,
        Key: { pk: 'LIST#OFFERING', sk: id },
        ConsistentRead: true,
      }),
    )
  ).Item;
const member = (id: string) =>
  put(PEOPLE, { pk: `OFFERING#${id}`, sk: `MEMBER#${randomUUID()}`, as: 'student' });

async function removeClass(id: string, options: Setup = {}, state?: string) {
  const made = setup(options);
  return made.store.remove({
    kind: 'offering',
    id,
    state: state ?? (await made.store.material('offering', id)).state,
    actorId: 'admin-1',
    requestKey: randomUUID(),
  });
}

const ATTACHED = { status: 409, code: 'people_attached' };
const IN_USE = { status: 409, code: 'in_use' };

describe('deleting a built class', () => {
  it('says what would be lost, and removes all of it and nothing else', async () => {
    const [gone, kept] = [await offering(), await offering()];
    const uploadId = await material(gone);
    await material(kept);
    const before = await held(kept);
    expect(await setup().store.material('offering', gone)).toMatchObject({
      people: 0,
      weeks: 1,
      texts: 2,
      files: 1,
      deleting: false,
    });
    expect(await removeClass(gone)).toBe(true);
    expect(await held(gone)).toEqual(EMPTY);
    expect(files.get(pendingKey(uploadId))).toBeUndefined();
    expect(await offeringOf(gone)).toBeUndefined();
    expect(await held(kept)).toEqual(before);
  });

  it('is refused for an open one, and for one with people', async () => {
    const open = await offering({ closed: false });
    await expect(setup().store.material('offering', open)).rejects.toMatchObject({
      status: 409,
      code: 'not_closed',
    });
    await expect(removeClass(open, {}, 'a'.repeat(32))).rejects.toMatchObject({
      code: 'not_closed',
    });
    const id = await offering();
    await material(id);
    await member(id);
    const before = await held(id);
    await expect(removeClass(id)).rejects.toMatchObject(ATTACHED);
    expect(await held(id)).toEqual(before);
    expect(await offeringOf(id)).not.toHaveProperty('deleting');
  });

  it.each([
    ['someone is added', ATTACHED, (id: string) => member(id)],
    ['a file is added', CONFLICT, async (id: string) => files.put(`files/${id}/late`, bytes(1))],
  ])('stops when %s during the wait, and loses nothing', async (_what, refusal, arrives) => {
    const id = await offering();
    await material(id);
    await expect(removeClass(id, { duringWait: () => arrives(id) })).rejects.toMatchObject(refusal);
    expect((await held(id)).items).toHaveLength(4);
    expect(await offeringOf(id)).not.toHaveProperty('deleting');
  });

  it('is finished by another request when it stopped', async () => {
    const id = await offering();
    await material(id);
    const { state } = await setup().store.material('offering', id);
    await expect(
      removeClass(id, { duringWait: () => Promise.reject(new Error('stopped')) }, state),
    ).rejects.toThrow('stopped');
    expect(await offeringOf(id)).toHaveProperty('deleting');
    expect(await removeClass(id, {}, state)).toBe(true);
    expect(await held(id)).toEqual(EMPTY);
  });

  it('is not found while the move hides it', async () => {
    const id = await offering({ from: { classId: randomUUID(), yearId: randomUUID() } });
    await expect(setup().store.material('offering', id)).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('a program or year level that a class uses', () => {
  it.each([
    ['class', 'programId'],
    ['year', 'yearId'],
  ] as const)('cannot be deleted: %s', async (kind, field) => {
    const id = await entry(kind);
    await offering({ [field]: id, closed: false });
    await expect(setup().remove(kind, id)).rejects.toMatchObject(IN_USE);
    expect(await people.entry(kind, id)).not.toHaveProperty('deleting');
  });

  it.each([
    ['class', 'programId'],
    ['year', 'yearId'],
  ] as const)('is kept when a class is built during the wait: %s', async (kind, field) => {
    const id = await entry(kind);
    const other = await entry(kind === 'class' ? 'year' : 'class');
    await course(kind === 'class' ? id : other, kind === 'class' ? other : id);
    const refused = setup({ duringWait: () => offering({ [field]: id }) });
    await expect(refused.remove(kind, id)).rejects.toMatchObject(IN_USE);
    const [classId, yearId] = kind === 'class' ? [id, other] : [other, id];
    expect((await contents(classId, yearId)).items).toHaveLength(4);
    expect(await people.entry(kind, id)).not.toHaveProperty('deleting');
  });
});
