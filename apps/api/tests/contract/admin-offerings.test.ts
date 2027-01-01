// Contract tests for terms, groups, and built classes
// (docs/specs/024-class-builder/contracts/api.md). Who may call each route is also in
// access-matrix.test.ts; here it is what each one answers, and what never leaves.
import {
  errorBodySchema,
  offeringListSchema,
  offeringSchema,
  personDetailSchema,
  termListSchema,
  type Offering,
  type Role,
} from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const TARGET = '019a0000-0000-4000-8000-000000000002';
const ID = '019a0000-0000-4000-8000-00000000000c';
const PROGRAM = '019a0000-0000-4000-8000-0000000000a1';
const YEAR = '019a0000-0000-4000-8000-0000000000a2';
const TERM = '019a0000-0000-4000-8000-0000000000a3';
const GONE = '019a0000-0000-4000-8000-0000000000a4';

const offering: Offering = {
  id: ID,
  programId: PROGRAM,
  yearId: YEAR,
  termId: TERM,
  title: 'Liturgy',
  description: 'What we read',
  notes: 'The key is under the mat',
  closed: false,
  version: 2,
};
/** Nothing of these may reach a log. */
const SECRETS = /Liturgy|What we read|under the mat|Ada|@example/;

function setup(roles: Role[] = ['administrator'], session?: SupportSession) {
  const caller: Person = {
    userId: CALLER,
    email: 'caller@example.com',
    name: 'Ada',
    status: 'approved',
    roles,
    placements: [],
    createdAt: '2026-12-08T12:00:00.000Z',
    version: 1,
  };
  const names: Record<string, string> = { class: 'AA', year: 'Year 1', term: 'Fall 2027' };
  const ids: Record<string, string> = { class: PROGRAM, year: YEAR, term: TERM };
  const store = {
    get: vi.fn<PeopleStore['get']>(async () => caller),
    session: vi.fn<PeopleStore['session']>(async () => session),
    entries: vi.fn<PeopleStore['entries']>(async (kind) =>
      kind === 'group' ? [] : [{ id: ids[kind]!, name: names[kind]!, retired: false, order: 1 }],
    ),
    saveEntry: vi.fn<PeopleStore['saveEntry']>(),
    changes: vi.fn<PeopleStore['changes']>(async () => []),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
  };
  const classes = noClasses();
  classes.offerings.list.mockResolvedValue({ move: 'none', offerings: [offering] });
  classes.offerings.save.mockResolvedValue(offering);
  const lines: string[] = [];
  const app = createAdminApp({
    authenticate: () => ({ userId: CALLER }),
    store: store as unknown as PeopleStore,
    ...classes,
    ...noProfile(),
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => void lines.push(line) }),
  });
  return { app, store, offerings: classes.offerings, lines };
}

const send = (method: string, body?: unknown, key: string | null = crypto.randomUUID()) => ({
  method,
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const save = {
  programId: PROGRAM,
  yearId: YEAR,
  termId: TERM,
  closed: false,
  version: 2,
};
const events = (lines: string[], event: string) =>
  lines
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((line) => line.event === event);
const codeOf = async (response: Response) =>
  errorBodySchema.parse(await response.json()).error.code;

describe('GET /api/admin/offerings', () => {
  const list = async (t: ReturnType<typeof setup>) => {
    const response = await t.app.request('/api/admin/offerings');
    expect(response.status).toBe(200);
    return offeringListSchema.parse(await response.json());
  };

  it('gives an administrator the notes', async () => {
    expect(await list(setup())).toEqual({ move: 'none', offerings: [offering] });
  });

  it.each<[string, Role[], SupportSession | undefined]>([
    ['support', ['support'], undefined],
    [
      'support viewing as an administrator',
      ['support'],
      { role: 'administrator', expiresAt: '2026-12-09T13:00:00.000Z' },
    ],
    [
      'an administrator with support, in a view',
      ['administrator', 'support'],
      { role: 'administrator', expiresAt: '2026-12-09T13:00:00.000Z' },
    ],
  ])('gives %s no notes', async (_who, roles, session) => {
    const response = await setup(roles, session).app.request('/api/admin/offerings');
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain('under the mat');
    expect(offeringListSchema.parse(JSON.parse(text)).offerings[0]).toMatchObject({
      title: 'Liturgy',
      description: 'What we read',
    });
  });
});

describe('PUT /api/admin/offerings/{id}', () => {
  const path = `/api/admin/offerings/${ID}`;

  it('saves, answers the class, and logs IDs only', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const body = { ...save, title: 'Liturgy', notes: 'a\r\nunder the mat' };
    const response = await t.app.request(path, send('PUT', body, key));
    expect(response.status).toBe(200);
    expect(offeringSchema.parse(await response.json())).toEqual(offering);
    expect(t.offerings.save).toHaveBeenCalledExactlyOnceWith({
      ...body,
      notes: 'a\nunder the mat',
      id: ID,
      actorId: CALLER,
      idempotencyKey: key,
    });
    expect(events(t.lines, 'offering.save')).toMatchObject([{ offeringId: ID, outcome: 'saved' }]);
    expect(t.lines.join()).not.toMatch(SECRETS);
  });

  it.each([
    [404, 'not_found'],
    [409, 'conflict'],
    [400, 'invalid_request'],
    [409, 'idempotency_key_reused'],
  ] as const)('passes on the refusal %i %s, and logs only the code', async (status, code) => {
    const t = setup();
    t.offerings.save.mockRejectedValue(new AppError(status, code, 'Liturgy is not there.'));
    const response = await t.app.request(path, send('PUT', save));
    expect(response.status).toBe(status);
    expect(await codeOf(response)).toBe(code);
    expect(events(t.lines, 'offering.save')).toMatchObject([{ outcome: code }]);
    expect(t.lines.join()).not.toMatch(SECRETS);
  });

  it('accepts two long texts', async () => {
    const t = setup();
    const long = '€'.repeat(2000);
    const body = { ...save, description: long, notes: long };
    expect((await t.app.request(path, send('PUT', body))).status).toBe(200);
  });

  it.each([
    ['no request key', path, send('PUT', save, null), 400],
    ['a made-up ID', '/api/admin/offerings/abc', send('PUT', save), 400],
    ['a field it does not know', path, send('PUT', { ...save, from: {} }), 400],
    ['a body that is too large', path, send('PUT', { ...save, notes: 'x'.repeat(33_000) }), 413],
  ])('refuses %s', async (_what, address, init, status) => {
    const t = setup();
    expect((await t.app.request(address, init)).status).toBe(status);
    expect(t.offerings.save).not.toHaveBeenCalled();
  });
});

describe.each([
  ['terms', 'term'],
  ['groups', 'group'],
] as const)('/api/admin/%s', (list, kind) => {
  const path = `/api/admin/${list}/${ID}`;

  it('lists and saves them, in order', async () => {
    const t = setup();
    const response = await t.app.request(`/api/admin/${list}`);
    expect(termListSchema.safeParse(await response.json()).success).toBe(true);
    const body = { name: ' Fall 2027 ', retired: false, order: 2 };
    const saved = await t.app.request(path, send('PUT', body));
    expect(await saved.json()).toEqual({ id: ID, ...body, name: 'Fall 2027' });
    expect(t.store.saveEntry).toHaveBeenCalledWith(expect.objectContaining({ kind, order: 2 }));
  });

  it('deletes one, with nothing to answer, and logs it', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.app.request(path, send('DELETE', undefined, key));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(t.offerings.deleteEntry).toHaveBeenCalledExactlyOnceWith({
      kind,
      id: ID,
      actorId: CALLER,
      idempotencyKey: key,
    });
    expect(events(t.lines, 'entry.delete')).toMatchObject([
      { operation: kind, entryId: ID, outcome: 'deleted' },
    ]);
  });

  it.each([
    [404, 'not_found'],
    [409, 'not_retired'],
    [409, 'in_use'],
    [409, 'conflict'],
  ] as const)('passes on the refusal %i %s', async (status, code) => {
    const t = setup();
    t.offerings.deleteEntry.mockRejectedValue(new AppError(status, code, 'No.'));
    const response = await t.app.request(path, send('DELETE'));
    expect(response.status).toBe(status);
    expect(await codeOf(response)).toBe(code);
    expect(events(t.lines, 'entry.delete')).toMatchObject([{ operation: kind, outcome: code }]);
  });

  it('needs a request key to delete', async () => {
    const t = setup();
    expect((await t.app.request(path, send('DELETE', undefined, null))).status).toBe(400);
    expect(t.offerings.deleteEntry).not.toHaveBeenCalled();
  });
});

describe('a person’s history', () => {
  const standing = { status: 'approved' as const, roles: ['student' as const], placements: [] };
  const change = (id: string) => ({
    actor: 'owner',
    action: 'class-add' as const,
    at: '2026-12-08T12:00:00.000Z',
    before: standing,
    after: standing,
    offering: { id, as: 'student' as const },
  });

  async function history(found: Offering | undefined, id = ID) {
    const t = setup();
    t.store.changes.mockResolvedValue([change(id)]);
    t.offerings.get.mockResolvedValue(found);
    const response = await t.app.request(`/api/admin/people/${TARGET}`);
    expect(response.status).toBe(200);
    return personDetailSchema.parse(await response.json()).changes[0]?.class;
  }

  it('names the class by its title, else by its line, as it is now', async () => {
    expect(await history(offering)).toEqual({ name: 'Liturgy', as: 'student' });
    expect(await history({ ...offering, title: undefined })).toEqual({
      name: 'AA · Year 1 · Fall 2027',
      as: 'student',
    });
  });

  it('says so when the class is gone', async () => {
    expect(await history(undefined, GONE)).toEqual({ name: 'A deleted class', as: 'student' });
  });
});
