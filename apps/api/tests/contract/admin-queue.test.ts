// Contract tests for giving a name, the approval queue, and decisions
// (docs/specs/004-roles-and-admin/contracts/api.md), with every refusal.
import { decisionResultSchema, errorBodySchema, queueSchema, type Role } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore, Person } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

const TARGET = '019a0000-0000-4000-8000-000000000002';
const person = (over: Partial<Person> = {}): Person => ({
  userId: 'caller',
  email: 'caller@example.com',
  status: 'approved',
  roles: ['administrator'],
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});
const waiting = {
  userId: TARGET,
  name: 'Ada',
  email: 'ada@example.com',
  queuedAt: '2026-12-08T12:00:00.000Z',
  version: 2,
};

function setup(caller: Person = person()) {
  const store = {
    get: vi.fn<PeopleStore['get']>(async () => caller),
    session: vi.fn<PeopleStore['session']>(),
    startSession: vi.fn<PeopleStore['startSession']>(),
    endSession: vi.fn<PeopleStore['endSession']>(),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
    addCompletion: vi.fn<PeopleStore['addCompletion']>(),
    removeCompletion: vi.fn<PeopleStore['removeCompletion']>(),
    queue: vi.fn<PeopleStore['queue']>(async () => ({ people: [waiting], nextCursor: null })),
    decide: vi.fn<PeopleStore['decide']>(async () =>
      person({ userId: TARGET, roles: ['student'], version: 3 }),
    ),
    members: vi.fn<PeopleStore['members']>(),
    findByEmail: vi.fn<PeopleStore['findByEmail']>(),
    changes: vi.fn<PeopleStore['changes']>(),
    changeRoles: vi.fn<PeopleStore['changeRoles']>(),
    changeStatus: vi.fn<PeopleStore['changeStatus']>(),
    changePlacements: vi.fn<PeopleStore['changePlacements']>(),
    entries: vi.fn<PeopleStore['entries']>(),
    entry: vi.fn<PeopleStore['entry']>(),
    saveEntry: vi.fn<PeopleStore['saveEntry']>(),
    setName: vi.fn<PeopleStore['setName']>(async (_userId, name) =>
      person({ name, status: 'waiting', roles: [] }),
    ),
  };
  const lines: string[] = [];
  const metricLines: string[] = [];
  const options = {
    authenticate: () => ({ userId: 'caller' }),
    store,
    ...noProfile(),
    ...noClasses(),
    metrics: createMetrics({ environment: 'test', write: (line) => metricLines.push(line) }),
    loggerFor: (correlationId: string) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  };
  return {
    admin: createAdminApp(options),
    me: createMeApp(options),
    anonymous: createAdminApp({ ...options, authenticate: () => null }),
    store,
    lines,
    failures: () => metricLines.filter((line) => line.includes('PeopleOperationFailure')).length,
  };
}

const send = (method: string, body: unknown, key: string | null = crypto.randomUUID()) => ({
  method,
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(body),
});
const decide = (body: unknown, key?: string | null) =>
  [`/api/admin/people/${TARGET}/decision`, send('POST', body, key)] as const;
const approve = { version: 2, decision: 'approve', role: 'student' };
const codeOf = async (response: Response) =>
  errorBodySchema.parse(await response.json()).error.code;

describe('PUT /api/me/name', () => {
  it('stores the trimmed name for the caller, whatever their status', async () => {
    const t = setup(person({ status: 'new', roles: [] }));
    const key = crypto.randomUUID();
    const response = await t.me.request('/api/me/name', send('PUT', { name: '  Ada  ' }, key));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ name: 'Ada', status: 'waiting' });
    expect(t.store.setName).toHaveBeenCalledExactlyOnceWith('caller', 'Ada', key);
    expect(t.lines.join('')).not.toContain('Ada');
  });

  it.each([
    ['an empty name', { name: '   ' }],
    ['a long name', { name: 'x'.repeat(101) }],
    ['another field', { name: 'Ada', status: 'approved' }],
    ['no name', {}],
  ])('refuses %s with 400', async (_what, body) => {
    const t = setup();
    const response = await t.me.request('/api/me/name', send('PUT', body));
    expect(response.status).toBe(400);
    expect(t.store.setName).not.toHaveBeenCalled();
  });

  it('refuses a request with no idempotency key', async () => {
    const t = setup();
    const response = await t.me.request('/api/me/name', send('PUT', { name: 'Ada' }, null));
    expect(response.status).toBe(400);
    expect(t.store.setName).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/queue', () => {
  it.each<Role>(['administrator', 'support'])('shows the queue to %s', async (role) => {
    const t = setup(person({ roles: [role] }));
    const response = await t.admin.request('/api/admin/queue');
    expect(response.status).toBe(200);
    expect(queueSchema.parse(await response.json()).people).toEqual([waiting]);
    expect(t.lines.join('')).not.toContain('ada@example.com');
  });

  it.each<[string, Person | undefined]>([
    ['a guest', person({ roles: ['guest'] })],
    ['a student', person({ roles: ['student'] })],
    ['a teacher', person({ roles: ['teacher'] })],
    ['a suspended administrator', person({ status: 'suspended' })],
    ['an account with no record', undefined],
  ])('refuses %s, reading nothing', async (_who, caller) => {
    const t = setup();
    t.store.get.mockResolvedValue(caller);
    const response = await t.admin.request('/api/admin/queue');
    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe('forbidden');
    expect(t.store.queue).not.toHaveBeenCalled();
  });

  it('refuses a caller who is not signed in', async () => {
    const t = setup();
    expect((await t.anonymous.request('/api/admin/queue')).status).toBe(401);
    expect(t.store.get).not.toHaveBeenCalled();
  });

  it('counts a server failure', async () => {
    const t = setup();
    t.store.queue.mockRejectedValue(new Error('down'));
    expect((await t.admin.request('/api/admin/queue')).status).toBe(500);
    expect(t.failures()).toBe(1);
  });
});

describe('POST /api/admin/people/{userId}/decision', () => {
  it('approves with a role, as the caller', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.admin.request(...decide(approve, key));
    expect(response.status).toBe(200);
    expect(decisionResultSchema.parse(await response.json())).toMatchObject({ userId: TARGET });
    expect(t.store.decide).toHaveBeenCalledExactlyOnceWith({
      ...approve,
      actorId: 'caller',
      userId: TARGET,
      idempotencyKey: key,
    });
  });

  // Cognito's account IDs have the shape of a UUID but often not its version or variant
  // digits. This one is made up to be like that.
  it('accepts an account ID that is not a standard UUID', async () => {
    const t = setup();
    const userId = '91cb1234-a001-70a1-1234-0123456789ab';
    const response = await t.admin.request(
      `/api/admin/people/${userId}/decision`,
      send('POST', { version: 2, decision: 'decline' }),
    );
    expect(response.status).toBe(200);
    expect(t.store.decide).toHaveBeenCalledWith(expect.objectContaining({ userId }));
  });

  it.each(['abc', 'LIST%23CLASS'])('refuses %s as an account ID', async (userId) => {
    const t = setup();
    const response = await t.admin.request(
      `/api/admin/people/${userId}/decision`,
      send('POST', approve),
    );
    expect(response.status).toBe(400);
    expect(t.store.decide).not.toHaveBeenCalled();
  });

  it('declines without a role', async () => {
    const t = setup();
    expect((await t.admin.request(...decide({ version: 2, decision: 'decline' }))).status).toBe(
      200,
    );
  });

  it.each([
    ['approval without a role', { version: 2, decision: 'approve' }],
    ['an unknown role', { ...approve, role: 'owner' }],
    ['no version', { decision: 'decline' }],
    ['a role with a decline', { version: 2, decision: 'decline', role: 'guest' }],
  ])('refuses %s with 400', async (_what, body) => {
    const t = setup();
    expect((await t.admin.request(...decide(body))).status).toBe(400);
    expect(t.store.decide).not.toHaveBeenCalled();
  });

  it('refuses a request with no idempotency key', async () => {
    const t = setup();
    expect((await t.admin.request(...decide(approve, null))).status).toBe(400);
    expect(t.store.decide).not.toHaveBeenCalled();
  });

  it.each<Role>(['support', 'guest', 'teacher'])('refuses %s', async (role) => {
    const t = setup(person({ roles: [role] }));
    expect((await t.admin.request(...decide(approve))).status).toBe(403);
    expect(t.store.decide).not.toHaveBeenCalled();
  });
});
