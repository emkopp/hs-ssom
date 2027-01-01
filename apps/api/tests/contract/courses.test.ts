// Contract tests for the course list, outline, and weeks
// (docs/specs/005-course-management/contracts/api.md, docs/specs/010-teach-and-weeks/contracts/api.md),
// with every refusal.
import {
  OUTLINE_BODY_MAX_BYTES,
  courseListSchema,
  courseSchema,
  weekSchema,
  type Role,
  type Section,
} from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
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
const NEXT = '019a0000-0000-4000-8000-0000000000a2';
const TEXT_ITEM = '019a0000-0000-4000-8000-0000000000b1';
const LOST_ITEM = '019a0000-0000-4000-8000-0000000000b2';
const placed = [{ classId: CLASS, yearId: YEAR }];
const PATH = `/api/courses/${CLASS}/${YEAR}`;

const week = (over: Partial<Section> = {}): Section => ({
  id: SECTION,
  title: 'Week 1',
  topic: 'Welcome',
  date: '2026-12-02',
  open: true,
  items: [],
  ...over,
});
const words = { type: 'doc' as const, content: [{ type: 'paragraph' }] };

const person = (roles: Role[], over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles,
  placements: placed,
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
        : [
            { id: YEAR, name: 'First year', order: 1, retired: false },
            { id: OTHER_YEAR, name: 'Second year', order: 2, retired: true },
          ],
    ),
  };
  const store = {
    outline: vi.fn<CourseStore['outline']>(async () => ({
      version: 2,
      thisWeek: null,
      syllabusOpen: false,
      every: '2-weeks',
      sections: [week(), week({ id: NEXT, title: 'Week 2', topic: 'Prayer', open: false })],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(
      async ({ sections, thisWeek, syllabusOpen, every }) => ({
        version: 3,
        thisWeek,
        syllabusOpen,
        every: every ?? '2-weeks',
        sections: sections.map((one) => ({ ...one, items: [] })),
      }),
    ),
    // Texts have their own tests.
    syllabus: vi.fn<CourseStore['syllabus']>(),
    saveSyllabus: vi.fn<CourseStore['saveSyllabus']>(),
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
  return { app, store, people, lines, metrics };
}

const put = (body: unknown, key: string | null = crypto.randomUUID()) => ({
  method: 'PUT',
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(body),
});
const base = { version: 2, thisWeek: null, syllabusOpen: false };
const change = { ...base, sections: [week({ title: ' Week 3 ' })] };
const list = async (response: Response) => courseListSchema.parse(await response.json()).courses;

describe('a class or year level that is being deleted', () => {
  it.each(['class', 'year'] as const)('is not there, by its %s', async (going) => {
    const t = setup(person(['administrator']));
    t.people.entries.mockImplementation(async (kind) => [
      {
        id: kind === 'class' ? CLASS : YEAR,
        name: 'Going',
        retired: true,
        ...(kind === 'year' ? { order: 1 } : {}),
        ...(kind === going ? { deleting: true as const } : {}),
      },
    ]);
    for (const query of ['', '?teaching=true']) {
      expect(await list(await t.app.request(`/api/courses${query}`))).toEqual([]);
      expect((await t.app.request(`${PATH}${query}`)).status).toBe(404);
    }
    expect((await t.app.request(PATH, put(change))).status).toBe(404);
    expect(t.store.outline).not.toHaveBeenCalled();
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });
});

describe('GET /api/courses', () => {
  it.each<Role>(['teacher', 'student'])('lists the courses a %s is placed in', async (role) => {
    const response = await setup(person([role])).app.request('/api/courses');
    expect(await list(response)).toEqual([
      {
        classId: CLASS,
        yearId: YEAR,
        className: '2026-27',
        yearName: 'First year',
        mayEdit: false,
      },
    ]);
  });

  it.each<Role>(['administrator', 'support'])(
    'lists every class and year for %s, retired ones too',
    async (role) => {
      const response = await setup(person([role], { placements: [] })).app.request('/api/courses');
      const courses = await list(response);
      expect(courses.map((one) => [one.yearName, one.mayEdit])).toEqual([
        ['First year', false],
        ['Second year', false],
      ]);
    },
  );

  it('says how far each course has come, while teaching', async () => {
    const t = setup(person(['teacher']));
    expect(await list(await t.app.request('/api/courses?teaching=true'))).toEqual([
      {
        classId: CLASS,
        yearId: YEAR,
        className: '2026-27',
        yearName: 'First year',
        mayEdit: true,
        summary: {
          sections: 2,
          open: 1,
          thisWeek: { id: SECTION, title: 'Week 1', topic: 'Welcome' },
          next: { id: NEXT, title: 'Week 2', topic: 'Prayer' },
        },
      },
    ]);
  });

  it('offers the first unopened week after this one, or none', async () => {
    const t = setup(person(['teacher']));
    const outline = (sections: Section[], thisWeek: string | null = null) =>
      t.store.outline.mockResolvedValueOnce({ ...base, every: 'week', thisWeek, sections });
    const next = async () =>
      (await list(await t.app.request('/api/courses?teaching=true')))[0]?.summary?.next?.id;
    // Closed again, and before this week: it is not the next one to prepare.
    outline([week({ open: false }), week({ id: NEXT })]);
    expect(await next()).toBeUndefined();
    outline([week({ open: false }), week({ id: NEXT, open: false })]);
    expect(await next()).toBe(SECTION);
    outline([]);
    expect(await next()).toBeUndefined();
  });

  it('lists only courses the person may change while teaching', async () => {
    for (const role of ['student', 'support'] as const) {
      const t = setup(person([role]));
      expect(await list(await t.app.request('/api/courses?teaching=true'))).toEqual([]);
      expect(t.store.outline).not.toHaveBeenCalled();
    }
  });

  it('reads no outlines without teaching, or when there are more than 20', async () => {
    const t = setup(person(['administrator']));
    await t.app.request('/api/courses');
    expect(t.store.outline).not.toHaveBeenCalled();
    const many = Array.from({ length: 21 }, (_, n) => ({
      id: `019a0000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      name: `Class ${n}`,
      retired: false,
    }));
    t.people.entries.mockImplementation(async (kind) =>
      kind === 'class' ? many : [{ id: YEAR, name: 'First year', order: 1, retired: false }],
    );
    const courses = await list(await t.app.request('/api/courses?teaching=true'));
    expect(courses).toHaveLength(21);
    expect(courses.every((one) => one.summary === undefined && one.mayEdit)).toBe(true);
    expect(t.store.outline).not.toHaveBeenCalled();
  });

  it.each<[string, Person | undefined]>([
    ['a guest', person(['guest'])],
    ['a waiting person', person([], { status: 'waiting' })],
    ['a suspended teacher', person(['teacher'], { status: 'suspended' })],
    ['someone with no record', undefined],
  ])('refuses %s', async (_, caller) => {
    const t = setup(caller);
    expect((await t.app.request('/api/courses')).status).toBe(403);
    expect((await t.app.request(PATH)).status).toBe(403);
    expect((await t.app.request(PATH, put(change))).status).toBe(403);
    expect(t.store.outline).not.toHaveBeenCalled();
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });
});

describe('GET a course', () => {
  it.each<[Role, boolean]>([
    ['teacher', true],
    ['student', false],
  ])('shows a placed %s the outline', async (role, mayEdit) => {
    const query = mayEdit ? '?teaching=true' : '';
    const response = await setup(person([role])).app.request(`${PATH}${query}`);
    expect(courseSchema.parse(await response.json())).toMatchObject({
      className: '2026-27',
      yearName: 'First year',
      mayEdit,
      version: 2,
      // Worked out, although none was chosen.
      thisWeek: SECTION,
      syllabusOpen: false,
      sections: [{ title: 'Week 1' }, { title: 'Week 2', open: false }],
    });
  });

  it.each<Role>(['teacher', 'student'])('refuses a %s placed elsewhere', async (role) => {
    const t = setup(person([role]));
    expect((await t.app.request(`/api/courses/${CLASS}/${OTHER_YEAR}`)).status).toBe(403);
    expect(t.store.outline).not.toHaveBeenCalled();
  });

  it('answers 404 for a class or year that does not exist', async () => {
    const t = setup(person(['administrator']));
    expect((await t.app.request(`/api/courses/${CLASS}/${SECTION}`)).status).toBe(404);
  });

  it('refuses an address that is not made of IDs', async () => {
    const t = setup(person(['administrator']));
    expect((await t.app.request('/api/courses/one/two')).status).toBe(400);
  });
});

describe('GET a week', () => {
  const items = [
    { id: TEXT_ITEM, kind: 'text' as const, title: 'Notes' },
    { id: LOST_ITEM, kind: 'text' as const, title: 'Just deleted' },
    {
      id: NEXT,
      kind: 'document' as const,
      title: 'Plan',
      fileType: 'pdf' as const,
      size: 5,
    },
  ];
  function withItems(open = true) {
    const t = setup(person(['student']));
    t.store.outline.mockResolvedValue({
      ...base,
      every: 'week',
      sections: [week({ items, open })],
    });
    t.store.text.mockImplementation(async (_, id) =>
      id === TEXT_ITEM ? { version: 3, body: words } : undefined,
    );
    return t;
  }

  it('gives the week with all its texts', async () => {
    const t = withItems();
    const response = await t.app.request(`${PATH}/sections/${SECTION}`);
    expect(response.status).toBe(200);
    expect(weekSchema.parse(await response.json())).toEqual({
      section: week({ items }),
      texts: { [TEXT_ITEM]: { version: 3, body: words } },
      pictures: {},
    });
    // Documents are not texts, so none is read for them.
    expect(t.store.text).toHaveBeenCalledTimes(2);
  });

  it('answers 404 for a week that is not open or not there, the same way', async () => {
    const t = withItems(false);
    const closed = await t.app.request(`${PATH}/sections/${SECTION}`);
    const missing = await t.app.request(`${PATH}/sections/${NEXT}`);
    expect([closed.status, missing.status]).toEqual([404, 404]);
    const said = async (response: Response) => ((await response.json()) as { error: object }).error;
    expect(await said(closed)).toEqual(await said(missing));
    expect(t.store.text).not.toHaveBeenCalled();
  });

  it('keeps names, topics, and words out of the logs, and counts a server failure', async () => {
    const t = withItems();
    await t.app.request(`${PATH}/sections/${SECTION}`);
    t.store.text.mockRejectedValue(new Error('table gone'));
    expect((await t.app.request(`${PATH}/sections/${SECTION}`)).status).toBe(500);
    const logged = t.lines.join('');
    expect(logged).toContain('/api/courses/:classId/:yearId/sections/:sectionId');
    for (const secret of ['Week 1', 'Welcome', 'Notes', 'Plan']) {
      expect(logged).not.toContain(secret);
    }
    expect(t.metrics.join('')).toContain('PeopleOperationFailure');
  });
});

describe('PUT a course', () => {
  it.each<Role>(['teacher', 'administrator'])('saves a change by a %s', async (role) => {
    const t = setup(person([role]));
    const key = crypto.randomUUID();
    const response = await t.app.request(PATH, put(change, key));
    expect(response.status).toBe(200);
    expect(courseSchema.parse(await response.json()).sections[0]?.title).toBe('Week 3');
    expect(t.store.saveOutline).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      ...base,
      sections: [week({ title: 'Week 3' })],
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it.each<Role>(['student', 'support'])('refuses a %s', async (role) => {
    const t = setup(person([role]));
    expect((await t.app.request(PATH, put(change))).status).toBe(403);
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });

  const section = (n: number) => ({
    id: `019a0000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    title: `Week ${n}`,
    topic: '',
    date: null,
    open: true,
    items: [],
  });
  it.each([
    ['41 weeks', { ...base, sections: Array.from({ length: 41 }, (_, n) => section(n)) }],
    ['the same section twice', { ...base, sections: [section(1), section(1)] }],
    ['an empty title', { ...base, sections: [{ ...section(1), title: '  ' }] }],
    ['a long title', { ...base, sections: [{ ...section(1), title: 'x'.repeat(101) }] }],
    [
      'a changed item kind',
      { ...base, sections: [{ ...section(1), items: [{ ...section(2), kind: 'text' }] }] },
    ],
    ['no version', { ...base, version: undefined, sections: [] }],
    ['a request from before weeks could be opened', { version: 2, sections: [] }],
    [
      'a choice of a week that is not open',
      { ...base, thisWeek: SECTION, sections: [week({ open: false })] },
    ],
  ])('refuses %s', async (_, body) => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(PATH, put(body))).status).toBe(400);
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });

  it('needs a request key', async () => {
    const response = await setup(person(['teacher'])).app.request(PATH, put(change, null));
    expect(response.status).toBe(400);
  });

  it('accepts a full course of ordinary names, and refuses a request over 256 KB', async () => {
    const t = setup(person(['teacher']));
    const named = (n: number, title: string) => ({ id: section(n).id, title });
    const full = (title: string) => ({
      ...base,
      sections: Array.from({ length: 40 }, (_, n) => ({
        ...section(n),
        topic: title,
        items: Array.from({ length: 20 }, (_, m) => named(1000 + n * 20 + m, title)),
      })),
    });
    expect((await t.app.request(PATH, put(full('x'.repeat(100))))).status).toBe(200);
    const large = full('\u{1F54A}'.repeat(100));
    expect(Buffer.byteLength(JSON.stringify(large))).toBeGreaterThan(OUTLINE_BODY_MAX_BYTES);
    expect((await t.app.request(PATH, put(large))).status).toBe(413);
    expect(t.store.saveOutline).toHaveBeenCalledOnce();
  });

  it('keeps titles out of the logs', async () => {
    const t = setup(person(['teacher']));
    await t.app.request(PATH, put(change));
    expect(t.lines.join('')).not.toMatch(/Week 3|Welcome/);
  });

  it('counts a server failure, and says nothing of it', async () => {
    const t = setup(person(['teacher']));
    t.store.saveOutline.mockRejectedValue(new Error('table gone'));
    const response = await t.app.request(PATH, put(change));
    expect(response.status).toBe(500);
    expect(t.metrics.join('')).toContain('PeopleOperationFailure');
  });
});

// How often a class meets (docs/specs/012-week-cadence/contracts/api.md).
describe("a class's frequency", () => {
  it('is in a teaching view, and not in what readers are given', async () => {
    const teaching = await setup(person(['teacher'])).app.request(`${PATH}?teaching=true`);
    expect(courseSchema.parse(await teaching.json()).every).toBe('2-weeks');
    const reading = await setup(person(['student'])).app.request(PATH);
    expect(await reading.json()).not.toHaveProperty('every');
  });

  it('is saved with a change that has it, and given back', async () => {
    const t = setup(person(['teacher']));
    const response = await t.app.request(PATH, put({ ...change, every: 'month' }));
    expect(response.status).toBe(200);
    expect(courseSchema.parse(await response.json()).every).toBe('month');
    expect(t.store.saveOutline).toHaveBeenCalledWith(expect.objectContaining({ every: 'month' }));
  });

  it('is left to the store to keep when a change does not have it', async () => {
    const t = setup(person(['teacher']));
    const response = await t.app.request(PATH, put(change));
    expect(courseSchema.parse(await response.json()).every).toBe('2-weeks');
    expect(t.store.saveOutline.mock.calls[0]?.[0]).not.toHaveProperty('every');
  });

  it.each(['fortnight', '2 weeks', '', null, 14])(
    'refuses %j, and names no value',
    async (every) => {
      const t = setup(person(['teacher']));
      const response = await t.app.request(PATH, put({ ...change, every }));
      expect(response.status).toBe(400);
      const body = await response.text();
      expect(JSON.parse(body)).toMatchObject({ error: { code: 'invalid_request' } });
      expect(body).not.toContain('fortnight');
      expect(t.store.saveOutline).not.toHaveBeenCalled();
      expect(t.lines.join('')).not.toContain('fortnight');
    },
  );
});

describe('during a support view', () => {
  const until = '2026-12-08T12:30:00.000Z';
  const support = person(['support'], { placements: [] });

  it('shows the member’s course, look only', async () => {
    const member = person(['teacher'], { userId: MEMBER });
    const t = setup(support, { userId: MEMBER, expiresAt: until }, member);
    expect(await (await t.app.request(PATH)).json()).toMatchObject({ mayEdit: false });
    expect((await t.app.request(PATH, put(change))).status).toBe(403);
    expect((await t.app.request(`/api/courses/${CLASS}/${OTHER_YEAR}`)).status).toBe(403);
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });

  it.each<Role>(['teacher', 'student'])('shows no course in a %s role view', async (role) => {
    const t = setup(support, { role, expiresAt: until });
    expect(await list(await t.app.request('/api/courses'))).toEqual([]);
    expect((await t.app.request(PATH)).status).toBe(403);
  });

  it('lets an administrator role view look but not change', async () => {
    const t = setup(support, { role: 'administrator', expiresAt: until });
    expect(await (await t.app.request(PATH)).json()).toMatchObject({ mayEdit: false });
    expect((await t.app.request(PATH, put(change))).status).toBe(403);
  });
});
