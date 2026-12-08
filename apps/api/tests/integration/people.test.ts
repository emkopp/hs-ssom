// People storage against DynamoDB Local (specs/004-roles-and-admin/data-model.md). Start it
// first with "docker compose up -d", then run "npm run test:integration".
//
// The table is shared by every test, so each test uses its own people.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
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
  // Imported by a variable path, because the script is outside this package.
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

const NOW = new Date('2026-12-08T12:00:00.000Z');
const store = createPeopleStore({ client, tableName: TABLE, now: () => NOW });

const newPerson = () => {
  const userId = randomUUID();
  return { userId, email: `person.${userId}@example.com` };
};
const item = async (pk: string, sk: string) =>
  (await client.send(new GetCommand({ TableName: TABLE, Key: { pk, sk }, ConsistentRead: true })))
    .Item;
const profile = (userId: string) => item(`PERSON#${userId}`, 'PROFILE');

describe('creating a person', () => {
  it('stores a new person with no roles and no queue place', async () => {
    const person = newPerson();
    expect(
      await store.createIfAbsent({ ...person, email: ` ${person.email.toUpperCase()} ` }),
    ).toBe(true);
    expect(await profile(person.userId)).toEqual({
      pk: `PERSON#${person.userId}`,
      sk: 'PROFILE',
      userId: person.userId,
      email: person.email,
      nameKey: person.email,
      status: 'new',
      roles: [],
      placements: [],
      createdAt: NOW.toISOString(),
      version: 1,
    });
  });

  it('can store an approved guest, as the import does', async () => {
    const person = newPerson();
    await store.createIfAbsent({ ...person, status: 'approved', roles: ['guest'] });
    expect(await store.get(person.userId)).toMatchObject({ status: 'approved', roles: ['guest'] });
  });

  it('never overwrites a record', async () => {
    const person = newPerson();
    await store.createIfAbsent({ ...person, status: 'approved', roles: ['guest'] });
    expect(await store.createIfAbsent(person)).toBe(false);
    expect(await store.get(person.userId)).toMatchObject({ status: 'approved' });
  });
});

describe('reading a person', () => {
  it('finds nothing for an unknown account', async () => {
    expect(await store.get(randomUUID())).toBeUndefined();
  });

  it('finds a person by address, in any letter case', async () => {
    const person = newPerson();
    await store.createIfAbsent(person);
    expect((await store.findByEmail(person.email.toUpperCase()))?.userId).toBe(person.userId);
    expect(await store.findByEmail(`x${person.email}`)).toBeUndefined();
  });
});

describe('listing by status', () => {
  it('holds each person under their status', async () => {
    const person = newPerson();
    await store.createIfAbsent(person);
    const ids = async (status: 'new' | 'approved') =>
      (await store.listByStatus(status)).map((one) => one.userId);
    expect(await ids('new')).toContain(person.userId);
    expect(await ids('approved')).not.toContain(person.userId);
  });
});

describe('giving a name', () => {
  it('puts a new person in the queue', async () => {
    const person = newPerson();
    await store.createIfAbsent(person);
    expect(await store.setName(person.userId, 'Ada Lovelace')).toMatchObject({
      name: 'Ada Lovelace',
      status: 'waiting',
      version: 2,
    });
    expect(await profile(person.userId)).toMatchObject({
      queue: 'waiting',
      queuedAt: NOW.toISOString(),
      nameKey: 'ada lovelace',
    });
  });

  it('leaves an approved person approved', async () => {
    const person = newPerson();
    await store.createIfAbsent({ ...person, status: 'approved', roles: ['guest'] });
    await store.setName(person.userId, 'Grace');
    const stored = await profile(person.userId);
    expect(stored).toMatchObject({ status: 'approved', name: 'Grace' });
    expect(stored).not.toHaveProperty('queue');
  });

  it('refuses an account with no record', async () => {
    await expect(store.setName(randomUUID(), 'Nobody')).rejects.toMatchObject({ status: 404 });
  });
});

describe('making an administrator', () => {
  const count = async () => Number((await item('COUNT#ADMIN', 'COUNT'))?.total ?? 0);

  it('adds the role, counts it, and records the change, only once', async () => {
    const person = newPerson();
    await store.createIfAbsent({ ...person, status: 'approved', roles: ['guest'] });
    const before = await count();

    expect(await store.makeAdministrator(person.userId, 'owner')).toBe(true);
    expect(await store.makeAdministrator(person.userId, 'owner')).toBe(false);

    expect(await store.get(person.userId)).toMatchObject({
      status: 'approved',
      roles: ['guest', 'administrator'],
      version: 2,
    });
    expect(await count()).toBe(before + 1);
    expect(await store.changes(person.userId)).toEqual([
      expect.objectContaining({ actor: 'owner', action: 'make-administrator' }),
    ]);
  });
});
