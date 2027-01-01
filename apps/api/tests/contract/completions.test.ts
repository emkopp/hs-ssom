// Contract tests for completions (docs/specs/023-account-and-navigation, FR-018, FR-020, FR-025):
// who reads what, what the requests may hold, and what is never logged. Who may call which
// route at all is in access-matrix.test.ts, and what is kept is in integration/completions.test.ts.
import { completionsSchema, personDetailSchema, ROLES, STATUSES, type Role } from '@hs-ssom/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeptCompletion, PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const CLASS = '019a0000-0000-4000-8000-0000000000c1';
const YEAR = '019a0000-0000-4000-8000-0000000000e1';
const ONE = '019a0000-0000-4000-8000-0000000000d1';
const until = '2026-12-09T13:00:00.000Z';

const person = (userId: string, roles: Role[], over: Partial<Person> = {}): Person => ({
  userId,
  email: `${userId}@example.com`,
  name: 'Sam',
  status: 'approved',
  roles,
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

const kept = (className: string, over: Partial<KeptCompletion> = {}): KeptCompletion => ({
  id: ONE,
  classId: CLASS,
  className,
  yearId: YEAR,
  yearName: 'Year 1',
  date: '2026-12-01',
  recordedBy: 'an-administrator',
  recordedAt: '2026-12-02T12:00:00.000Z',
  ...over,
});

/** What a page is told: no IDs of the class or year level, and not who recorded it. */
const shownAs = (className: string) => ({
  id: ONE,
  className,
  yearName: 'Year 1',
  date: '2026-12-01',
});

interface Who {
  caller?: Person | undefined;
  member?: Person;
  session?: SupportSession;
  completions?: Record<string, KeptCompletion[]>;
}

function setup({
  caller = person(CALLER, ['student']),
  member = person(MEMBER, ['student']),
  session,
  completions = { [CALLER]: [kept('Own class')], [MEMBER]: [kept('Their class')] },
}: Who = {}) {
  const lines: string[] = [];
  const store = {
    get: vi.fn<PeopleStore['get']>(async (id) =>
      id === CALLER ? caller : id === MEMBER ? member : undefined,
    ),
    session: vi.fn<PeopleStore['session']>(async () => session),
    entry: vi.fn<PeopleStore['entry']>(),
    setName: vi.fn<PeopleStore['setName']>(),
    changes: vi.fn<PeopleStore['changes']>(async () => []),
    completions: vi.fn<PeopleStore['completions']>(async (id) => completions[id] ?? []),
    addCompletion: vi.fn<PeopleStore['addCompletion']>(async () => ({ ...member, version: 2 })),
    removeCompletion: vi.fn<PeopleStore['removeCompletion']>(async () => ({
      ...member,
      version: 2,
    })),
  };
  const options = {
    authenticate: () => ({ userId: CALLER }),
    ...noProfile(),
    ...noClasses(),
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId: string) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  };
  return {
    store,
    lines,
    me: createMeApp({ ...options, store }),
    admin: createAdminApp({ ...options, store: store as unknown as PeopleStore }),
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
const ADD = `/api/admin/people/${MEMBER}/completions`;
const REMOVE = `${ADD}/${ONE}`;
const good = { version: 1, classId: CLASS, yearId: YEAR, date: '2026-12-01' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-30T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('GET /api/me/completions', () => {
  const read = async (t: ReturnType<typeof setup>) => {
    const response = await t.me.request('/api/me/completions');
    expect(response.status).toBe(200);
    return completionsSchema.parse(await response.json()).completions;
  };

  it.each(STATUSES)('gives a person who is %s their own', async (status) => {
    const t = setup({ caller: person(CALLER, ['student'], { status }) });
    expect(await read(t)).toEqual([shownAs('Own class')]);
  });

  it.each(ROLES)('gives an approved %s their own, whatever the request says', async (role) => {
    const t = setup({ caller: person(CALLER, [role]) });
    const response = await t.me.request(`/api/me/completions?userId=${MEMBER}`);
    expect(await response.json()).toEqual({ completions: [shownAs('Own class')] });
    expect(t.store.completions).toHaveBeenCalledExactlyOnceWith(CALLER);
  });

  it('gives an empty list to an account with no record', async () => {
    const t = setup({ caller: undefined });
    t.store.get.mockResolvedValue(undefined);
    expect(await read(t)).toEqual([]);
    expect(t.store.completions).not.toHaveBeenCalled();
  });

  const support = person(CALLER, ['support']);

  it('gives the viewed person’s during a view of them', async () => {
    const t = setup({ caller: support, session: { userId: MEMBER, expiresAt: until } });
    expect(await read(t)).toEqual([shownAs('Their class')]);
    expect(t.store.completions).toHaveBeenCalledExactlyOnceWith(MEMBER);
  });

  it('gives nothing during a view of someone who may not be viewed any more', async () => {
    const member = person(MEMBER, ['administrator']);
    const t = setup({ caller: support, member, session: { userId: MEMBER, expiresAt: until } });
    expect(await read(t)).toEqual([]);
    expect(t.store.completions).not.toHaveBeenCalled();
  });

  it.each(ROLES)('shows nothing of the support person’s own in a view as %s', async (role) => {
    const t = setup({ caller: support, session: { role, expiresAt: until } });
    expect(await read(t)).toEqual([]);
    expect(t.store.completions).not.toHaveBeenCalled();
  });
});

describe('completions on a person’s page in Admin', () => {
  const detail = async (t: ReturnType<typeof setup>) => {
    const response = await t.admin.request(`/api/admin/people/${MEMBER}`);
    expect(response.status).toBe(200);
    return (await response.json()) as Record<string, unknown>;
  };

  it.each(['administrator', 'support'] as const)('are read by %s', async (role) => {
    const t = setup({ caller: person(CALLER, [role]) });
    expect(personDetailSchema.parse(await detail(t)).completions).toEqual([shownAs('Their class')]);
  });

  // Pages that were open before there were completions refuse a field that they do not know.
  it('are left out, not empty, when there are none', async () => {
    const t = setup({ caller: person(CALLER, ['administrator']), completions: {} });
    expect(await detail(t)).not.toHaveProperty('completions');
  });

  it.each(['guest', 'student', 'teacher'] as const)('are not read by %s', async (role) => {
    const t = setup({ caller: person(CALLER, [role]) });
    expect((await t.admin.request(`/api/admin/people/${MEMBER}`)).status).toBe(403);
    expect(t.store.completions).not.toHaveBeenCalled();
  });
});

describe('recording and removing', () => {
  const administrator = person(CALLER, ['administrator']);

  it('records one, with the semester trimmed, and answers as other changes do', async () => {
    const t = setup({ caller: administrator });
    const key = crypto.randomUUID();
    const response = await t.admin.request(
      ADD,
      send('POST', { ...good, semester: '  Fall 2026 ' }, key),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      userId: MEMBER,
      status: 'approved',
      roles: ['student'],
      version: 2,
    });
    expect(t.store.addCompletion).toHaveBeenCalledExactlyOnceWith({
      ...good,
      semester: 'Fall 2026',
      actorId: CALLER,
      userId: MEMBER,
      idempotencyKey: key,
    });
  });

  it('removes one', async () => {
    const t = setup({ caller: administrator });
    const key = crypto.randomUUID();
    const response = await t.admin.request(REMOVE, send('DELETE', { version: 1 }, key));
    expect(response.status).toBe(200);
    expect(t.store.removeCompletion).toHaveBeenCalledExactlyOnceWith({
      version: 1,
      completionId: ONE,
      actorId: CALLER,
      userId: MEMBER,
      idempotencyKey: key,
    });
  });

  it.each([
    ['no date', { ...good, date: undefined }],
    ['a day that is not', { ...good, date: '2027-02-30' }],
    ['a date after today everywhere', { ...good, date: '2027-01-01' }],
    ['an empty semester', { ...good, semester: '   ' }],
    ['a semester of 41', { ...good, semester: 'x'.repeat(41) }],
    ['a name of its own', { ...good, className: 'Made up' }],
    ['no version', { ...good, version: undefined }],
  ])('refuses %s', async (_, body) => {
    const t = setup({ caller: administrator });
    expect((await t.admin.request(ADD, send('POST', body))).status).toBe(400);
    expect(t.store.addCompletion).not.toHaveBeenCalled();
  });

  it('refuses a change without a request key, or too large', async () => {
    const t = setup({ caller: administrator });
    expect((await t.admin.request(ADD, send('POST', good, null))).status).toBe(400);
    expect((await t.admin.request(REMOVE, send('DELETE', { version: 1 }, null))).status).toBe(400);
    const large = { ...good, semester: 'x'.repeat(4 * 1024) };
    expect((await t.admin.request(ADD, send('POST', large))).status).toBe(413);
    expect(t.store.addCompletion).not.toHaveBeenCalled();
    expect(t.store.removeCompletion).not.toHaveBeenCalled();
  });

  it.each([{ role: 'administrator' } as const, { userId: MEMBER }])(
    'refuses both during a support view of %j',
    async (view) => {
      const t = setup({
        caller: person(CALLER, ['support', 'administrator']),
        session: { ...view, expiresAt: until },
      });
      expect((await t.admin.request(ADD, send('POST', good))).status).toBe(403);
      expect((await t.admin.request(REMOVE, send('DELETE', { version: 1 }))).status).toBe(403);
      expect(t.store.addCompletion).not.toHaveBeenCalled();
      expect(t.store.removeCompletion).not.toHaveBeenCalled();
    },
  );

  it('says that one is already recorded', async () => {
    const t = setup({ caller: administrator });
    t.store.addCompletion.mockRejectedValue(
      new AppError(409, 'already_recorded', 'This completion is already recorded.'),
    );
    const response = await t.admin.request(ADD, send('POST', good));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'already_recorded' } });
  });
});

describe('the log', () => {
  it('holds no completion, when all goes well or a write fails', async () => {
    const t = setup({ caller: person(CALLER, ['administrator']) });
    await t.me.request('/api/me/completions');
    await t.admin.request(`/api/admin/people/${MEMBER}`);
    await t.admin.request(ADD, send('POST', { ...good, semester: 'Secret semester' }));
    t.store.addCompletion.mockRejectedValue(new Error('the table is gone'));
    await t.admin.request(ADD, send('POST', { ...good, semester: 'Secret semester' }));
    const log = t.lines.join('');
    expect(log).toContain('request.error');
    for (const value of ['Secret semester', 'Own class', 'Their class', 'Year 1', CLASS]) {
      expect(log).not.toContain(value);
    }
  });
});
