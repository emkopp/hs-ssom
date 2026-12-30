// Completions, against DynamoDB Local (docs/specs/023-account-and-navigation, plan D8 and D9;
// FR-018, FR-019).
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb';
import { COMPLETIONS_MAX } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPeopleStore, type KeptCompletion } from '../../src/data/people.ts';

const TABLE = `hs-ssom-test-people-${randomUUID()}`;
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);

let clock = Date.parse('2026-12-08T12:00:00.000Z');
const store = createPeopleStore({ client, tableName: TABLE, now: () => new Date((clock += 1000)) });

const CLASS = randomUUID();
const OTHER_CLASS = randomUUID();
const YEAR = randomUUID();

const saveEntry = (kind: 'class' | 'year', id: string, name: string, retired = false) =>
  store.saveEntry({
    kind,
    id,
    name,
    retired,
    actorId: 'admin-1',
    idempotencyKey: randomUUID(),
  });

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const { localTables } = (await import(/* @vite-ignore */ modulePath)) as {
    localTables: CreateTableCommandInput[];
  };
  const people = localTables.find((table) => table.TableName === 'hs-ssom-local-people');
  await raw.send(new CreateTableCommand({ ...people!, TableName: TABLE }));
  await waitUntilTableExists({ client: raw, maxWaitTime: 30 }, { TableName: TABLE });
  await saveEntry('class', CLASS, 'Foundations');
  await saveEntry('class', OTHER_CLASS, 'Homiletics', true);
  await saveEntry('year', YEAR, 'Year 1');
});
afterAll(async () => {
  await raw.send(new DeleteTableCommand({ TableName: TABLE }));
  raw.destroy();
});

async function newPerson(): Promise<string> {
  const userId = randomUUID();
  await store.createIfAbsent({
    userId,
    email: `person.${userId}@example.com`,
    status: 'approved',
    roles: ['student'],
  });
  return userId;
}

const current = async (userId: string) => (await store.get(userId))!;

const adding = async (
  userId: string,
  over: Partial<Parameters<typeof store.addCompletion>[0]> = {},
) => ({
  actorId: 'admin-1',
  userId,
  version: (await current(userId)).version,
  classId: CLASS,
  yearId: YEAR,
  date: '2026-12-01',
  idempotencyKey: randomUUID(),
  ...over,
});
const add = async (userId: string, over: Partial<Parameters<typeof store.addCompletion>[0]> = {}) =>
  store.addCompletion(await adding(userId, over));

const removing = async (userId: string, completionId: string) => ({
  actorId: 'admin-2',
  userId,
  version: (await current(userId)).version,
  completionId,
  idempotencyKey: randomUUID(),
});

const code = (expected: string) => expect.objectContaining({ code: expected }) as Error;

describe('recording a completion', () => {
  it('keeps the names, both IDs, who and when, in one item, with history', async () => {
    const userId = await newPerson();
    const after = await add(userId, { semester: 'Fall 2026' });
    expect(after.version).toBe(2);
    expect(await store.completions(userId)).toEqual([
      {
        id: expect.any(String),
        classId: CLASS,
        className: 'Foundations',
        yearId: YEAR,
        yearName: 'Year 1',
        date: '2026-12-01',
        semester: 'Fall 2026',
        recordedBy: 'admin-1',
        recordedAt: expect.any(String),
      },
    ]);
    const { Item } = await client.send(
      new GetCommand({ TableName: TABLE, Key: { pk: `PERSON#${userId}`, sk: 'COMPLETIONS' } }),
    );
    expect((Item?.completions as unknown[]).length).toBe(1);
    const [change] = await store.changes(userId);
    expect(change).toMatchObject({
      actor: 'admin-1',
      action: 'completion-add',
      before: { status: 'approved', roles: ['student'] },
      after: { status: 'approved', roles: ['student'] },
    });
    // What was completed is not in the history.
    expect(JSON.stringify(change)).not.toContain('Foundations');
  });

  it('lists them newest first, and leaves out a semester that was not given', async () => {
    const userId = await newPerson();
    await add(userId, { date: '2025-06-01', semester: 'Spring 2025' });
    await add(userId, { date: '2026-12-01' });
    const list = await store.completions(userId);
    expect(list.map((one) => one.date)).toEqual(['2026-12-01', '2025-06-01']);
    expect(list[0]).not.toHaveProperty('semester');
  });

  it('is for an approved person only', async () => {
    const userId = await newPerson();
    await store.changeStatus({
      actorId: 'admin-1',
      userId,
      version: 1,
      status: 'suspended',
      idempotencyKey: randomUUID(),
    });
    await expect(add(userId)).rejects.toEqual(code('conflict'));
    const waiting = randomUUID();
    await store.createIfAbsent({
      userId: waiting,
      email: `${waiting}@example.com`,
      status: 'waiting',
    });
    await expect(add(waiting)).rejects.toEqual(code('conflict'));
    expect(await store.completions(userId)).toEqual([]);
    expect(await store.completions(waiting)).toEqual([]);
  });

  it('refuses someone unknown, a changed record, and a class that is not there', async () => {
    const userId = await newPerson();
    await expect(
      store.addCompletion({ ...(await adding(userId)), userId: randomUUID() }),
    ).rejects.toEqual(code('not_found'));
    await expect(add(userId, { version: 7 })).rejects.toEqual(code('conflict'));
    await expect(add(userId, { classId: randomUUID() })).rejects.toEqual(code('invalid_request'));
    await expect(add(userId, { yearId: randomUUID() })).rejects.toEqual(code('invalid_request'));
    expect(await store.completions(userId)).toEqual([]);
    expect((await current(userId)).version).toBe(1);
  });

  it('takes a retired class', async () => {
    const userId = await newPerson();
    await add(userId, { classId: OTHER_CLASS });
    expect((await store.completions(userId))[0]!.className).toBe('Homiletics');
  });

  it('refuses the same class, year, and semester twice, whatever capitals and spaces', async () => {
    const userId = await newPerson();
    await add(userId, { semester: 'Fall 2026' });
    await expect(add(userId, { semester: ' fall  2026', date: '2026-01-01' })).rejects.toEqual(
      code('already_recorded'),
    );
    // Another semester, or none, or another class is another completion.
    await add(userId, { semester: 'Spring 2027' });
    await add(userId);
    await add(userId, { classId: OTHER_CLASS, semester: 'Fall 2026' });
    await expect(add(userId)).rejects.toEqual(code('already_recorded'));
    expect(await store.completions(userId)).toHaveLength(4);
  });

  it('keeps one when the same is recorded twice at the same moment', async () => {
    const userId = await newPerson();
    const both = [await adding(userId), await adding(userId, { actorId: 'admin-2' })];
    const results = await Promise.allSettled(both.map((one) => store.addCompletion(one)));
    expect(results.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await store.completions(userId)).toHaveLength(1);
    expect((await current(userId)).version).toBe(2);
  });

  it('tells the later of two different ones that were made from the same page', async () => {
    const userId = await newPerson();
    const both = [await adding(userId), await adding(userId, { classId: OTHER_CLASS })];
    const results = await Promise.allSettled(both.map((one) => store.addCompletion(one)));
    // Made from the same page, so the later one is told, and neither is lost or mixed.
    expect(results.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    expect(await store.completions(userId)).toHaveLength(1);
  });

  it('does it once for a request that is sent again, also at the same moment', async () => {
    const userId = await newPerson();
    const request = await adding(userId);
    const [one, two] = await Promise.all([
      store.addCompletion(request),
      store.addCompletion(request),
    ]);
    expect(one.version).toBe(2);
    expect(two.version).toBe(2);
    expect((await store.addCompletion(request)).version).toBe(2);
    expect(await store.completions(userId)).toHaveLength(1);
    await expect(store.addCompletion({ ...request, date: '2026-11-01' })).rejects.toEqual(
      code('idempotency_key_reused'),
    );
  });

  it(`refuses number ${COMPLETIONS_MAX + 1}`, async () => {
    const userId = await newPerson();
    const completions: KeptCompletion[] = Array.from({ length: COMPLETIONS_MAX - 1 }, (_, i) => ({
      id: randomUUID(),
      classId: CLASS,
      className: 'Foundations',
      yearId: YEAR,
      yearName: 'Year 1',
      date: '2026-01-01',
      semester: `Semester ${i}`,
      recordedBy: 'admin-1',
      recordedAt: '2026-01-01T00:00:00.000Z',
    }));
    await client.send(
      new PutCommand({
        TableName: TABLE,
        Item: { pk: `PERSON#${userId}`, sk: 'COMPLETIONS', completions },
      }),
    );
    await add(userId);
    await expect(add(userId, { classId: OTHER_CLASS })).rejects.toEqual(code('conflict'));
    expect(await store.completions(userId)).toHaveLength(COMPLETIONS_MAX);
  });

  it('keeps the names when the class is renamed and then deleted', async () => {
    const userId = await newPerson();
    const passing = randomUUID();
    await saveEntry('class', passing, 'First name');
    await add(userId, { classId: passing });
    await saveEntry('class', passing, 'Second name', true);
    expect((await store.completions(userId))[0]!.className).toBe('First name');
    await client.send(
      new DeleteCommand({ TableName: TABLE, Key: { pk: 'LIST#CLASS', sk: passing } }),
    );
    expect(await store.entry('class', passing)).toBeUndefined();
    expect((await store.completions(userId))[0]!.className).toBe('First name');
  });
});

describe('removing a completion', () => {
  it('removes that one, with history, and keeps the item when it was the last', async () => {
    const userId = await newPerson();
    await add(userId, { semester: 'Fall 2026' });
    await add(userId, { semester: 'Spring 2027' });
    const [first, second] = await store.completions(userId);
    await store.removeCompletion(await removing(userId, first!.id));
    expect(await store.completions(userId)).toEqual([second]);
    const request = await removing(userId, second!.id);
    const after = await store.removeCompletion(request);
    expect(await store.completions(userId)).toEqual([]);
    expect((await store.changes(userId))[0]).toMatchObject({
      actor: 'admin-2',
      action: 'completion-remove',
    });
    // Sent again, it answers the same and changes nothing.
    expect((await store.removeCompletion(request)).version).toBe(after.version);
    const { Item } = await client.send(
      new GetCommand({ TableName: TABLE, Key: { pk: `PERSON#${userId}`, sk: 'COMPLETIONS' } }),
    );
    expect(Item?.completions).toEqual([]);
  });

  it('works whatever the person’s status, and leaves them in the queue', async () => {
    for (const status of ['new', 'waiting', 'declined', 'suspended'] as const) {
      const userId = await newPerson();
      await add(userId);
      const record = await client.send(
        new GetCommand({ TableName: TABLE, Key: { pk: `PERSON#${userId}`, sk: 'PROFILE' } }),
      );
      await client.send(new PutCommand({ TableName: TABLE, Item: { ...record.Item, status } }));
      const [one] = await store.completions(userId);
      const after = await store.removeCompletion(await removing(userId, one!.id));
      expect(after.status).toBe(status);
      expect(await store.completions(userId)).toEqual([]);
    }
  });

  it('refuses one that is not there, and a changed record', async () => {
    const userId = await newPerson();
    await add(userId);
    const [one] = await store.completions(userId);
    await expect(store.removeCompletion(await removing(userId, randomUUID()))).rejects.toEqual(
      code('not_found'),
    );
    await expect(
      store.removeCompletion({ ...(await removing(userId, one!.id)), version: 1 }),
    ).rejects.toEqual(code('conflict'));
    expect(await store.completions(userId)).toHaveLength(1);
  });
});
