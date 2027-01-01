// Attaching people to built classes, copying them, and what removes them, against DynamoDB
// Local (docs/specs/024-class-builder/research.md R3 and R4).
//
// The tables are shared by every test, so each test looks only at its own entries.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import type { AttachAs, Role, Status } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDeleteStore } from '../../src/data/class-delete.ts';
import { createMemoryFileStore } from '../../src/data/files.ts';
import { createOfferingStore, OFFERING_LIST } from '../../src/data/offerings.ts';
import { createPeopleStore, LIST_KEYS, memberKey, membershipKey } from '../../src/data/people.ts';

const TABLE = 'hs-ssom-local-people';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const real = DynamoDBDocumentClient.from(raw);

/** Run once, just before the next transaction is sent: something that happens meanwhile. */
let meanwhile: (() => Promise<unknown>) | undefined;
/** The size of every transaction sent. */
let sizes: number[] = [];

/**
 * The client every store here uses. DynamoDB Local does not enforce IAM, so this stands in
 * for the functions' rights: none of them may use ConditionCheck.
 */
const client = {
  send: async (command: object) => {
    if (command instanceof TransactWriteCommand) {
      const items = command.input.TransactItems ?? [];
      if (items.some((item) => item.ConditionCheck)) {
        throw new Error('ConditionCheck is not allowed.');
      }
      sizes.push(items.length);
      const first = meanwhile;
      meanwhile = undefined;
      await first?.();
    }
    return real.send(command as never);
  },
} as unknown as DynamoDBDocumentClient;

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

const offerings = createOfferingStore({ client, tableName: TABLE });
const people = createPeopleStore({ client, tableName: TABLE });
const request = () => ({ actorId: 'admin-1', idempotencyKey: randomUUID() as string });

const put = (Item: Record<string, unknown>) =>
  real.send(new PutCommand({ TableName: TABLE, Item }));
const itemOf = async (key: { pk: string; sk: string }) =>
  (await real.send(new GetCommand({ TableName: TABLE, Key: key, ConsistentRead: true }))).Item;

/** Both sides of an attachment, which must always be there or not together. */
async function sides(userId: string, offeringId: string) {
  const [one, other] = await Promise.all([
    itemOf(membershipKey(userId, offeringId)),
    itemOf(memberKey(offeringId, userId)),
  ]);
  expect(one === undefined).toBe(other === undefined);
  if (one) expect(other).toMatchObject({ as: one.as, addedBy: one.addedBy });
  return one?.as as AttachAs | undefined;
}

async function person(
  roles: Role[] = ['student'],
  { status = 'approved' as Status, name = 'Ada' } = {},
) {
  const userId: string = randomUUID();
  await put({
    pk: `PERSON#${userId}`,
    sk: 'PROFILE',
    userId,
    email: `person.${userId}@example.com`,
    name,
    nameKey: name.toLowerCase(),
    status,
    roles,
    placements: [],
    createdAt: '2026-12-08T12:00:00.000Z',
    version: 1,
  });
  return userId;
}

/** A class, written straight to the table. */
async function offering(over: Record<string, unknown> = {}) {
  const id: string = randomUUID();
  await put({
    pk: OFFERING_LIST,
    sk: id,
    programId: randomUUID(),
    yearId: randomUUID(),
    termId: randomUUID(),
    closed: false,
    version: 1,
    ...over,
  });
  return id;
}

const versionOf = async (userId: string) => (await people.get(userId))!.version;

async function attach(userId: string, offeringId: string, as: AttachAs = 'student') {
  const version = await versionOf(userId);
  return offerings.attach({ ...request(), userId, offeringId, as, version });
}
const detach = async (userId: string, offeringId: string) =>
  offerings.detach({ ...request(), userId, offeringId, version: await versionOf(userId) });

/** Writes the two items of a class a person is in, without the store's checks. */
async function already(userId: string, offeringId: string, as: AttachAs = 'student') {
  const kept = { as, addedAt: '2026-12-08T12:00:00.000Z', addedBy: 'admin-1' };
  await put({ ...membershipKey(userId, offeringId), ...kept });
  await put({ ...memberKey(offeringId, userId), ...kept });
}

const CONFLICT = { status: 409, code: 'conflict' };
const REFUSED = { status: 400, code: 'invalid_request' };
const NOT_FOUND = { status: 404, code: 'not_found' };

describe('adding and removing a person', () => {
  it('writes both sides, the history, and the new version together', async () => {
    const [userId, offeringId] = [await person(['teacher']), await offering()];
    const added = await attach(userId, offeringId, 'teacher');
    expect(added.version).toBe(2);
    expect(await sides(userId, offeringId)).toBe('teacher');
    expect(await offerings.attachment(userId, offeringId)).toBe('teacher');
    expect(await offerings.attachments(userId)).toEqual([{ offeringId, as: 'teacher' }]);
    expect((await offerings.people(offeringId)).map((one) => [one.userId, one.as])).toEqual([
      [userId, 'teacher'],
    ]);

    await detach(userId, offeringId);
    expect(await sides(userId, offeringId)).toBeUndefined();
    expect(await offerings.people(offeringId)).toEqual([]);
    expect((await people.changes(userId)).map((one) => [one.action, one.offering])).toEqual([
      ['class-remove', { id: offeringId, as: 'teacher' }],
      ['class-add', { id: offeringId, as: 'teacher' }],
    ]);
  });

  it('changes nothing for the same again, or for removing one who is not there', async () => {
    const [userId, offeringId] = [await person(), await offering()];
    await attach(userId, offeringId);
    expect(await attach(userId, offeringId)).toMatchObject({ version: 2 });
    const other = await offering();
    expect(await detach(userId, other)).toMatchObject({ version: 2 });
    expect(await people.changes(userId)).toHaveLength(1);
  });

  it('changes how a person is in a class', async () => {
    const [userId, offeringId] = [await person(['teacher', 'student']), await offering()];
    await attach(userId, offeringId, 'student');
    await attach(userId, offeringId, 'teacher');
    expect(await sides(userId, offeringId)).toBe('teacher');
  });

  it('answers a repeated request without writing twice, and refuses its key for another', async () => {
    const [userId, offeringId] = [await person(), await offering()];
    const input = { ...request(), userId, offeringId, as: 'student' as const, version: 1 };
    await offerings.attach(input);
    expect(await offerings.attach(input)).toMatchObject({ version: 2 });
    await expect(
      offerings.attach({ ...input, offeringId: await offering() }),
    ).rejects.toMatchObject({ code: 'idempotency_key_reused' });
  });

  it.each<[string, Role[], Status, AttachAs]>([
    ['not approved', ['student'], 'suspended', 'student'],
    ['waiting', ['student'], 'waiting', 'student'],
    ['a teacher without the role', ['student'], 'approved', 'teacher'],
    ['a student without the role', ['teacher'], 'approved', 'student'],
    ['a guest', ['guest'], 'approved', 'student'],
  ])('refuses someone %s, and writes nothing', async (_who, roles, status, as) => {
    const [userId, offeringId] = [await person(roles, { status }), await offering()];
    await expect(
      offerings.attach({ ...request(), userId, offeringId, as, version: 1 }),
    ).rejects.toMatchObject(REFUSED);
    expect(await sides(userId, offeringId)).toBeUndefined();
    expect(await versionOf(userId)).toBe(1);
  });

  it('refuses an old version, an unknown person, and a class that is not there', async () => {
    const [userId, offeringId] = [await person(), await offering()];
    const base = { userId, offeringId, as: 'student' as const };
    await expect(offerings.attach({ ...request(), ...base, version: 2 })).rejects.toMatchObject(
      CONFLICT,
    );
    await expect(
      offerings.attach({ ...request(), ...base, userId: randomUUID(), version: 1 }),
    ).rejects.toMatchObject(NOT_FOUND);
    await expect(
      offerings.attach({ ...request(), ...base, offeringId: randomUUID(), version: 1 }),
    ).rejects.toMatchObject(NOT_FOUND);
    const hidden = await offering({ from: { classId: 'c', yearId: 'y' } });
    await expect(
      offerings.attach({ ...request(), ...base, offeringId: hidden, version: 1 }),
    ).rejects.toMatchObject(NOT_FOUND);
  });

  it('allows a closed class', async () => {
    const [userId, offeringId] = [await person(), await offering({ closed: true })];
    await attach(userId, offeringId);
    expect(await sides(userId, offeringId)).toBe('student');
  });

  it('refuses the 41st class of a person, but not a change to one of the 40', async () => {
    const userId = await person(['student', 'teacher']);
    const held: string[] = [];
    for (let one = 0; one < 40; one += 1) {
      const id = await offering();
      await already(userId, id);
      held.push(id);
    }
    const next = await offering();
    await expect(attach(userId, next)).rejects.toMatchObject({ code: 'too_many_classes' });
    expect(await sides(userId, next)).toBeUndefined();
    await attach(userId, held[0]!, 'teacher');
    expect(await sides(userId, held[0]!)).toBe('teacher');
  });

  it('refuses the 201st person of a class', async () => {
    const offeringId = await offering();
    for (let one = 0; one < 200; one += 1) await already(randomUUID(), offeringId);
    await expect(attach(await person(), offeringId)).rejects.toMatchObject({ code: 'class_full' });
  });

  it('is refused whole when the class is closed to it meanwhile', async () => {
    const [userId, offeringId] = [await person(), await offering()];
    meanwhile = async () => {
      const held = await itemOf({ pk: OFFERING_LIST, sk: offeringId });
      await put({ ...held, deleting: { requestKey: 'k', by: 'a', at: 'now' } });
    };
    await expect(attach(userId, offeringId)).rejects.toMatchObject(CONFLICT);
    expect(await sides(userId, offeringId)).toBeUndefined();
    expect(await versionOf(userId)).toBe(1);
  });

  it('is refused against a class that is being deleted, and the delete counts the person', async () => {
    const remover = createDeleteStore({
      client,
      peopleTable: TABLE,
      coursesTable: 'hs-ssom-local-courses',
      people,
      files: createMemoryFileStore(),
      wait: async () => undefined,
    });
    const [userId, offeringId] = [await person(), await offering({ closed: true })];
    await attach(userId, offeringId);
    await expect(
      remover.remove({
        kind: 'offering',
        id: offeringId,
        state: 'x'.repeat(32),
        actorId: 'admin-1',
        requestKey: 'k',
      }),
    ).rejects.toMatchObject({ code: 'people_attached' });
    expect(await sides(userId, offeringId)).toBe('student');
  });
});

describe('what removes people from classes', () => {
  async function inClasses(userId: string, count: number, as: AttachAs) {
    const ids: string[] = [];
    for (let one = 0; one < count; one += 1) {
      const id = await offering();
      await already(userId, id, as);
      ids.push(id);
    }
    return ids;
  }

  it('a change of roles removes both sides of the roles no longer held, and keeps the rest', async () => {
    const userId = await person(['teacher', 'student']);
    const taught = await inClasses(userId, 20, 'teacher');
    const studied = await inClasses(userId, 20, 'student');
    sizes = [];
    // A new administrator too: 40 classes, and still one transaction under 100 items.
    await people.changeRoles({
      ...request(),
      userId,
      version: 1,
      roles: ['administrator', 'student'],
    });
    expect(Math.max(...sizes)).toBeLessThan(100);
    for (const id of taught) expect(await sides(userId, id)).toBeUndefined();
    for (const id of studied) expect(await sides(userId, id)).toBe('student');
    expect((await people.changes(userId)).map((one) => one.action)).toEqual(['roles']);
  });

  it('a change of roles that loses every class role is one transaction at the limit', async () => {
    const userId = await person(['teacher']);
    const ids = await inClasses(userId, 40, 'teacher');
    sizes = [];
    await people.changeRoles({ ...request(), userId, version: 1, roles: ['guest'] });
    expect(sizes).toHaveLength(1);
    expect(sizes[0]).toBeLessThan(100);
    expect(await offerings.attachments(userId)).toEqual([]);
    expect(await sides(userId, ids[39]!)).toBeUndefined();
  });

  it('suspending keeps them', async () => {
    const userId = await person(['student']);
    const [id] = await inClasses(userId, 1, 'student');
    await people.changeStatus({ ...request(), userId, version: 1, status: 'suspended' });
    expect(await sides(userId, id!)).toBe('student');
  });

  it('retiring removes them all', async () => {
    const userId = await person(['student']);
    const ids = await inClasses(userId, 2, 'student');
    expect(await people.retire(userId, 'owner')).toBe(true);
    for (const id of ids) expect(await sides(userId, id)).toBeUndefined();
  });
});

describe('copying the people of a class', () => {
  const copy = (offeringId: string, from: string, userIds: string[], who = request()) =>
    offerings.copy({ offeringId, from, userIds, ...who });
  const ids = (list: { userId: string }[]) => list.map((one) => one.userId).sort();

  it('shows who would be added, who is there, and who is left out, and writes nothing', async () => {
    const [from, to] = [await offering(), await offering()];
    const add = await person(['teacher'], { name: 'Bea' });
    const there = await person(['student'], { name: 'Cal' });
    const suspended = await person(['student'], { status: 'suspended' });
    const lost = await person(['guest']);
    const busy = await person(['student']);
    await already(add, from, 'teacher');
    for (const id of [there, suspended, lost, busy]) await already(id, from);
    await already(there, to, 'teacher');
    for (let one = 0; one < 39; one += 1) await already(busy, await offering());

    const preview = await offerings.previewCopy(to, from);
    expect(preview.add).toEqual([expect.objectContaining({ userId: add, as: 'teacher' })]);
    expect(ids(preview.already)).toEqual([there]);
    expect(preview.leftOut.map((one) => [one.userId, one.reason]).sort()).toEqual(
      [
        [suspended, 'not_approved'],
        [lost, 'role_lost'],
        [busy, 'too_many_classes'],
      ].sort(),
    );
    expect(await sides(add, to)).toBeUndefined();
    expect(await versionOf(add)).toBe(1);
  });

  it('adds those shown, each as before, and leaves the source and those there', async () => {
    const [from, to] = [await offering({ closed: true }), await offering()];
    const teacher = await person(['teacher']);
    const student = await person();
    const unseen = await person();
    const there = await person(['teacher', 'student']);
    await already(teacher, from, 'teacher');
    await already(student, from);
    await already(unseen, from);
    await already(there, from, 'teacher');
    await already(there, to, 'student');

    const result = await copy(to, from, [teacher, student, there, randomUUID()]);
    expect(ids(result.added)).toEqual([student, teacher].sort());
    expect(result.leftOut).toEqual([]);
    expect(await sides(teacher, to)).toBe('teacher');
    expect(await sides(student, to)).toBe('student');
    // Not shown, so not added; and one who is there keeps how they are there.
    expect(await sides(unseen, to)).toBeUndefined();
    expect(await sides(there, to)).toBe('student');
    expect(await sides(teacher, from)).toBe('teacher');
    expect(await people.changes(student)).toMatchObject([
      { action: 'class-add', offering: { id: to, as: 'student' } },
    ]);

    // The same class again adds nobody.
    const again = await copy(to, from, [teacher, student]);
    expect(again.added).toEqual([]);
    expect(await versionOf(student)).toBe(2);
  });

  it('answers a repeated request with those who are in the class now', async () => {
    const [from, to] = [await offering(), await offering()];
    const student = await person();
    await already(student, from);
    const who = request();
    await copy(to, from, [student], who);
    expect(ids((await copy(to, from, [student], who)).added)).toEqual([student]);
    expect(await versionOf(student)).toBe(2);
  });

  it('fills a class to 200 by name and says who did not fit', async () => {
    const [from, to] = [await offering(), await offering()];
    for (let one = 0; one < 199; one += 1) await already(randomUUID(), to);
    const first = await person(['student'], { name: 'Abe' });
    const second = await person(['student'], { name: 'Zed' });
    await already(first, from);
    await already(second, from);
    const result = await copy(to, from, [first, second]);
    expect(ids(result.added)).toEqual([first]);
    expect(result.leftOut).toMatchObject([{ userId: second, reason: 'class_full' }]);
    expect(await sides(second, to)).toBeUndefined();
  });

  it('copies 200 people in groups of 20, within 5 seconds', async () => {
    const [from, to] = [await offering(), await offering()];
    const everyone: string[] = [];
    for (let one = 0; one < 200; one += 1) {
      const userId = await person();
      await already(userId, from);
      everyone.push(userId);
    }
    sizes = [];
    const started = Date.now();
    const result = await copy(to, from, everyone);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(result.added).toHaveLength(200);
    expect(sizes).toHaveLength(10);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(82);
    for (const userId of [everyone[0]!, everyone[199]!]) {
      expect(await sides(userId, to)).toBe('student');
    }
  });

  it('stops on a change midway, leaves each person whole, and finishes when pressed again', async () => {
    const [from, to] = [await offering(), await offering()];
    const everyone: string[] = [];
    for (let one = 0; one < 45; one += 1) {
      const userId = await person(['student'], { name: `P${String(one).padStart(2, '0')}` });
      await already(userId, from);
      everyone.push(userId);
    }
    let writes = 0;
    const onSecond = async () => {
      writes += 1;
      if (writes === 2) {
        const held = await itemOf({ pk: `PERSON#${everyone[25]!}`, sk: 'PROFILE' });
        await put({ ...held, version: 9 });
      } else meanwhile = onSecond;
    };
    meanwhile = onSecond;
    await expect(copy(to, from, everyone)).rejects.toMatchObject(CONFLICT);
    const added = await Promise.all(everyone.map((userId) => sides(userId, to)));
    expect(added.filter(Boolean)).toHaveLength(20);

    const rest = await copy(to, from, everyone);
    expect(rest.added).toHaveLength(25);
    for (const userId of everyone) expect(await sides(userId, to)).toBe('student');
  });

  it('refuses a source or target that is not there', async () => {
    const id = await offering();
    await expect(offerings.previewCopy(id, randomUUID())).rejects.toMatchObject(NOT_FOUND);
    await expect(copy(randomUUID(), id, [])).rejects.toMatchObject(NOT_FOUND);
  });
});

describe('an ID that a program has', () => {
  const save = (id: string) => ({
    ...request(),
    id,
    version: 0,
    programId: '',
    yearId: '',
    termId: '',
    closed: false,
  });

  async function value(pk: string) {
    const id: string = randomUUID();
    await put({ pk, sk: id, name: 'Value', retired: false, order: 1 });
    return id;
  }

  it('is refused for a new class, whose files would be the program’s', async () => {
    const chosen = {
      programId: await value(LIST_KEYS.class),
      yearId: await value(LIST_KEYS.year),
      termId: await value(LIST_KEYS.term),
    };
    await expect(offerings.save({ ...save(chosen.programId), ...chosen })).rejects.toMatchObject(
      REFUSED,
    );
    expect(await itemOf({ pk: OFFERING_LIST, sk: chosen.programId })).toBeUndefined();
    const other = await value(LIST_KEYS.class);
    await expect(offerings.save({ ...save(other), ...chosen })).rejects.toMatchObject(REFUSED);
  });

  it('is refused the other way round: a program with a class’s ID', async () => {
    const id = await offering();
    await expect(
      people.saveEntry({ ...request(), kind: 'class', id, name: 'AA', retired: false }),
    ).rejects.toMatchObject(REFUSED);
    expect(await people.entry('class', id)).toBeUndefined();
  });
});
