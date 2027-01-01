// Contract tests for written texts (docs/specs/005-course-management/contracts/api.md), with every
// refusal.
import { textSchema, type Role } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createCoursesApp } from '../../src/routes/courses/app.ts';
import { noClasses } from '../support/offerings.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const OTHER_YEAR = '019a0000-0000-4000-8000-00000000000e';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const TEXT_ITEM = '019a0000-0000-4000-8000-0000000000b1';
const FILE_ITEM = '019a0000-0000-4000-8000-0000000000b2';
const COURSE = `/api/courses/${CLASS}/${YEAR}`;
const ADD = `${COURSE}/sections/${SECTION}/texts`;
const ONE = `${COURSE}/texts/${TEXT_ITEM}`;

const body = (words: string) => ({
  type: 'doc' as const,
  content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }],
});

const person = (roles: Role[], over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles,
  placements: [{ classId: CLASS, yearId: YEAR }],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

function setup(caller: Person | undefined, session?: SupportSession, member?: Person) {
  const lines: string[] = [];
  const metrics: string[] = [];
  const people = {
    get: vi.fn<PeopleStore['get']>(async (userId) => (userId === MEMBER ? member : caller)),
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
      syllabusOpen: false,
      every: 'week',
      sections: [
        {
          id: SECTION,
          title: 'Weeks 1 and 2',
          topic: '',
          date: null,
          open: true,
          items: [
            { id: TEXT_ITEM, kind: 'text' as const, title: 'Reading notes' },
            {
              id: FILE_ITEM,
              kind: 'document' as const,
              title: 'Plan',
              fileType: 'pdf' as const,
              size: 5,
            },
          ],
        },
      ],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(),
    syllabus: vi.fn<CourseStore['syllabus']>(),
    saveSyllabus: vi.fn<CourseStore['saveSyllabus']>(),
    text: vi.fn<CourseStore['text']>(async () => ({ version: 3, body: body('Stored words') })),
    addText: vi.fn<CourseStore['addText']>(async () => ({ id: TEXT_ITEM, version: 1 })),
    saveText: vi.fn<CourseStore['saveText']>(async ({ version }) => ({ version: version + 1 })),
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

const send = (
  method: 'POST' | 'PUT',
  payload: unknown,
  key: string | null = crypto.randomUUID(),
) => ({
  method,
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(payload),
});
const add = { title: ' Reading notes ', body: body('Some words') };
const edit = { version: 3, body: body('New words') };

describe('POST a text', () => {
  it.each<Role>(['teacher', 'administrator'])('adds one for a %s', async (role) => {
    const t = setup(person([role]));
    const key = crypto.randomUUID();
    const response = await t.app.request(ADD, send('POST', add, key));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: TEXT_ITEM, version: 1 });
    expect(t.store.addText).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      sectionId: SECTION,
      title: 'Reading notes',
      body: add.body,
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it.each<Role>(['student', 'support'])('refuses a %s', async (role) => {
    const t = setup(person([role]));
    expect((await t.app.request(ADD, send('POST', add))).status).toBe(403);
    expect(t.store.addText).not.toHaveBeenCalled();
  });

  it('refuses a teacher placed elsewhere', async () => {
    const t = setup(person(['teacher'], { placements: [{ classId: CLASS, yearId: OTHER_YEAR }] }));
    expect((await t.app.request(ADD, send('POST', add))).status).toBe(403);
    expect(t.store.addText).not.toHaveBeenCalled();
  });

  const hostile = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'x',
            marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
          },
        ],
      },
    ],
  };
  it.each<[string, unknown]>([
    [
      'an image',
      { ...add, body: { type: 'doc', content: [{ type: 'image', attrs: { src: 'x' } }] } },
    ],
    ['a script link', { ...add, body: hostile }],
    ['HTML instead of a document', { ...add, body: '<p>hi</p>' }],
    ['no title', { body: add.body }],
    ['an empty title', { ...add, title: '  ' }],
    ['another field', { ...add, html: '<b>x</b>' }],
  ])('refuses %s', async (_what, payload) => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(ADD, send('POST', payload))).status).toBe(400);
    expect(t.store.addText).not.toHaveBeenCalled();
  });

  it('refuses a request that is too large', async () => {
    const t = setup(person(['teacher']));
    const large = { ...add, body: body('x'.repeat(130 * 1024)) };
    expect((await t.app.request(ADD, send('POST', large))).status).toBe(413);
    expect(t.store.addText).not.toHaveBeenCalled();
  });

  it('needs a request key, and a section that is an ID', async () => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(ADD, send('POST', add, null))).status).toBe(400);
    const path = `${COURSE}/sections/not-an-id/texts`;
    expect((await t.app.request(path, send('POST', add))).status).toBe(400);
    expect(t.store.addText).not.toHaveBeenCalled();
  });

  it('passes on that the section is not in the course', async () => {
    const t = setup(person(['teacher']));
    t.store.addText.mockRejectedValue(new AppError(404, 'not_found', 'There is no such section.'));
    expect((await t.app.request(ADD, send('POST', add))).status).toBe(404);
  });
});

describe('GET a text', () => {
  it.each<[Role, boolean]>([
    ['teacher', true],
    ['student', false],
  ])('shows it to a placed %s', async (role, mayEdit) => {
    const query = mayEdit ? '?teaching=true' : '';
    const response = await setup(person([role])).app.request(`${ONE}${query}`);
    expect(textSchema.parse(await response.json())).toEqual({
      title: 'Reading notes',
      body: body('Stored words'),
      version: 3,
      mayEdit,
      pictures: {},
    });
  });

  it('shows support the text, look only', async () => {
    const response = await setup(person(['support'], { placements: [] })).app.request(ONE);
    expect(await response.json()).toMatchObject({ mayEdit: false });
  });

  it.each<[string, Person | undefined]>([
    ['a guest', person(['guest'])],
    ['someone with no record', undefined],
    ['a student placed elsewhere', person(['student'], { placements: [] })],
  ])('refuses %s', async (_, caller) => {
    const t = setup(caller);
    expect((await t.app.request(ONE)).status).toBe(403);
    expect(t.store.text).not.toHaveBeenCalled();
  });

  it('answers 404 for an item that is not listed, is not a text, or has no text', async () => {
    const t = setup(person(['teacher']));
    const unlisted = `${COURSE}/texts/019a0000-0000-4000-8000-0000000000ff`;
    expect((await t.app.request(unlisted)).status).toBe(404);
    expect((await t.app.request(`${COURSE}/texts/${FILE_ITEM}`)).status).toBe(404);
    expect(t.store.text).not.toHaveBeenCalled();
    t.store.text.mockResolvedValue(undefined);
    expect((await t.app.request(ONE)).status).toBe(404);
  });
});

describe('PUT a text', () => {
  it('saves a change by a teacher', async () => {
    const t = setup(person(['teacher']));
    const key = crypto.randomUUID();
    const response = await t.app.request(ONE, send('PUT', edit, key));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: 4 });
    expect(t.store.saveText).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      itemId: TEXT_ITEM,
      version: 3,
      body: edit.body,
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it.each<Role>(['student', 'support'])('refuses a %s', async (role) => {
    const t = setup(person([role]));
    expect((await t.app.request(ONE, send('PUT', edit))).status).toBe(403);
    expect(t.store.saveText).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['no version', { body: edit.body }],
    ['version 0', { ...edit, version: 0 }],
    ['a title', { ...edit, title: 'Changed' }],
    ['an unknown node', { ...edit, body: { type: 'doc', content: [{ type: 'iframe' }] } }],
  ])('refuses %s', async (_what, payload) => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(ONE, send('PUT', payload))).status).toBe(400);
    expect(t.store.saveText).not.toHaveBeenCalled();
  });

  it('refuses an item that is not a listed text', async () => {
    const t = setup(person(['teacher']));
    const response = await t.app.request(`${COURSE}/texts/${FILE_ITEM}`, send('PUT', edit));
    expect(response.status).toBe(404);
    expect(t.store.saveText).not.toHaveBeenCalled();
  });

  it('passes on a change made meanwhile', async () => {
    const t = setup(person(['teacher']));
    t.store.saveText.mockRejectedValue(new AppError(409, 'conflict', 'Changed.'));
    const response = await t.app.request(ONE, send('PUT', edit));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'conflict' } });
  });

  it('keeps titles and words out of the logs, and counts a server failure', async () => {
    const t = setup(person(['teacher']));
    await t.app.request(ADD, send('POST', add));
    t.store.saveText.mockRejectedValue(new Error('table gone'));
    expect((await t.app.request(ONE, send('PUT', edit))).status).toBe(500);
    const logged = t.lines.join('');
    for (const secret of ['Reading notes', 'Some words', 'New words', 'Weeks']) {
      expect(logged).not.toContain(secret);
    }
    expect(t.metrics.join('')).toContain('PeopleOperationFailure');
  });
});

describe('during a support view', () => {
  const until = '2026-12-08T12:30:00.000Z';
  const support = person(['support'], { placements: [] });

  it('shows the member’s text, look only', async () => {
    const member = person(['teacher'], { userId: MEMBER });
    const t = setup(support, { userId: MEMBER, expiresAt: until }, member);
    expect(await (await t.app.request(ONE)).json()).toMatchObject({ mayEdit: false });
    expect((await t.app.request(ONE, send('PUT', edit))).status).toBe(403);
    expect((await t.app.request(ADD, send('POST', add))).status).toBe(403);
    expect(t.store.saveText).not.toHaveBeenCalled();
    expect(t.store.addText).not.toHaveBeenCalled();
  });

  it('lets an administrator role view look but not change', async () => {
    const t = setup(support, { role: 'administrator', expiresAt: until });
    expect(await (await t.app.request(ONE)).json()).toMatchObject({ mayEdit: false });
    expect((await t.app.request(ONE, send('PUT', edit))).status).toBe(403);
  });
});
