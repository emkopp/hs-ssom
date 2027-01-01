// Contract tests for support sessions (docs/specs/004-roles-and-admin/contracts/api.md).
import { meSchema, supportSessionSchema, type Role } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { fakeStore, setupNotesApp } from '../support/notes-app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const SUPPORT = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const until = '2026-12-08T12:30:00.000Z';
const person = (userId: string, roles: Role[], name: string): Person => ({
  userId,
  email: `${name.toLowerCase()}@example.com`,
  name,
  status: 'approved',
  roles,
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
});

function setup(options: { session?: SupportSession; caller?: Role[] } = {}) {
  const records = new Map([
    [SUPPORT, person(SUPPORT, options.caller ?? ['support'], 'Sam')],
    [MEMBER, person(MEMBER, ['guest'], 'Pat')],
  ]);
  const store = {
    get: vi.fn<PeopleStore['get']>(async (userId) => records.get(userId)),
    session: vi.fn<PeopleStore['session']>(async () => options.session),
    startSession: vi.fn<PeopleStore['startSession']>(async ({ target }) => ({
      ...target,
      expiresAt: until,
    })),
    endSession: vi.fn<PeopleStore['endSession']>(),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
    addCompletion: vi.fn<PeopleStore['addCompletion']>(),
    removeCompletion: vi.fn<PeopleStore['removeCompletion']>(),
    setName: vi.fn<PeopleStore['setName']>(),
    entry: vi.fn<PeopleStore['entry']>(),
    entries: vi.fn<PeopleStore['entries']>(),
    saveEntry: vi.fn<PeopleStore['saveEntry']>(),
    queue: vi.fn<PeopleStore['queue']>(),
    decide: vi.fn<PeopleStore['decide']>(),
    members: vi.fn<PeopleStore['members']>(),
    findByEmail: vi.fn<PeopleStore['findByEmail']>(),
    changes: vi.fn<PeopleStore['changes']>(),
    changeRoles: vi.fn<PeopleStore['changeRoles']>(),
    changeStatus: vi.fn<PeopleStore['changeStatus']>(),
    changePlacements: vi.fn<PeopleStore['changePlacements']>(),
  };
  const shared = {
    authenticate: () => ({ userId: SUPPORT }),
    store,
    ...noProfile(),
    ...noClasses(),
    metrics: createMetrics({ environment: 'test', write: () => {} }),
    loggerFor: (correlationId: string) =>
      createLogger({ functionName: 'test', correlationId, write: () => {} }),
  };
  return { app: createAdminApp(shared), me: createMeApp(shared), store };
}

const send = (method: string, body: unknown, key: string | null = crypto.randomUUID()) => ({
  method,
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(body),
});

const PATH = '/api/support/session';

describe('PUT /api/support/session', () => {
  it('starts viewing as a member, and names them', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.app.request(PATH, send('PUT', { userId: MEMBER }, key));
    expect(response.status).toBe(200);
    expect(supportSessionSchema.parse(await response.json())).toEqual({
      userId: MEMBER,
      name: 'Pat',
      role: null,
      expiresAt: until,
    });
    expect(t.store.startSession).toHaveBeenCalledExactlyOnceWith({
      supportId: SUPPORT,
      target: { userId: MEMBER },
      idempotencyKey: key,
    });
  });

  it('starts viewing as a role', async () => {
    const response = await setup().app.request(PATH, send('PUT', { role: 'student' }));
    expect(await response.json()).toMatchObject({ userId: null, role: 'student' });
  });

  it.each<Role[]>([['guest'], ['administrator'], ['teacher']])('refuses %s', async (role) => {
    const t = setup({ caller: [role] });
    const response = await t.app.request(PATH, send('PUT', { role: 'guest' }));
    expect(response.status).toBe(403);
    expect(t.store.startSession).not.toHaveBeenCalled();
  });

  it.each([
    ['both', { userId: MEMBER, role: 'guest' }],
    ['neither', {}],
    ['an unknown role', { role: 'owner' }],
    ['an ID that is not one', { userId: 'pat' }],
  ])('refuses %s', async (_, body) => {
    const t = setup();
    expect((await t.app.request(PATH, send('PUT', body))).status).toBe(400);
    expect(t.store.startSession).not.toHaveBeenCalled();
  });

  it('needs a request key', async () => {
    const response = await setup().app.request(PATH, send('PUT', { role: 'guest' }, null));
    expect(response.status).toBe(400);
  });
});

describe('DELETE /api/support/session', () => {
  it('ends it, during a session too', async () => {
    const t = setup({ session: { role: 'guest', expiresAt: until } });
    const response = await t.app.request(PATH, { method: 'DELETE' });
    expect(response.status).toBe(204);
    expect(t.store.endSession).toHaveBeenCalledExactlyOnceWith(SUPPORT);
  });

  it('refuses someone who is not support', async () => {
    const t = setup({ caller: ['administrator'] });
    expect((await t.app.request(PATH, { method: 'DELETE' })).status).toBe(403);
    expect(t.store.endSession).not.toHaveBeenCalled();
  });
});

describe('while a session runs', () => {
  const asMember: SupportSession = { userId: MEMBER, expiresAt: until };

  it('answers /api/me with the member’s view and says so', async () => {
    const response = await setup({ session: asMember }).me.request('/api/me');
    expect(meSchema.parse(await response.json())).toEqual({
      name: 'Pat',
      status: 'approved',
      roles: ['guest'],
      abilities: ['notes.own', 'fasttracks.view'],
      placements: [],
      session: { userId: MEMBER, name: 'Pat', role: null, expiresAt: until },
    });
  });

  it('refuses a change of name', async () => {
    const t = setup({ session: asMember });
    const response = await t.me.request('/api/me/name', send('PUT', { name: 'New' }));
    expect(response.status).toBe(403);
    expect(t.store.setName).not.toHaveBeenCalled();
  });

  it('refuses every admin change, even viewing as an administrator', async () => {
    const t = setup({ session: { role: 'administrator', expiresAt: until } });
    const changes: [string, string][] = [
      ['POST', `/api/admin/people/${MEMBER}/decision`],
      ['PUT', `/api/admin/people/${MEMBER}/roles`],
      ['PUT', `/api/admin/people/${MEMBER}/status`],
      ['PUT', `/api/admin/people/${MEMBER}/placements`],
      ['PUT', `/api/admin/classes/${MEMBER}`],
      ['PUT', `/api/admin/years/${MEMBER}`],
    ];
    for (const [method, path] of changes) {
      expect((await t.app.request(path, send(method, {}))).status, path).toBe(403);
    }
    expect(t.store.changeRoles).not.toHaveBeenCalled();
    expect(t.store.saveEntry).not.toHaveBeenCalled();
  });

  it('sends no note text', async () => {
    const session = vi.fn<PeopleStore['session']>(async () => asMember);
    const get = setup().store.get;
    const store = fakeStore();
    const notes = await setupNotesApp({
      store,
      people: { get, session },
      authenticate: () => ({ userId: SUPPORT }),
    });
    const response = await notes.app.request('/api/notes');
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain('buy milk');
    expect(store.list).not.toHaveBeenCalled();
  });
});
