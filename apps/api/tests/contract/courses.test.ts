// Contract tests for the course list and outline
// (specs/005-course-management/contracts/api.md), with every refusal.
import { courseListSchema, courseSchema, type Role } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createCoursesApp } from '../../src/routes/courses/app.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const OTHER_YEAR = '019a0000-0000-4000-8000-00000000000e';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const placed = [{ classId: CLASS, yearId: YEAR }];
const PATH = `/api/courses/${CLASS}/${YEAR}`;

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
      sections: [{ id: SECTION, title: 'Weeks 1 and 2', items: [] }],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(async ({ sections }) => ({
      version: 3,
      sections: sections.map((one) => ({ ...one, items: [] })),
    })),
    // Texts have their own tests.
    text: vi.fn<CourseStore['text']>(),
    addText: vi.fn<CourseStore['addText']>(),
    saveText: vi.fn<CourseStore['saveText']>(),
    startUpload: vi.fn<CourseStore['startUpload']>(),
    addDocument: vi.fn<CourseStore['addDocument']>(),
    documentLink: vi.fn<CourseStore['documentLink']>(),
  };
  const app = createCoursesApp({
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
const change = { version: 2, sections: [{ id: SECTION, title: ' Weeks 3 and 4 ', items: [] }] };
const list = async (response: Response) => courseListSchema.parse(await response.json()).courses;

describe('GET /api/courses', () => {
  it.each<[Role, boolean]>([
    ['teacher', true],
    ['student', false],
  ])('lists the courses a %s is placed in', async (role, mayEdit) => {
    const response = await setup(person([role])).app.request('/api/courses');
    expect(await list(response)).toEqual([
      { classId: CLASS, yearId: YEAR, className: '2026-27', yearName: 'First year', mayEdit },
    ]);
  });

  it.each<[Role, boolean]>([
    ['administrator', true],
    ['support', false],
  ])('lists every class and year for %s, retired ones too', async (role, mayEdit) => {
    const response = await setup(person([role], { placements: [] })).app.request('/api/courses');
    const courses = await list(response);
    expect(courses.map((one) => [one.yearName, one.mayEdit])).toEqual([
      ['First year', mayEdit],
      ['Second year', mayEdit],
    ]);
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
    const response = await setup(person([role])).app.request(PATH);
    expect(courseSchema.parse(await response.json())).toMatchObject({
      className: '2026-27',
      yearName: 'First year',
      mayEdit,
      version: 2,
      sections: [{ title: 'Weeks 1 and 2' }],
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

describe('PUT a course', () => {
  it.each<Role>(['teacher', 'administrator'])('saves a change by a %s', async (role) => {
    const t = setup(person([role]));
    const key = crypto.randomUUID();
    const response = await t.app.request(PATH, put(change, key));
    expect(response.status).toBe(200);
    expect(courseSchema.parse(await response.json()).sections[0]?.title).toBe('Weeks 3 and 4');
    expect(t.store.saveOutline).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      version: 2,
      sections: [{ id: SECTION, title: 'Weeks 3 and 4', items: [] }],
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
    title: `Section ${n}`,
    items: [],
  });
  it.each([
    ['26 sections', { version: 2, sections: Array.from({ length: 26 }, (_, n) => section(n)) }],
    ['the same section twice', { version: 2, sections: [section(1), section(1)] }],
    ['an empty title', { version: 2, sections: [{ ...section(1), title: '  ' }] }],
    ['a long title', { version: 2, sections: [{ ...section(1), title: 'x'.repeat(101) }] }],
    [
      'a changed item kind',
      { version: 2, sections: [{ ...section(1), items: [{ ...section(2), kind: 'text' }] }] },
    ],
    ['no version', { sections: [] }],
  ])('refuses %s', async (_, body) => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(PATH, put(body))).status).toBe(400);
    expect(t.store.saveOutline).not.toHaveBeenCalled();
  });

  it('needs a request key', async () => {
    const response = await setup(person(['teacher'])).app.request(PATH, put(change, null));
    expect(response.status).toBe(400);
  });

  it('keeps titles out of the logs', async () => {
    const t = setup(person(['teacher']));
    await t.app.request(PATH, put(change));
    expect(t.lines.join('')).not.toContain('Weeks');
  });

  it('counts a server failure, and says nothing of it', async () => {
    const t = setup(person(['teacher']));
    t.store.saveOutline.mockRejectedValue(new Error('table gone'));
    const response = await t.app.request(PATH, put(change));
    expect(response.status).toBe(500);
    expect(t.metrics.join('')).toContain('PeopleOperationFailure');
  });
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
