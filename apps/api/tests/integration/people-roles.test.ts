// The member list, role and status changes, and the last administrator, against DynamoDB
// Local (docs/specs/004-roles-and-admin/data-model.md, research.md R6).
//
// These tests count administrators, so they use a table of their own that no other test
// file writes to.
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { Role } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPeopleStore } from '../../src/data/people.ts';

const TABLE = `hs-ssom-test-people-${randomUUID()}`;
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
  const { localTables } = (await import(/* @vite-ignore */ modulePath)) as {
    localTables: CreateTableCommandInput[];
  };
  const people = localTables.find((table) => table.TableName === 'hs-ssom-local-people');
  await raw.send(new CreateTableCommand({ ...people!, TableName: TABLE }));
  await waitUntilTableExists({ client: raw, maxWaitTime: 30 }, { TableName: TABLE });
});
afterAll(async () => {
  await raw.send(new DeleteTableCommand({ TableName: TABLE }));
  raw.destroy();
});

let clock = Date.parse('2026-12-08T12:00:00.000Z');
const store = createPeopleStore({ client, tableName: TABLE, now: () => new Date((clock += 1000)) });

async function member(name: string, roles: Role[] = ['guest']): Promise<string> {
  const userId = randomUUID();
  await store.createIfAbsent({ userId, email: `person.${userId}@example.com` });
  await store.setName(userId, name, randomUUID());
  const [first = 'guest', ...rest] = roles;
  await store.decide({
    actorId: 'admin-1',
    userId,
    version: 2,
    decision: 'approve',
    role: first,
    idempotencyKey: randomUUID(),
  });
  if (rest.length > 0) await store.changeRoles(roleChange(userId, 3, roles));
  return userId;
}

const roleChange = (userId: string, version: number, roles: Role[]) => ({
  actorId: 'admin-1',
  userId,
  version,
  roles,
  idempotencyKey: randomUUID(),
});
const statusChange = (userId: string, version: number, status: 'approved' | 'suspended') => ({
  actorId: 'admin-1',
  userId,
  version,
  status,
  idempotencyKey: randomUUID(),
});
const current = async (userId: string) => (await store.get(userId))!;

describe('the member list', () => {
  it('is in name order, across pages, and can be narrowed to a role', async () => {
    const zoe = await member('Zoe', ['teacher']);
    const amy = await member('amy');
    const mia = await member('Mia', ['teacher']);

    const all = async (role?: Role) => {
      const ids: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await store.members({ status: 'approved', role, cursor, pageSize: 1 });
        ids.push(...page.people.map((one) => one.userId));
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return ids.filter((id) => [zoe, amy, mia].includes(id));
    };
    expect(await all()).toEqual([amy, mia, zoe]);
    expect(await all('teacher')).toEqual([mia, zoe]);
  });

  it('refuses a made-up cursor', async () => {
    await expect(store.members({ status: 'approved', cursor: 'nonsense' })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('finds one person by address', async () => {
    const userId = await member('Ada');
    const found = await store.findByEmail(` PERSON.${userId}@Example.com `);
    expect(found?.userId).toBe(userId);
  });
});

describe('changing roles', () => {
  it('replaces them and records who, what, and when', async () => {
    const userId = await member('Ada');
    expect(await store.changeRoles(roleChange(userId, 3, ['student', 'teacher']))).toMatchObject({
      roles: ['student', 'teacher'],
      version: 4,
    });
    expect((await store.changes(userId))[0]).toEqual({
      actor: 'admin-1',
      action: 'roles',
      at: expect.any(String),
      before: { status: 'approved', roles: ['guest'], placements: [] },
      after: { status: 'approved', roles: ['student', 'teacher'], placements: [] },
    });
  });

  it('gives the same answer to a repeated request, changing nothing', async () => {
    const userId = await member('Ada');
    const input = roleChange(userId, 3, ['student']);
    await store.changeRoles(input);
    expect(await store.changeRoles(input)).toMatchObject({ version: 4 });
    expect(await store.changes(userId)).toHaveLength(2);
  });

  it('refuses a stale version', async () => {
    const userId = await member('Ada');
    await expect(store.changeRoles(roleChange(userId, 2, ['student']))).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('refuses someone who is not a member yet', async () => {
    const userId = randomUUID();
    await store.createIfAbsent({ userId, email: `x.${userId}@example.com` });
    await expect(store.changeRoles(roleChange(userId, 1, ['guest']))).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('refuses an unknown person', async () => {
    await expect(store.changeRoles(roleChange(randomUUID(), 1, ['guest']))).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('suspending and restoring', () => {
  it('keeps the roles, and records both', async () => {
    const userId = await member('Ada', ['student']);
    expect(await store.changeStatus(statusChange(userId, 3, 'suspended'))).toMatchObject({
      status: 'suspended',
      roles: ['student'],
    });
    expect(await store.changeStatus(statusChange(userId, 4, 'approved'))).toMatchObject({
      status: 'approved',
      roles: ['student'],
    });
    expect((await store.changes(userId)).map((one) => one.action)).toEqual([
      'restore',
      'suspend',
      'approve',
    ]);
  });

  it('refuses someone who was declined', async () => {
    const userId = randomUUID();
    await store.createIfAbsent({ userId, email: `x.${userId}@example.com` });
    await store.setName(userId, 'Ada', randomUUID());
    await store.decide({
      actorId: 'admin-1',
      userId,
      version: 2,
      decision: 'decline',
      idempotencyKey: randomUUID(),
    });
    await expect(store.changeStatus(statusChange(userId, 3, 'approved'))).rejects.toMatchObject({
      code: 'conflict',
    });
  });
});

// Last, because it depends on how many administrators there are.
describe('the last administrator', () => {
  const refused = { status: 409, code: 'last_administrator' };

  it('cannot be removed or suspended, while one of two can', async () => {
    const first = await member('First', ['administrator']);
    await expect(store.changeRoles(roleChange(first, 3, ['guest']))).rejects.toMatchObject(refused);
    await expect(store.changeStatus(statusChange(first, 3, 'suspended'))).rejects.toMatchObject(
      refused,
    );

    // Another role may still be added.
    await store.changeRoles(roleChange(first, 3, ['administrator', 'teacher']));

    const second = await member('Second', ['administrator']);
    await store.changeStatus(statusChange(second, 3, 'suspended'));
    // A suspended administrator does not count.
    await expect(store.changeRoles(roleChange(first, 4, ['guest']))).rejects.toMatchObject(refused);
    await store.changeStatus(statusChange(second, 4, 'approved'));

    // Two at once: only one of them can be removed.
    const results = await Promise.allSettled([
      store.changeRoles(roleChange(first, 4, ['guest'])),
      store.changeRoles(roleChange(second, 5, ['guest'])),
    ]);
    expect(results.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    const left = [await current(first), await current(second)].filter((one) =>
      one.roles.includes('administrator'),
    );
    expect(left).toHaveLength(1);
  });
});

describe('support sessions', () => {
  const start = (supportId: string, target: { userId: string } | { role: Role }) => ({
    supportId,
    target,
    idempotencyKey: randomUUID(),
  });
  const actions = async (userId: string) =>
    (await store.changes(userId)).map(({ action, actor }) => ({ action, actor }));

  it('keeps one, records its start and end on the member, and changes nothing else', async () => {
    const supportId = await member('Support One', ['support']);
    const target = await member('Helped One');
    const before = await current(target);

    const request = start(supportId, { userId: target });
    const session = await store.startSession(request);
    expect(session).toMatchObject({ userId: target });
    // The same request again answers the same, and records nothing more.
    expect(await store.startSession(request)).toEqual(session);
    expect(await store.session(supportId)).toEqual(session);
    await expect(store.startSession(start(supportId, { role: 'guest' }))).rejects.toMatchObject({
      status: 403,
    });

    await store.endSession(supportId);
    await store.endSession(supportId);
    expect(await store.session(supportId)).toBeUndefined();
    expect((await actions(target)).slice(0, 2)).toEqual([
      { action: 'impersonate-end', actor: supportId },
      { action: 'impersonate-start', actor: supportId },
    ]);
    expect((await actions(target)).filter((one) => one.action.startsWith('imp'))).toHaveLength(2);
    expect(await current(target)).toEqual(before);
  });

  it('records a role view on the support person', async () => {
    const supportId = await member('Support Two', ['support']);
    await store.startSession(start(supportId, { role: 'teacher' }));
    expect(await store.session(supportId)).toMatchObject({ role: 'teacher' });
    await store.endSession(supportId);
    expect((await actions(supportId)).slice(0, 2).map((one) => one.action)).toEqual([
      'view-end',
      'view-start',
    ]);
  });

  it('ends by itself after 30 minutes, and another can then start', async () => {
    const supportId = await member('Support Three', ['support']);
    const session = await store.startSession(start(supportId, { role: 'guest' }));
    expect(Date.parse(session.expiresAt) - clock).toBeLessThanOrEqual(30 * 60 * 1000);
    expect(Date.parse(session.expiresAt) - clock).toBeGreaterThan(29 * 60 * 1000);
    clock += 30 * 60 * 1000;
    expect(await store.session(supportId)).toBeUndefined();
    await store.endSession(supportId);
    expect((await actions(supportId)).map((one) => one.action)).not.toContain('view-end');
    await store.startSession(start(supportId, { role: 'student' }));
    expect(await store.session(supportId)).toMatchObject({ role: 'student' });
  });

  it('refuses a member who may not be impersonated', async () => {
    const supportId = await member('Support Four', ['support']);
    const administrator = await member('Boss', ['guest', 'administrator']);
    await expect(
      store.startSession(start(supportId, { userId: administrator })),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      store.startSession(start(supportId, { userId: randomUUID() })),
    ).rejects.toMatchObject({ status: 404 });
    expect(await store.session(supportId)).toBeUndefined();
  });
});

// The owner's command on production (docs/specs/014-production/contracts/commands.md).
describe('an account that was made again', () => {
  const shared = () => `again.${randomUUID()}@example.com`;
  const admins = async () => {
    const { Item } = await client.send(
      new GetCommand({ TableName: TABLE, Key: { pk: 'COUNT#ADMIN', sk: 'COUNT' } }),
    );
    return Number(Item?.total ?? 0);
  };

  async function administrator(email: string): Promise<string> {
    const userId = randomUUID();
    await store.createIfAbsent({ userId, email, status: 'waiting' });
    await store.makeAdministrator(userId, 'owner');
    return userId;
  }

  it('leaves the older record suspended without roles, and counts right', async () => {
    const email = shared();
    const older = await administrator(email);
    const before = await admins();

    expect(await store.retire(older, 'owner')).toBe(true);
    expect(await current(older)).toMatchObject({ status: 'suspended', roles: [], placements: [] });
    expect(await admins()).toBe(before - 1);
    expect((await store.changes(older))[0]).toMatchObject({ actor: 'owner', action: 'suspend' });

    // Again, it does nothing.
    expect(await store.retire(older, 'owner')).toBe(false);
    expect(await admins()).toBe(before - 1);

    // The new record is the one that is found, and becomes the administrator.
    const newer = randomUUID();
    await store.createIfAbsent({ userId: newer, email, status: 'waiting' });
    expect((await store.allByEmail(email)).map((one) => one.userId).sort()).toEqual(
      [older, newer].sort(),
    );
    for (let round = 0; round < 3; round += 1) {
      expect((await store.findByEmail(email))?.userId).toBe(newer);
    }
    await store.makeAdministrator(newer, 'owner');
    expect(await admins()).toBe(before);
  });

  it('still finds a suspended person who is the only one', async () => {
    const email = shared();
    const userId = await administrator(email);
    await store.retire(userId, 'owner');
    expect((await store.findByEmail(email))?.userId).toBe(userId);
  });

  it('says whether a permit is still valid, without using it', async () => {
    const email = shared();
    expect(await store.permitValid(email)).toBe(false);
    await store.allowSignUp(email);
    expect(await store.permitValid(email)).toBe(true);
    expect(await store.permitValid(email)).toBe(true);
    const later = createPeopleStore({
      client,
      tableName: TABLE,
      now: () => new Date(clock + 16 * 60 * 1000),
    });
    expect(await later.permitValid(email)).toBe(false);
    expect(await store.usePermit(email)).toBe(true);
    expect(await store.permitValid(email)).toBe(false);
  });
});

// Deleting a person (docs/specs/015-open-sign-up/contracts/deleting-a-person.md).
describe('what the deletion command asks of the records', () => {
  const address = () => `gone.${randomUUID()}@example.com`;

  it('finds only records by address, not a link request for it', async () => {
    const email = address();
    const userId = randomUUID();
    await store.startLink({
      providerUserId: 'provider-id',
      providerUsername: 'Provider_provider-id',
      email,
    });
    expect(await store.allByEmail(email)).toEqual([]);
    expect(await store.findByEmail(email)).toBeUndefined();

    await store.createIfAbsent({ userId, email });
    expect((await store.allByEmail(email)).map((one) => one.userId)).toEqual([userId]);
    expect(await store.findByEmail(email)).toMatchObject({ userId, status: 'new' });
  });

  it.each(['administrator', 'support'] as const)(
    'refuses to retire someone who is %s, whatever their status, and changes nothing',
    async (role) => {
      const userId = await member('Ada', [role]);
      // A second administrator, so that this one may be suspended.
      await member('Grace', ['administrator']);
      for (const suspended of [false, true]) {
        if (suspended) {
          await store.changeStatus(
            statusChange(userId, (await current(userId)).version, 'suspended'),
          );
        }
        const before = await current(userId);
        const history = await store.changes(userId);
        await expect(store.retire(userId, 'owner', { refuseStaff: true })).rejects.toThrow(
          'take the role away on the site first',
        );
        expect(await current(userId)).toEqual(before);
        expect(await store.changes(userId)).toEqual(history);
      }
    },
  );

  it('retires anyone else, taking their roles and classes', async () => {
    const userId = await member('Ada', ['teacher', 'student']);
    expect(await store.retire(userId, 'owner', { refuseStaff: true })).toBe(true);
    expect(await current(userId)).toMatchObject({
      status: 'suspended',
      roles: [],
      placements: [],
    });
    expect(await store.retire(userId, 'owner', { refuseStaff: true })).toBe(false);
  });

  it('fails when a staff role is given between the read and the write', async () => {
    const userId = await member('Ada');
    let meanwhile = true;
    const racing = createPeopleStore({
      client: {
        send: async (command: never) => {
          const output = await client.send(command);
          if (meanwhile && (command as object).constructor.name === 'GetCommand') {
            meanwhile = false;
            await store.changeRoles(roleChange(userId, 3, ['support']));
          }
          return output;
        },
      } as unknown as typeof client,
      tableName: TABLE,
    });
    await expect(racing.retire(userId, 'owner', { refuseStaff: true })).rejects.toMatchObject({
      code: 'conflict',
    });
    expect(await current(userId)).toMatchObject({ status: 'approved', roles: ['support'] });
  });
});
