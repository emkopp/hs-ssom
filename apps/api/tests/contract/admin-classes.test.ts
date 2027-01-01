// Contract tests for the class and year lists and placements
// (docs/specs/004-roles-and-admin/contracts/api.md), with every refusal.
import { classListSchema, meSchema, yearListSchema, type Role } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore, Person } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const TARGET = '019a0000-0000-4000-8000-000000000002';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const placements = [{ classId: CLASS, yearId: YEAR }];
const person = (over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles: ['administrator'],
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

function setup(caller: Person = person()) {
  const store = {
    get: vi.fn<PeopleStore['get']>(async () => caller),
    setName: vi.fn<PeopleStore['setName']>(),
    session: vi.fn<PeopleStore['session']>(),
    startSession: vi.fn<PeopleStore['startSession']>(),
    endSession: vi.fn<PeopleStore['endSession']>(),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
    addCompletion: vi.fn<PeopleStore['addCompletion']>(),
    removeCompletion: vi.fn<PeopleStore['removeCompletion']>(),
    queue: vi.fn<PeopleStore['queue']>(),
    decide: vi.fn<PeopleStore['decide']>(),
    members: vi.fn<PeopleStore['members']>(async () => ({ people: [], nextCursor: null })),
    findByEmail: vi.fn<PeopleStore['findByEmail']>(),
    changes: vi.fn<PeopleStore['changes']>(),
    changeRoles: vi.fn<PeopleStore['changeRoles']>(),
    changeStatus: vi.fn<PeopleStore['changeStatus']>(),
    changePlacements: vi.fn<PeopleStore['changePlacements']>(async () =>
      person({ userId: TARGET, roles: ['student'], placements, version: 4 }),
    ),
    entries: vi.fn<PeopleStore['entries']>(async (kind) =>
      kind === 'class'
        ? [{ id: CLASS, name: '2026-27', retired: false }]
        : [{ id: YEAR, name: 'First year', order: 1, retired: false }],
    ),
    entry: vi.fn<PeopleStore['entry']>(async (kind, id) => ({
      id,
      name: kind === 'class' ? '2026-27' : 'First year',
      retired: false,
    })),
    saveEntry: vi.fn<PeopleStore['saveEntry']>(),
  };
  const options = {
    authenticate: () => ({ userId: CALLER }),
    store,
    ...noProfile(),
    ...noClasses(),
    metrics: createMetrics({ environment: 'test', write: () => {} }),
    loggerFor: (correlationId: string) =>
      createLogger({ functionName: 'test', correlationId, write: () => {} }),
  };
  return { app: createAdminApp(options), me: createMeApp(options), store };
}

const put = (body: unknown, key: string | null = crypto.randomUUID()) => ({
  method: 'PUT',
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(body),
});

describe('the lists', () => {
  it('shows classes and years to support', async () => {
    const t = setup(person({ roles: ['support'] }));
    const classes = await t.app.request('/api/admin/classes');
    expect(classListSchema.parse(await classes.json()).items[0]?.name).toBe('2026-27');
    const years = await t.app.request('/api/admin/years');
    expect(yearListSchema.parse(await years.json()).items[0]?.order).toBe(1);
  });

  it.each([
    ['classes', 'class', { name: ' 2027-28 ', retired: false }, { name: '2027-28' }],
    ['years', 'year', { name: 'Second year', order: 2, retired: true }, { order: 2 }],
  ])('saves one of the %s', async (path, kind, body, expected) => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.app.request(`/api/admin/${path}/${CLASS}`, put(body, key));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: CLASS, ...expected });
    expect(t.store.saveEntry).toHaveBeenCalledExactlyOnceWith({
      ...body,
      ...expected,
      kind,
      id: CLASS,
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it('marks an entry that is being deleted, and leaves the mark out of the others', async () => {
    const t = setup();
    t.store.entries.mockResolvedValue([
      { id: CLASS, name: 'Going', retired: true, deleting: true },
      { id: YEAR, name: 'Staying', retired: true },
    ]);
    expect(await (await t.app.request('/api/admin/classes')).json()).toEqual({
      items: [
        { id: CLASS, name: 'Going', retired: true, deleting: true },
        { id: YEAR, name: 'Staying', retired: true },
      ],
    });
  });

  it.each([
    ['a mark of a delete', `classes/${CLASS}`, { name: 'x', retired: true, deleting: true }],
    ['an empty name', `classes/${CLASS}`, { name: ' ', retired: false }],
    ['no retired mark', `classes/${CLASS}`, { name: 'x' }],
    // A program may have a place in the order (spec 024), within the same limits as a year's.
    ['an order too high', `classes/${CLASS}`, { name: 'x', retired: false, order: 1000 }],
    [
      'an order that is no whole number',
      `classes/${CLASS}`,
      { name: 'x', retired: false, order: 1.5 },
    ],
    ['a year with no order', `years/${YEAR}`, { name: 'x', retired: false }],
    ['a made-up ID', 'classes/abc', { name: 'x', retired: false }],
  ])('refuses %s with 400', async (_what, path, body) => {
    const t = setup();
    expect((await t.app.request(`/api/admin/${path}`, put(body))).status).toBe(400);
    expect(t.store.saveEntry).not.toHaveBeenCalled();
  });

  it.each<Role>(['support', 'teacher'])('refuses a change by %s', async (role) => {
    const t = setup(person({ roles: [role] }));
    const response = await t.app.request(
      `/api/admin/classes/${CLASS}`,
      put({ name: 'x', retired: false }),
    );
    expect(response.status).toBe(403);
    expect(t.store.saveEntry).not.toHaveBeenCalled();
  });

  it('refuses a guest reading a list', async () => {
    const t = setup(person({ roles: ['guest'] }));
    expect((await t.app.request('/api/admin/classes')).status).toBe(403);
    expect(t.store.entries).not.toHaveBeenCalled();
  });
});

describe('PUT placements', () => {
  const path = `/api/admin/people/${TARGET}/placements`;

  it('changes them, as the caller', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.app.request(path, put({ version: 3, placements }, key));
    expect(response.status).toBe(200);
    expect(t.store.changePlacements).toHaveBeenCalledExactlyOnceWith({
      version: 3,
      placements,
      actorId: CALLER,
      userId: TARGET,
      idempotencyKey: key,
    });
  });

  it.each([
    ['the same placement twice', { version: 3, placements: [...placements, ...placements] }],
    ['a class with no year', { version: 3, placements: [{ classId: CLASS }] }],
    ['too many', { version: 3, placements: Array.from({ length: 21 }, () => placements[0]) }],
    ['no version', { placements }],
  ])('refuses %s with 400', async (_what, body) => {
    const t = setup();
    expect((await t.app.request(path, put(body))).status).toBe(400);
    expect(t.store.changePlacements).not.toHaveBeenCalled();
  });

  it('refuses support', async () => {
    const t = setup(person({ roles: ['support'] }));
    expect((await t.app.request(path, put({ version: 3, placements }))).status).toBe(403);
    expect(t.store.changePlacements).not.toHaveBeenCalled();
  });
});

describe('filtering the member list', () => {
  it('passes on the class and year', async () => {
    const t = setup();
    await t.app.request(`/api/admin/people?classId=${CLASS}&yearId=${YEAR}`);
    expect(t.store.members).toHaveBeenCalledExactlyOnceWith({
      status: 'approved',
      classId: CLASS,
      yearId: YEAR,
    });
  });
});

describe('GET /api/me', () => {
  it('names the class and year of each placement', async () => {
    const t = setup(person({ roles: ['student'], placements }));
    const body = meSchema.parse(await (await t.me.request('/api/me')).json());
    expect(body.placements).toEqual([
      { classId: CLASS, yearId: YEAR, className: '2026-27', yearName: 'First year' },
    ]);
  });
});
