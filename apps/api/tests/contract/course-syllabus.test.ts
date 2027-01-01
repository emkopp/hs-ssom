// Contract tests for the syllabus (docs/specs/010-teach-and-weeks/contracts/api.md): who gets it
// while it is open and while it is not, and every refusal.
import { EMPTY_TEXT, ROLES, courseAccess, syllabusSchema, type Role } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createCoursesApp } from '../../src/routes/courses/app.ts';
import { noClasses } from '../support/offerings.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const SYLLABUS = `/api/courses/${CLASS}/${YEAR}/syllabus`;
const WORDS = 'Private words';

const body = (words: string) => ({
  type: 'doc' as const,
  content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }],
});

const person = (role: Role, placed = true): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles: [role],
  placements: placed ? [{ classId: CLASS, yearId: YEAR }] : [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
});

function setup(caller: Person, syllabusOpen: boolean, session?: SupportSession) {
  const lines: string[] = [];
  const metrics: string[] = [];
  const people = {
    get: vi.fn<PeopleStore['get']>(async () => caller),
    session: vi.fn<PeopleStore['session']>(async () => session),
    entries: vi.fn<PeopleStore['entries']>(async (kind) =>
      kind === 'class'
        ? [{ id: CLASS, name: '2026-27', retired: false }]
        : [{ id: YEAR, name: 'First year', order: 1, retired: false }],
    ),
  };
  const store = {
    outline: vi.fn<CourseStore['outline']>(async () => ({
      version: 4,
      thisWeek: null,
      syllabusOpen,
      every: 'week',
      sections: [],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(),
    syllabus: vi.fn<CourseStore['syllabus']>(async () => ({ version: 3, body: body(WORDS) })),
    saveSyllabus: vi.fn<CourseStore['saveSyllabus']>(async ({ version }) => ({
      version: version + 1,
    })),
    text: vi.fn<CourseStore['text']>(),
    addText: vi.fn<CourseStore['addText']>(),
    saveText: vi.fn<CourseStore['saveText']>(),
    startUpload: vi.fn<CourseStore['startUpload']>(),
    addDocument: vi.fn<CourseStore['addDocument']>(),
    documentLink: vi.fn<CourseStore['documentLink']>(),
    startPicture: vi.fn<CourseStore['startPicture']>(),
    pictureLinks: vi.fn<CourseStore['pictureLinks']>(async () => ({})),
  };
  const app = createCoursesApp({
    ...noClasses(),
    authenticate: () => ({ userId: CALLER }),
    store,
    people,
    metrics: createMetrics({ environment: 'test', write: (line) => metrics.push(line) }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  });
  return { app, store, lines, metrics };
}

const put = (payload: unknown, key: string | null = crypto.randomUUID()) => ({
  method: 'PUT',
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(payload),
});
const edit = { version: 3, body: body('New words') };

describe('GET the syllabus', () => {
  for (const role of ROLES) {
    for (const placed of [true, false]) {
      const may = courseAccess(person(role, placed), CLASS, YEAR);
      describe(`${role}, ${placed ? 'placed there' : 'not placed there'}`, () => {
        it.each([
          // Read as a student would, then while teaching.
          { open: true, query: '', status: may ? 200 : 403 },
          { open: false, query: '', status: may ? 404 : 403 },
          { open: true, query: '?teaching=true', status: may === 'edit' ? 200 : 403 },
          { open: false, query: '?teaching=true', status: may === 'edit' ? 200 : 403 },
        ])('open: $open, asked with "$query": $status', async ({ open, query, status }) => {
          const t = setup(person(role, placed), open);
          const response = await t.app.request(SYLLABUS + query);
          expect(response.status).toBe(status);
          const answer = await response.text();
          if (status === 200) {
            expect(syllabusSchema.parse(JSON.parse(answer))).toEqual({
              version: 3,
              body: body(WORDS),
              pictures: {},
            });
          } else {
            expect(answer).not.toContain(WORDS);
            expect(t.store.syllabus).not.toHaveBeenCalled();
          }
        });
      });
    }
  }

  it('is empty, at version 0, until it is written', async () => {
    const t = setup(person('teacher'), true);
    t.store.syllabus.mockResolvedValue(undefined);
    const response = await t.app.request(SYLLABUS);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: 0, body: EMPTY_TEXT, pictures: {} });
  });

  it('refuses a "teaching" that is not clear', async () => {
    const t = setup(person('teacher'), true);
    expect((await t.app.request(`${SYLLABUS}?teaching=yes`)).status).toBe(400);
    expect(t.store.syllabus).not.toHaveBeenCalled();
  });
});

describe('PUT the syllabus', () => {
  it.each<Role>(['teacher', 'administrator'])('saves it for a %s', async (role) => {
    const t = setup(person(role), false);
    const key = crypto.randomUUID();
    const response = await t.app.request(SYLLABUS, put(edit, key));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: 4 });
    expect(t.store.saveSyllabus).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      ...edit,
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it('writes the first one from version 0', async () => {
    const t = setup(person('teacher'), false);
    const response = await t.app.request(SYLLABUS, put({ ...edit, version: 0 }));
    expect(await response.json()).toEqual({ version: 1 });
  });

  it.each<Role>(['student', 'support', 'guest'])('refuses a %s', async (role) => {
    const t = setup(person(role), true);
    expect((await t.app.request(SYLLABUS, put(edit))).status).toBe(403);
    expect(t.store.saveSyllabus).not.toHaveBeenCalled();
  });

  it('refuses a support person viewing as a teacher', async () => {
    const session = { role: 'administrator' as const, expiresAt: '2099-12-09T13:00:00.000Z' };
    const t = setup(person('support'), true, session);
    expect((await t.app.request(SYLLABUS, put(edit))).status).toBe(403);
    expect(t.store.saveSyllabus).not.toHaveBeenCalled();
  });

  it.each([
    ['no version', { body: edit.body }],
    ['a version below 0', { ...edit, version: -1 }],
    ['no body', { version: 3 }],
    ['a body that is not allowed', { version: 3, body: { type: 'doc', content: [{ type: 'x' }] } }],
    ['anything else', { ...edit, open: true }],
  ])('refuses %s', async (_what, payload) => {
    const t = setup(person('teacher'), true);
    expect((await t.app.request(SYLLABUS, put(payload))).status).toBe(400);
    expect(t.store.saveSyllabus).not.toHaveBeenCalled();
  });

  it('refuses a request without a key', async () => {
    const t = setup(person('teacher'), true);
    expect((await t.app.request(SYLLABUS, put(edit, null))).status).toBe(400);
  });

  it('says when someone else saved first', async () => {
    const t = setup(person('teacher'), true);
    t.store.saveSyllabus.mockRejectedValue(new AppError(409, 'conflict', 'Changed.'));
    const response = await t.app.request(SYLLABUS, put(edit));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'conflict' } });
  });

  it('counts a failure, and puts no words in the answer or the log', async () => {
    const t = setup(person('teacher'), true);
    t.store.saveSyllabus.mockRejectedValue(new Error(`Failed at ${WORDS}`));
    const response = await t.app.request(SYLLABUS, put({ version: 3, body: body(WORDS) }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain(WORDS);
    expect(t.metrics.join('')).toContain('PeopleOperationFailure');
    expect(t.lines.join('')).not.toContain('"doc"');
  });
});
