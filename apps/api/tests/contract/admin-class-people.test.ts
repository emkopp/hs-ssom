// Contract tests for the people of a class, copying, and a person's classes
// (docs/specs/024-class-builder/contracts/api.md, "People of a Class"). Who may call each
// route is also in access-matrix.test.ts.
import {
  classPeopleSchema,
  copyPreviewSchema,
  copyResultSchema,
  decisionResultSchema,
  errorBodySchema,
  personClassesSchema,
  personDetailSchema,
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
const FROM = '019a0000-0000-4000-8000-00000000000d';
const PROGRAM = '019a0000-0000-4000-8000-0000000000a1';
const YEAR = '019a0000-0000-4000-8000-0000000000a2';
const TERM = '019a0000-0000-4000-8000-0000000000a3';

const offering: Offering = {
  id: ID,
  programId: PROGRAM,
  yearId: YEAR,
  termId: TERM,
  title: 'Liturgy',
  notes: 'The key is under the mat',
  closed: true,
  version: 2,
};
/** Nothing of these may reach a log. */
const SECRETS = /Liturgy|under the mat|Bea|Ada|@example/;

const bea: Person = {
  userId: TARGET,
  email: 'bea@example.com',
  name: 'Bea',
  status: 'approved',
  roles: ['student'],
  placements: [{ classId: PROGRAM, yearId: YEAR }],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 3,
};

function setup(roles: Role[] = ['administrator'], session?: SupportSession) {
  const caller: Person = { ...bea, userId: CALLER, name: 'Ada', roles, placements: [] };
  const names: Record<string, string> = { class: 'AA', year: 'Year 1', term: 'Fall 2027' };
  const ids: Record<string, string> = { class: PROGRAM, year: YEAR, term: TERM };
  const store = {
    get: vi.fn<PeopleStore['get']>(async (userId) => (userId === TARGET ? bea : caller)),
    session: vi.fn<PeopleStore['session']>(async () => session),
    entries: vi.fn<PeopleStore['entries']>(async (kind) =>
      kind === 'group' ? [] : [{ id: ids[kind]!, name: names[kind]!, retired: false, order: 1 }],
    ),
    changes: vi.fn<PeopleStore['changes']>(async () => []),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
    changePlacements: vi.fn<PeopleStore['changePlacements']>(async () => bea),
  };
  const classes = noClasses();
  classes.offerings.list.mockResolvedValue({ move: 'none', offerings: [offering] });
  classes.offerings.attach.mockResolvedValue(bea);
  classes.offerings.detach.mockResolvedValue(bea);
  classes.offerings.people.mockResolvedValue([{ ...bea, as: 'student' }]);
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
const events = (lines: string[], event: string) =>
  lines
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((line) => line.event === event);
const codeOf = async (response: Response) =>
  errorBodySchema.parse(await response.json()).error.code;

const PEOPLE = `/api/admin/offerings/${ID}/people`;
const ONE = `${PEOPLE}/${TARGET}`;
const COPY = `/api/admin/offerings/${ID}/copy`;
const MEMBER = { userId: TARGET, name: 'Bea', email: 'bea@example.com', as: 'student' as const };

describe('the people of a class', () => {
  it.each<[string, Role[]]>([
    ['an administrator', ['administrator']],
    ['support', ['support']],
  ])('are listed for %s, with their standing', async (_who, roles) => {
    const response = await setup(roles).app.request(PEOPLE);
    expect(classPeopleSchema.parse(await response.json()).people).toEqual([
      { ...MEMBER, status: 'approved', roles: ['student'], version: 3 },
    ]);
  });

  it('adds one, answers the decision shape, and logs IDs only', async () => {
    const t = setup();
    const key = crypto.randomUUID();
    const response = await t.app.request(ONE, send('PUT', { version: 2, as: 'student' }, key));
    expect(response.status).toBe(200);
    expect(decisionResultSchema.parse(await response.json())).toEqual({
      userId: TARGET,
      status: 'approved',
      roles: ['student'],
      version: 3,
    });
    expect(t.offerings.attach).toHaveBeenCalledExactlyOnceWith({
      offeringId: ID,
      userId: TARGET,
      version: 2,
      as: 'student',
      actorId: CALLER,
      idempotencyKey: key,
    });
    expect(events(t.lines, 'offering.attach')).toMatchObject([
      { offeringId: ID, userId: TARGET, as: 'student', outcome: 'done' },
    ]);
    expect(t.lines.join()).not.toMatch(SECRETS);
  });

  it('removes one and logs it', async () => {
    const t = setup();
    const response = await t.app.request(ONE, send('DELETE', { version: 3 }));
    expect(response.status).toBe(200);
    expect(t.offerings.detach).toHaveBeenCalledWith(
      expect.objectContaining({ offeringId: ID, userId: TARGET, version: 3 }),
    );
    expect(events(t.lines, 'offering.detach')).toMatchObject([{ userId: TARGET, outcome: 'done' }]);
  });

  it.each([
    [400, 'invalid_request'],
    [404, 'not_found'],
    [409, 'conflict'],
    [409, 'class_full'],
    [409, 'too_many_classes'],
  ] as const)('passes on the refusal %i %s, and logs only the code', async (status, code) => {
    const t = setup();
    t.offerings.attach.mockRejectedValue(new AppError(status, code, 'Bea cannot.'));
    const response = await t.app.request(ONE, send('PUT', { version: 2, as: 'student' }));
    expect(response.status).toBe(status);
    expect(await codeOf(response)).toBe(code);
    expect(events(t.lines, 'offering.attach')).toMatchObject([{ outcome: code }]);
    expect(t.lines.join()).not.toMatch(SECRETS);
  });

  it.each([
    ['no request key', ONE, send('PUT', { version: 1, as: 'student' }, null)],
    ['another way of being in it', ONE, send('PUT', { version: 1, as: 'guest' })],
    ['a made-up person', `${PEOPLE}/abc`, send('PUT', { version: 1, as: 'student' })],
    ['an extra field', ONE, send('DELETE', { version: 1, as: 'student' })],
  ])('refuses %s', async (_what, path, init) => {
    const t = setup();
    expect((await t.app.request(path, init)).status).toBe(400);
    expect(t.offerings.attach).not.toHaveBeenCalled();
    expect(t.offerings.detach).not.toHaveBeenCalled();
  });

  it.each<[string, Role[], SupportSession | undefined]>([
    ['support', ['support'], undefined],
    [
      'an administrator in a view',
      ['administrator', 'support'],
      { role: 'administrator', expiresAt: '2027-09-09T13:00:00.000Z' },
    ],
  ])('lets %s change nothing', async (_who, roles, session) => {
    const t = setup(roles, session);
    for (const [path, init] of [
      [ONE, send('PUT', { version: 1, as: 'student' })],
      [ONE, send('DELETE', { version: 1 })],
      [COPY, send('POST', { from: FROM, userIds: [TARGET] })],
    ] as const) {
      expect((await t.app.request(path, init)).status).toBe(403);
    }
    expect(t.offerings.attach).not.toHaveBeenCalled();
    expect(t.offerings.detach).not.toHaveBeenCalled();
    expect(t.offerings.copy).not.toHaveBeenCalled();
  });
});

describe('copying', () => {
  const leftOut = [{ ...MEMBER, userId: CALLER, reason: 'role_lost' as const }];

  it('previews, writing nothing', async () => {
    const t = setup(['support']);
    t.offerings.previewCopy.mockResolvedValue({ add: [MEMBER], already: [], leftOut });
    const response = await t.app.request(`${COPY}?from=${FROM}`);
    expect(copyPreviewSchema.parse(await response.json())).toEqual({
      add: [MEMBER],
      already: [],
      leftOut,
    });
    expect(t.offerings.previewCopy).toHaveBeenCalledWith(ID, FROM);
    expect(t.offerings.copy).not.toHaveBeenCalled();
  });

  it('adds, and logs counts only', async () => {
    const t = setup();
    t.offerings.copy.mockResolvedValue({ added: [MEMBER], leftOut });
    const key = crypto.randomUUID();
    const body = { from: FROM, userIds: [TARGET] };
    const response = await t.app.request(COPY, send('POST', body, key));
    expect(copyResultSchema.parse(await response.json())).toEqual({ added: [MEMBER], leftOut });
    expect(t.offerings.copy).toHaveBeenCalledExactlyOnceWith({
      ...body,
      offeringId: ID,
      actorId: CALLER,
      idempotencyKey: key,
    });
    const [line] = events(t.lines, 'offering.copy');
    expect(line).toMatchObject({ offeringId: ID, fromOfferingId: FROM, added: 1, leftOut: 1 });
    expect(t.lines.join()).not.toMatch(SECRETS);
    expect(t.lines.join()).not.toContain(TARGET);
  });

  it.each([
    ['more than 200 people', { from: FROM, userIds: Array.from({ length: 201 }, () => TARGET) }],
    ['one listed twice', { from: FROM, userIds: [TARGET, TARGET] }],
    ['no source', { userIds: [] }],
  ])('refuses %s', async (_what, body) => {
    const t = setup();
    expect((await t.app.request(COPY, send('POST', body))).status).toBe(400);
    expect(t.offerings.copy).not.toHaveBeenCalled();
  });

  it('refuses a body that is too large', async () => {
    const t = setup();
    const body = { from: FROM, userIds: [], more: 'x'.repeat(17_000) };
    expect((await t.app.request(COPY, send('POST', body))).status).toBe(413);
  });
});

describe('a person’s classes', () => {
  const path = `/api/admin/people/${TARGET}/classes`;

  it('are named as they are now, in order', async () => {
    const t = setup(['support']);
    t.offerings.attachments.mockResolvedValue([
      { offeringId: ID, as: 'student' },
      // Hidden or gone: left out.
      { offeringId: FROM, as: 'teacher' },
    ]);
    const response = await t.app.request(path);
    const text = await response.text();
    expect(personClassesSchema.parse(JSON.parse(text)).classes).toEqual([
      {
        id: ID,
        as: 'student',
        programName: 'AA',
        yearName: 'Year 1',
        termName: 'Fall 2027',
        title: 'Liturgy',
        closed: true,
      },
    ]);
    expect(text).not.toContain('under the mat');
  });

  it('are not found for someone who is not there', async () => {
    const t = setup();
    t.store.get.mockImplementation(async (userId) =>
      userId === CALLER ? { ...bea, userId: CALLER, roles: ['administrator'] } : undefined,
    );
    expect((await t.app.request(path)).status).toBe(404);
  });

  it('leave a person’s page as it was for those without class history', async () => {
    const t = setup();
    const response = await t.app.request(`/api/admin/people/${TARGET}`);
    const body = personDetailSchema.parse(await response.json());
    expect(body).not.toHaveProperty('classes');
    expect(body.placements).toEqual(bea.placements);
    expect(body.changes).toEqual([]);
  });
});

describe('the switch and placements', () => {
  const put = `/api/admin/people/${TARGET}/placements`;

  it.each(['moving', 'moved'] as const)('refuses a change of placements while %s', async (move) => {
    const t = setup();
    t.offerings.move.mockResolvedValue(move);
    const response = await t.app.request(put, send('PUT', { version: 1, placements: [] }));
    expect(response.status).toBe(409);
    expect(await codeOf(response)).toBe('courses_moving');
    expect(t.store.changePlacements).not.toHaveBeenCalled();
  });

  it('changes them before the move', async () => {
    const t = setup();
    const response = await t.app.request(put, send('PUT', { version: 1, placements: [] }));
    expect(response.status).toBe(200);
  });

  it.each([
    ['none', bea.placements],
    ['moving', bea.placements],
    ['moved', []],
  ] as const)('shows the placements of a person when %s', async (move, placements) => {
    const t = setup();
    t.offerings.move.mockResolvedValue(move);
    const response = await t.app.request(`/api/admin/people/${TARGET}`);
    expect(personDetailSchema.parse(await response.json()).placements).toEqual(placements);
  });
});
