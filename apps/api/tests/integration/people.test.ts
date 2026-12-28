// People storage against DynamoDB Local (docs/specs/004-roles-and-admin/data-model.md). Start it
// first with "docker compose up -d", then run "npm run test:integration".
//
// The table is shared by every test, so each test uses its own people.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { createHash, randomUUID } from 'node:crypto';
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
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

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

describe('joining with a provider', () => {
  const standing = { status: 'waiting', roles: [], placements: [] };

  it('writes the person, the reservation, and the record together', async () => {
    const { userId, email } = newPerson();
    const joined = await store.joinWithProvider({
      userId,
      email: ` ${email.toUpperCase()} `,
      name: 'Ada',
    });

    expect(joined).toMatchObject({ userId, email, name: 'Ada', status: 'waiting', roles: [] });
    expect(await profile(userId)).toMatchObject({
      nameKey: 'ada',
      queue: 'waiting',
      queuedAt: NOW.toISOString(),
      version: 1,
    });
    expect(await item(`ADDRESS#${sha256(email)}`, 'RESERVED')).toEqual({
      pk: `ADDRESS#${sha256(email)}`,
      sk: 'RESERVED',
      userId,
      createdAt: NOW.toISOString(),
    });
    expect(await store.reservedBy(email.toUpperCase())).toBe(userId);
    expect(await store.changes(userId)).toEqual([
      {
        actor: userId,
        action: 'joined-with-provider',
        at: NOW.toISOString(),
        before: standing,
        after: standing,
      },
    ]);
  });

  it('leaves one without a name new, and out of the queue', async () => {
    const person = newPerson();
    expect(await store.joinWithProvider(person)).toMatchObject({ status: 'new' });
    expect(await profile(person.userId)).not.toHaveProperty('queue');
  });

  it('happens once, also when asked twice at the same time', async () => {
    const person = newPerson();
    const [one, other] = await Promise.all([
      store.joinWithProvider({ ...person, name: 'Ada' }),
      store.joinWithProvider({ ...person, name: 'Ada' }),
    ]);
    expect(one).toEqual(other);
    expect(await store.joinWithProvider({ ...person, name: 'Ada' })).toEqual(one);
    expect(await store.changes(person.userId)).toHaveLength(1);
  });

  it('gives an address to one account only', async () => {
    const person = newPerson();
    await store.joinWithProvider(person);
    const second = randomUUID();
    await expect(
      store.joinWithProvider({ userId: second, email: person.email }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await store.get(second)).toBeUndefined();
    expect(await store.reservedBy(person.email)).toBe(person.userId);
    expect(await store.changes(second)).toEqual([]);
  });

  it('reserves nothing for a password account', async () => {
    const person = newPerson();
    await store.createIfAbsent(person);
    expect(await store.reservedBy(person.email)).toBeUndefined();
  });
});

describe('link requests', () => {
  const request = (email: string) => ({
    providerUserId: 'amzn1.account.A',
    providerUsername: 'LoginWithAmazon_amzn1.account.A',
    email,
  });

  it('keeps only the hash of the token, for ten minutes', async () => {
    const { email } = newPerson();
    const token = await store.startLink(request(email.toUpperCase()));
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const stored = await item(`LINK#${sha256(token)}`, 'LINK');
    expect(stored).toEqual({
      pk: `LINK#${sha256(token)}`,
      sk: 'LINK',
      ...request(email),
      expiresAt: NOW.getTime() / 1000 + 600,
    });
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(await store.linkRequest(token)).toEqual(request(email));
    expect(await store.startLink(request(email))).not.toBe(token);
  });

  it('finds nothing for another token, or after the time has passed', async () => {
    const token = await store.startLink(request(newPerson().email));
    expect(await store.linkRequest('A'.repeat(43))).toBeUndefined();
    const later = createPeopleStore({
      client,
      tableName: TABLE,
      now: () => new Date(NOW.getTime() + 600_000),
    });
    expect(await later.linkRequest(token)).toBeUndefined();
  });

  it('is marked used once, with one record, and refuses another account', async () => {
    const person = newPerson();
    await store.createIfAbsent({ ...person, status: 'suspended', roles: ['student'] });
    const token = await store.startLink(request(person.email));

    await Promise.all([
      store.completeLink(token, person.userId),
      store.completeLink(token, person.userId),
    ]);
    await store.completeLink(token, person.userId);

    expect(await store.linkRequest(token)).toMatchObject({ usedBy: person.userId });
    expect(await store.get(person.userId)).toMatchObject({
      status: 'suspended',
      roles: ['student'],
      version: 1,
    });
    expect(await store.changes(person.userId)).toEqual([
      expect.objectContaining({ actor: person.userId, action: 'link-provider' }),
    ]);

    const other = newPerson();
    await store.createIfAbsent(other);
    await expect(store.completeLink(token, other.userId)).rejects.toMatchObject({ status: 410 });
    expect(await store.changes(other.userId)).toEqual([]);
  });
});

// One new account with one address may be made while sign-up is closed
// (docs/specs/014-production/data-model.md "New item in the people table: permit").
describe('a permit to sign up', () => {
  const address = () => newPerson().email;
  const permit = (email: string) => item(`PERMIT#${sha256(email)}`, 'PERMIT');
  const seconds = NOW.getTime() / 1000;
  const later = (minutes: number) =>
    createPeopleStore({
      client,
      tableName: TABLE,
      now: () => new Date(NOW.getTime() + minutes * 60_000),
    });

  it('is stored under the hash of the address, for 15 minutes, with no address', async () => {
    const email = address();
    await store.allowSignUp(` ${email.toUpperCase()} `);
    const written = await permit(email);
    expect(written).toEqual({
      pk: `PERMIT#${sha256(email)}`,
      sk: 'PERMIT',
      expiresAt: seconds + 15 * 60,
    });
    expect(JSON.stringify(written)).not.toContain('@');
  });

  it('lets no one through where none was written', async () => {
    const email = address();
    expect(await store.usePermit(email)).toBe(false);
    expect(await permit(email)).toBeUndefined();
  });

  it('is used once, in any letter case, and stays until DynamoDB removes it', async () => {
    const email = address();
    await store.allowSignUp(email);
    expect(await later(14).usePermit(email.toUpperCase())).toBe(true);
    expect(await permit(email)).toEqual({
      pk: `PERMIT#${sha256(email)}`,
      sk: 'PERMIT',
      expiresAt: seconds + 15 * 60,
      usedAt: new Date(NOW.getTime() + 14 * 60_000).toISOString(),
    });
    expect(await later(14).usePermit(email)).toBe(false);
  });

  // DynamoDB removes expired items late, so the time has to be compared.
  it.each([15, 16, 60 * 24])(
    'is refused %i minutes after it was written, while still stored',
    async (minutes) => {
      const email = address();
      await store.allowSignUp(email);
      expect(await later(minutes).usePermit(email)).toBe(false);
      expect(await permit(email)).not.toHaveProperty('usedAt');
    },
  );

  it('starts over when it is written again', async () => {
    const email = address();
    await store.allowSignUp(email);
    expect(await store.usePermit(email)).toBe(true);
    await later(30).allowSignUp(email);
    expect(await permit(email)).not.toHaveProperty('usedAt');
    expect(await later(31).usePermit(email)).toBe(true);
  });

  it('lets only one of two uses at once through', async () => {
    for (let round = 0; round < 5; round += 1) {
      const email = address();
      await store.allowSignUp(email);
      const results = await Promise.all([store.usePermit(email), store.usePermit(email)]);
      expect(results.sort()).toEqual([false, true]);
    }
  });

  it('is for one address only', async () => {
    const email = address();
    await store.allowSignUp(email);
    expect(await store.usePermit(address())).toBe(false);
    expect(await store.usePermit(email)).toBe(true);
  });
});
