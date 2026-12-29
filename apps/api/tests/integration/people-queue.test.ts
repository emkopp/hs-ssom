// The approval queue and decisions against DynamoDB Local
// (docs/specs/004-roles-and-admin/data-model.md, research.md R6).
//
// The table is shared by every test, so each test looks only at its own people.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPeopleStore, type DecisionInput } from '../../src/data/people.ts';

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

async function applicant(name = 'Ada'): Promise<string> {
  const userId = randomUUID();
  await store.createIfAbsent({ userId, email: `person.${userId}@example.com` });
  await store.setName(userId, name, randomUUID());
  return userId;
}

/** The whole queue, page by page. */
async function everyoneWaiting(pageSize?: number) {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await store.queue({ cursor, pageSize });
    ids.push(...page.people.map((one) => one.userId));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return ids;
}

const decision = (userId: string, over: Partial<DecisionInput> = {}) =>
  ({
    actorId: 'admin-1',
    userId,
    version: 2,
    decision: 'approve',
    role: 'student',
    idempotencyKey: randomUUID(),
    ...over,
  }) as DecisionInput;

describe('the queue', () => {
  it('lists waiting people oldest first, across pages', async () => {
    const first = await applicant();
    const second = await applicant();
    const third = await applicant();
    const ids = (await everyoneWaiting(2)).filter((id) => [first, second, third].includes(id));
    expect(ids).toEqual([first, second, third]);
  });

  it('gives what an administrator needs to decide', async () => {
    const userId = await applicant('Grace');
    const { people } = await store.queue({ pageSize: 1000 });
    expect(people.find((one) => one.userId === userId)).toEqual({
      userId,
      name: 'Grace',
      email: `person.${userId}@example.com`,
      queuedAt: expect.any(String),
      version: 2,
    });
  });

  it('refuses a made-up cursor', async () => {
    await expect(store.queue({ cursor: 'nonsense' })).rejects.toMatchObject({ status: 400 });
  });

  // docs/specs/015-open-sign-up: what "people import" adds on production.
  it('takes a person added as new once they give their name', async () => {
    const userId = randomUUID();
    const email = `person.${userId}@example.com`;
    await store.createIfAbsent({ userId, email, status: 'new', roles: [] });
    expect(await everyoneWaiting()).not.toContain(userId);
    expect(await store.setName(userId, 'Ada', randomUUID())).toMatchObject({
      status: 'waiting',
      name: 'Ada',
    });
    expect(await everyoneWaiting()).toContain(userId);
  });
});

describe('a decision', () => {
  it('approves with the role, leaves the queue, and records it', async () => {
    const userId = await applicant();
    expect(await store.decide(decision(userId))).toMatchObject({
      status: 'approved',
      roles: ['student'],
      version: 3,
    });
    expect(await everyoneWaiting()).not.toContain(userId);
    expect(await store.changes(userId)).toEqual([
      expect.objectContaining({ actor: 'admin-1', action: 'approve' }),
    ]);
  });

  it('declines with no role, and can be approved later', async () => {
    const userId = await applicant();
    expect(
      await store.decide(decision(userId, { decision: 'decline' } as Partial<DecisionInput>)),
    ).toMatchObject({ status: 'declined', roles: [] });
    expect(await everyoneWaiting()).not.toContain(userId);
    expect(await store.decide(decision(userId, { version: 3 }))).toMatchObject({
      status: 'approved',
    });
  });

  it('gives the same answer to a repeated request, changing nothing', async () => {
    const userId = await applicant();
    const input = decision(userId);
    await store.decide(input);
    expect(await store.decide(input)).toMatchObject({ status: 'approved', version: 3 });
    expect(await store.changes(userId)).toHaveLength(1);
  });

  it('refuses a key used again for something else', async () => {
    const userId = await applicant();
    const input = decision(userId);
    await store.decide(input);
    await expect(store.decide({ ...input, userId: await applicant() })).rejects.toMatchObject({
      status: 409,
      code: 'idempotency_key_reused',
    });
  });

  it('refuses a stale version, and the second of two at once', async () => {
    const userId = await applicant();
    await expect(store.decide(decision(userId, { version: 1 }))).rejects.toMatchObject({
      code: 'conflict',
    });
    const results = await Promise.allSettled([
      store.decide(decision(userId)),
      store.decide(decision(userId)),
    ]);
    expect(results.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await store.changes(userId)).toHaveLength(1);
  });

  it('refuses someone who is not waiting', async () => {
    const userId = randomUUID();
    await store.createIfAbsent({ userId, email: `x.${userId}@example.com` });
    await expect(store.decide(decision(userId, { version: 1 }))).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('refuses an unknown person', async () => {
    await expect(store.decide(decision(randomUUID()))).rejects.toMatchObject({ status: 404 });
  });
});

describe('giving a name twice', () => {
  it('keeps the place in the queue', async () => {
    const userId = await applicant('Ada');
    const before = (await store.queue({ pageSize: 1000 })).people.find((p) => p.userId === userId);
    await store.setName(userId, 'Ada', randomUUID());
    const after = (await store.queue({ pageSize: 1000 })).people.find((p) => p.userId === userId);
    expect(after).toEqual(before);
  });
});
