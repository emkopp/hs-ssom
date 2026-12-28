// Class and year lists, placements, and filtering by them, against DynamoDB Local
// (docs/specs/004-roles-and-admin/data-model.md).
//
// The table is shared by every test, so each test looks only at its own entries.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { Placement, Role } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPeopleStore } from '../../src/data/people.ts';

const TABLE = 'hs-ssom-local-people';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

let clock = Date.parse('2026-12-08T12:00:00.000Z');
const store = createPeopleStore({ client, tableName: TABLE, now: () => new Date((clock += 1000)) });

const request = () => ({ actorId: 'admin-1', idempotencyKey: randomUUID() });

async function entry(kind: 'class' | 'year', name: string, retired = false, order = 1) {
  const id = randomUUID();
  await store.saveEntry({
    ...request(),
    kind,
    id,
    name,
    retired,
    ...(kind === 'year' ? { order } : {}),
  });
  return id;
}

/** An approved person with these roles. */
async function member(roles: Role[]): Promise<string> {
  const userId = randomUUID();
  await store.createIfAbsent({ userId, email: `person.${userId}@example.com` });
  await store.setName(userId, 'Ada', randomUUID());
  await store.decide({
    ...request(),
    userId,
    version: 2,
    decision: 'approve',
    role: roles[0]!,
  });
  await store.changeRoles({ ...request(), userId, version: 3, roles });
  return userId;
}

const place = (userId: string, placements: Placement[], version = 4) =>
  store.changePlacements({ ...request(), userId, version, placements });
const invalid = { status: 400, code: 'invalid_request' };

describe('the lists', () => {
  it('adds, renames, and retires, with classes by name', async () => {
    const b = await entry('class', 'zz-b');
    const a = await entry('class', 'zz-a');
    await store.saveEntry({ ...request(), kind: 'class', id: b, name: 'zz-c', retired: true });
    const mine = (await store.entries('class')).filter((one) =>
      ([a, b] as string[]).includes(one.id),
    );
    expect(mine).toEqual([
      { id: a, name: 'zz-a', retired: false },
      { id: b, name: 'zz-c', retired: true },
    ]);
    expect(await store.entry('class', b)).toEqual(mine[1]);
  });

  it('gives years in their order', async () => {
    const second = await entry('year', 'A', false, 902);
    const first = await entry('year', 'B', false, 901);
    const mine = (await store.entries('year')).filter((one) =>
      ([first, second] as string[]).includes(one.id),
    );
    expect(mine.map((one) => one.id)).toEqual([first, second]);
  });

  it('does not apply a repeated request over a later change', async () => {
    const id = randomUUID();
    const input = { ...request(), kind: 'class' as const, id, name: 'First', retired: false };
    await store.saveEntry(input);
    await store.saveEntry({ ...request(), kind: 'class', id, name: 'Later', retired: false });
    await store.saveEntry(input);
    expect(await store.entry('class', id)).toMatchObject({ name: 'Later' });
  });
});

describe('an entry that is being deleted', () => {
  const marked = async (kind: 'class' | 'year') => {
    const id = randomUUID();
    await client.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          pk: kind === 'class' ? 'LIST#CLASS' : 'LIST#YEAR',
          sk: id,
          name: 'Going',
          retired: true,
          ...(kind === 'year' ? { order: 1 } : {}),
          deleting: { requestKey: 'key-1', by: 'admin-1', at: 'now', state: 'x' },
        },
      }),
    );
    return id;
  };

  it('says so, and nothing more about the delete', async () => {
    const id = await marked('class');
    const expected = { id, name: 'Going', retired: true, deleting: true };
    expect(await store.entry('class', id)).toEqual(expected);
    expect(await store.entries('class')).toContainEqual(expected);
  });

  it.each(['class', 'year'] as const)('cannot be renamed or restored: %s', async (kind) => {
    const id = await marked(kind);
    await expect(
      store.saveEntry({ ...request(), kind, id, name: 'Back', retired: false, order: 1 }),
    ).rejects.toMatchObject({ status: 409, code: 'conflict' });
    expect(await store.entry(kind, id)).toMatchObject({ name: 'Going', deleting: true });
  });
});

describe('placements', () => {
  let classId: string;
  let otherClass: string;
  let yearId: string;
  let retired: string;
  beforeAll(async () => {
    classId = await entry('class', '2026-27');
    otherClass = await entry('class', '2027-28');
    yearId = await entry('year', 'First year');
    retired = await entry('class', 'Old', true);
  });

  it('places a student once, and records it', async () => {
    const userId = await member(['student']);
    const placements = [{ classId, yearId }];
    expect(await place(userId, placements)).toMatchObject({ placements, version: 5 });
    expect((await store.changes(userId))[0]).toMatchObject({
      action: 'placements',
      before: { placements: [] },
      after: { placements },
    });
    await expect(
      place(userId, [...placements, { classId: otherClass, yearId }], 5),
    ).rejects.toMatchObject(invalid);
  });

  it('places a teacher more than once', async () => {
    const userId = await member(['teacher']);
    const both = [
      { classId, yearId },
      { classId: otherClass, yearId },
    ];
    expect(await place(userId, both)).toMatchObject({ placements: both });
  });

  it.each<[string, () => Placement[]]>([
    ['an unknown class', () => [{ classId: randomUUID(), yearId }]],
    ['an unknown year', () => [{ classId, yearId: randomUUID() }]],
    ['a retired class', () => [{ classId: retired, yearId }]],
    ['a year given as a class', () => [{ classId: yearId, yearId }]],
  ])('refuses %s', async (_what, placements) => {
    const userId = await member(['student']);
    await expect(place(userId, placements())).rejects.toMatchObject(invalid);
  });

  it('keeps a placement whose class was later retired', async () => {
    const leaving = await entry('class', 'Leaving');
    const userId = await member(['teacher']);
    await place(userId, [{ classId: leaving, yearId }]);
    await store.saveEntry({
      ...request(),
      kind: 'class',
      id: leaving,
      name: 'Leaving',
      retired: true,
    });
    const kept = [
      { classId: leaving, yearId },
      { classId, yearId },
    ];
    expect(await place(userId, kept, 5)).toMatchObject({ placements: kept });
  });

  it('refuses a guest', async () => {
    const userId = await member(['guest']);
    await expect(place(userId, [{ classId, yearId }])).rejects.toMatchObject(invalid);
  });

  it('clears them when the roles no longer allow them', async () => {
    const userId = await member(['teacher']);
    const both = [
      { classId, yearId },
      { classId: otherClass, yearId },
    ];
    await place(userId, both);
    expect(
      await store.changeRoles({ ...request(), userId, version: 5, roles: ['student'] }),
    ).toMatchObject({ placements: [] });

    await place(userId, [both[0]!], 6);
    expect(
      await store.changeRoles({ ...request(), userId, version: 7, roles: ['guest'] }),
    ).toMatchObject({ placements: [] });
  });

  it('filters the member list by class and year, together in one placement', async () => {
    const year2 = await entry('year', 'Second year', false, 2);
    const one = await member(['teacher']);
    await place(one, [
      { classId, yearId },
      { classId: otherClass, yearId: year2 },
    ]);

    const ids = async (filter: { classId?: string; yearId?: string }) =>
      (await store.members({ status: 'approved', ...filter, pageSize: 1000 })).people.map(
        (person) => person.userId,
      );
    expect(await ids({ classId })).toContain(one);
    expect(await ids({ yearId: year2 })).toContain(one);
    expect(await ids({ classId: otherClass, yearId: year2 })).toContain(one);
    expect(await ids({ classId, yearId: year2 })).not.toContain(one);
  });
});
