// Contract tests for the member list, one person, and changes to roles and status
// (docs/specs/004-roles-and-admin/contracts/api.md), with every refusal.
import {
  decisionResultSchema,
  errorBodySchema,
  memberListSchema,
  personDetailSchema,
  type Role,
} from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore, Person } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const TARGET = '91cb1234-a001-70a1-1234-0123456789ab';
const person = (over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  name: 'Caller',
  status: 'approved',
  roles: ['administrator'],
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});
const target = person({
  userId: TARGET,
  email: 'ada@example.com',
  name: 'Ada',
  roles: ['student'],
  version: 3,
});
const summary = {
  userId: TARGET,
  name: 'Ada',
  email: 'ada@example.com',
  status: 'approved' as const,
  roles: ['student' as const],
  version: 3,
};
const change = (actor: string) => ({
  actor,
  action: 'approve' as const,
  at: '2026-12-08T13:00:00.000Z',
  before: { status: 'waiting' as const, roles: [] },
  after: { status: 'approved' as const, roles: ['student' as const] },
});

function setup(caller: Person | undefined = person()) {
  const store = {
    get: vi.fn<PeopleStore['get']>(async (userId) => (userId === TARGET ? target : caller)),
    session: vi.fn<PeopleStore['session']>(),
    startSession: vi.fn<PeopleStore['startSession']>(),
    endSession: vi.fn<PeopleStore['endSession']>(),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
    addCompletion: vi.fn<PeopleStore['addCompletion']>(),
    removeCompletion: vi.fn<PeopleStore['removeCompletion']>(),
    queue: vi.fn<PeopleStore['queue']>(),
    decide: vi.fn<PeopleStore['decide']>(),
    members: vi.fn<PeopleStore['members']>(async () => ({ people: [summary], nextCursor: null })),
    findByEmail: vi.fn<PeopleStore['findByEmail']>(async () => target),
    changes: vi.fn<PeopleStore['changes']>(async () => [change(CALLER), change('owner')]),
    changePlacements: vi.fn<PeopleStore['changePlacements']>(),
    entries: vi.fn<PeopleStore['entries']>(),
    entry: vi.fn<PeopleStore['entry']>(),
    saveEntry: vi.fn<PeopleStore['saveEntry']>(),
    changeRoles: vi.fn<PeopleStore['changeRoles']>(async () => ({ ...target, version: 4 })),
    changeStatus: vi.fn<PeopleStore['changeStatus']>(async () => ({
      ...target,
      status: 'suspended',
      version: 4,
    })),
  };
  const lines: string[] = [];
  const options = {
    authenticate: () => ({ userId: CALLER }),
    store,
    ...noProfile(),
    ...noClasses(),
    metrics: createMetrics({ environment: 'test', write: () => {} }),
    loggerFor: (correlationId: string) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  };
  return { app: createAdminApp(options), store, lines };
}

const put = (body: unknown, key: string | null = crypto.randomUUID()) => ({
  method: 'PUT',
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(body),
});
const roles = `/api/admin/people/${TARGET}/roles`;
const status = `/api/admin/people/${TARGET}/status`;
const codeOf = async (response: Response) =>
  errorBodySchema.parse(await response.json()).error.code;

describe('GET /api/admin/people', () => {
  it('lists approved members unless asked for another status', async () => {
    const t = setup(person({ roles: ['support'] }));
    const response = await t.app.request('/api/admin/people');
    expect(response.status).toBe(200);
    expect(memberListSchema.parse(await response.json()).people).toEqual([summary]);
    expect(t.store.members).toHaveBeenCalledExactlyOnceWith({ status: 'approved' });
    expect(t.lines.join('')).not.toContain('ada@example.com');
  });

  it('passes on the status, role, and cursor', async () => {
    const t = setup();
    await t.app.request('/api/admin/people?status=suspended&role=teacher&cursor=abc');
    expect(t.store.members).toHaveBeenCalledExactlyOnceWith({
      status: 'suspended',
      role: 'teacher',
      cursor: 'abc',
    });
  });

  it('finds an exact address, and logs no address', async () => {
    const t = setup();
    const response = await t.app.request('/api/admin/people?email=ada%40example.com');
    expect(memberListSchema.parse(await response.json())).toEqual({
      people: [summary],
      nextCursor: null,
    });
    expect(t.store.findByEmail).toHaveBeenCalledExactlyOnceWith('ada@example.com');
    expect(t.store.members).not.toHaveBeenCalled();
    expect(t.lines.join('')).not.toContain('ada');
  });

  it('gives an empty list for an unknown address', async () => {
    const t = setup();
    t.store.findByEmail.mockResolvedValue(undefined);
    const response = await t.app.request('/api/admin/people?email=no%40example.com');
    expect(await response.json()).toEqual({ people: [], nextCursor: null });
  });

  it.each(['status=owner', 'role=owner', 'email=a%40b.com&role=guest', 'other=1', 'email='])(
    'refuses %s with 400',
    async (query) => {
      const t = setup();
      expect((await t.app.request(`/api/admin/people?${query}`)).status).toBe(400);
      expect(t.store.members).not.toHaveBeenCalled();
      expect(t.store.findByEmail).not.toHaveBeenCalled();
    },
  );

  it.each<Role>(['guest', 'student', 'teacher'])('refuses %s', async (role) => {
    const t = setup(person({ roles: [role] }));
    expect((await t.app.request('/api/admin/people')).status).toBe(403);
    expect(t.store.members).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/people/{userId}', () => {
  it('gives the person with their changes and who made them', async () => {
    const t = setup();
    const response = await t.app.request(`/api/admin/people/${TARGET}`);
    expect(response.status).toBe(200);
    const detail = personDetailSchema.parse(await response.json());
    expect(detail).toMatchObject({ ...summary, createdAt: target.createdAt });
    // "owner" is the owner's command, which is no account.
    expect(detail.changes.map((one) => one.by)).toEqual(['Caller', null]);
    expect(detail.changes[0]).not.toHaveProperty('actor');
  });

  it('gives 404 for an unknown person', async () => {
    const t = setup();
    t.store.get.mockImplementation(async (id) => (id === CALLER ? person() : undefined));
    const response = await t.app.request(`/api/admin/people/${TARGET}`);
    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe('not_found');
  });

  it('refuses an ID that is not an account ID', async () => {
    const t = setup();
    expect((await t.app.request('/api/admin/people/COUNT%23ADMIN')).status).toBe(400);
    expect(t.store.changes).not.toHaveBeenCalled();
  });

  it('refuses a teacher', async () => {
    const t = setup(person({ roles: ['teacher'] }));
    t.store.get.mockResolvedValue(person({ roles: ['teacher'] }));
    expect((await t.app.request(`/api/admin/people/${TARGET}`)).status).toBe(403);
    expect(t.store.changes).not.toHaveBeenCalled();
  });
});

describe.each([
  ['roles', roles, { version: 3, roles: ['teacher'] }, 'changeRoles'],
  ['status', status, { version: 3, status: 'suspended' }, 'changeStatus'],
] as const)('PUT %s', (_what, path, body, operation) => {
  it('changes the person, as the caller', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.app.request(path, put(body, key));
    expect(response.status).toBe(200);
    expect(decisionResultSchema.parse(await response.json())).toMatchObject({
      userId: TARGET,
      version: 4,
    });
    expect(t.store[operation]).toHaveBeenCalledExactlyOnceWith({
      ...body,
      actorId: CALLER,
      userId: TARGET,
      idempotencyKey: key,
    });
  });

  it('refuses a request with no idempotency key', async () => {
    const t = setup();
    expect((await t.app.request(path, put(body, null))).status).toBe(400);
    expect(t.store[operation]).not.toHaveBeenCalled();
  });

  it.each<Role>(['support', 'guest', 'teacher'])('refuses %s', async (role) => {
    const t = setup(person({ roles: [role] }));
    expect((await t.app.request(path, put(body))).status).toBe(403);
    expect(t.store[operation]).not.toHaveBeenCalled();
  });

  it('refuses a suspended administrator', async () => {
    const t = setup(person({ status: 'suspended' }));
    expect((await t.app.request(path, put(body))).status).toBe(403);
    expect(t.store[operation]).not.toHaveBeenCalled();
  });
});

describe('a bad change', () => {
  it.each([
    ['no roles', roles, { version: 3, roles: [] }],
    ['an unknown role', roles, { version: 3, roles: ['owner'] }],
    ['a role twice', roles, { version: 3, roles: ['guest', 'guest'] }],
    ['no version', roles, { roles: ['guest'] }],
    ['another status', status, { version: 3, status: 'declined' }],
    ['another field', status, { version: 3, status: 'approved', roles: ['administrator'] }],
  ])('refuses %s with 400', async (_what, path, body) => {
    const t = setup();
    expect((await t.app.request(path, put(body))).status).toBe(400);
    expect(t.store.changeRoles).not.toHaveBeenCalled();
    expect(t.store.changeStatus).not.toHaveBeenCalled();
  });
});
