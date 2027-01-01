// Every kind of person against the 13 routes of a built class, made straight to the service
// (docs/specs/024-class-builder/research.md R5, contracts/api.md), open and closed, in support
// views and role views, and for classes that are being deleted or hidden.
import {
  builtCourseSchema,
  classAccess,
  classListingSchema,
  ROLES,
  STATUSES,
  type AttachAs,
  type ClassAccess,
  type Offering,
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
const ID = '019a0000-0000-4000-8000-00000000000c';
const PROGRAM = '019a0000-0000-4000-8000-0000000000a1';
const YEAR = '019a0000-0000-4000-8000-0000000000a2';
const TERM = '019a0000-0000-4000-8000-0000000000a3';
const SECTION = '019a0000-0000-4000-8000-0000000000a5';
const CLOSED_SECTION = '019a0000-0000-4000-8000-0000000000a6';
const TEXT_ITEM = '019a0000-0000-4000-8000-0000000000b1';
const FILE_ITEM = '019a0000-0000-4000-8000-0000000000b2';
const CLOSED_TEXT = '019a0000-0000-4000-8000-0000000000b3';
const CLOSED_FILE = '019a0000-0000-4000-8000-0000000000b4';
const UPLOAD = '019a0000-0000-4000-8000-0000000000c1';
const CLASS = `/api/classes/${ID}`;
const NOTES = 'The key is under the mat';

const words = { type: 'doc' as const, content: [{ type: 'paragraph' }] };

const SECTIONS: Section[] = [
  {
    id: SECTION,
    title: 'Week 1',
    topic: 'Welcome',
    date: '2027-09-02',
    open: true,
    items: [
      { id: TEXT_ITEM, kind: 'text', title: 'Notes' },
      { id: FILE_ITEM, kind: 'document', title: 'Plan', fileType: 'pdf', size: 5 },
    ],
  },
  {
    id: CLOSED_SECTION,
    title: 'Week 2',
    topic: 'Listening',
    date: '2027-09-09',
    open: false,
    items: [
      { id: CLOSED_TEXT, kind: 'text', title: 'Secret notes' },
      { id: CLOSED_FILE, kind: 'document', title: 'Secret plan', fileType: 'pdf', size: 5 },
    ],
  },
];

/** The 13 routes of a class. */
const ROUTES: {
  name: string;
  method: 'GET' | 'PUT' | 'POST';
  path: string;
  body?: unknown;
  edit?: boolean;
  success: number;
}[] = [
  { name: 'list', method: 'GET', path: '/api/classes', success: 200 },
  { name: 'read the class', method: 'GET', path: CLASS, success: 200 },
  {
    name: 'save the outline',
    method: 'PUT',
    path: CLASS,
    body: { version: 2, thisWeek: null, syllabusOpen: false, sections: [] },
    edit: true,
    success: 200,
  },
  { name: 'read the syllabus', method: 'GET', path: `${CLASS}/syllabus`, success: 404 },
  {
    name: 'save the syllabus',
    method: 'PUT',
    path: `${CLASS}/syllabus`,
    body: { version: 3, body: words },
    edit: true,
    success: 200,
  },
  {
    name: 'start a picture',
    method: 'POST',
    path: `${CLASS}/pictures`,
    body: { size: 10 },
    edit: true,
    success: 201,
  },
  { name: 'read a week', method: 'GET', path: `${CLASS}/sections/${SECTION}`, success: 200 },
  {
    name: 'add a text',
    method: 'POST',
    path: `${CLASS}/sections/${SECTION}/texts`,
    body: { title: 'Notes', body: words },
    edit: true,
    success: 201,
  },
  { name: 'read a text', method: 'GET', path: `${CLASS}/texts/${TEXT_ITEM}`, success: 200 },
  {
    name: 'save a text',
    method: 'PUT',
    path: `${CLASS}/texts/${TEXT_ITEM}`,
    body: { version: 3, body: words },
    edit: true,
    success: 200,
  },
  {
    name: 'start an upload',
    method: 'POST',
    path: `${CLASS}/sections/${SECTION}/uploads`,
    body: { fileName: 'a.pdf', size: 10 },
    edit: true,
    success: 201,
  },
  {
    name: 'add a document',
    method: 'POST',
    path: `${CLASS}/sections/${SECTION}/documents`,
    body: { uploadId: UPLOAD, title: 'Plan' },
    edit: true,
    success: 201,
  },
  {
    name: 'get a document link',
    method: 'GET',
    path: `${CLASS}/documents/${FILE_ITEM}/link?as=download`,
    success: 200,
  },
];

const offering = (over: Partial<Offering> = {}): Offering => ({
  id: ID,
  programId: PROGRAM,
  yearId: YEAR,
  termId: TERM,
  title: 'Liturgy',
  description: 'What we read',
  notes: NOTES,
  closed: false,
  version: 1,
  ...over,
});

const person = (roles: Role[], over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles,
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

interface World {
  /** What is listed and found. None means hidden or not there. */
  found?: Offering | undefined;
  /** How each account is attached to the class. */
  attached?: Partial<Record<string, AttachAs>>;
  session?: SupportSession;
  member?: Person;
}

function setup(caller: Person | undefined, world: World = {}) {
  const found = 'found' in world ? world.found : offering();
  const { attached = {}, session, member } = world;
  const people = {
    get: vi.fn<PeopleStore['get']>(async (userId) => (userId === MEMBER ? member : caller)),
    session: vi.fn<PeopleStore['session']>(async () => session),
    entries: vi.fn<PeopleStore['entries']>(async (kind) => {
      const ids = { class: PROGRAM, year: YEAR, term: TERM, group: '' };
      const names = { class: 'AA', year: 'Year 1', term: 'Fall 2027', group: '' };
      return kind === 'group' ? [] : [{ id: ids[kind], name: names[kind], retired: false }];
    }),
  };
  const classes = noClasses();
  classes.offerings.find.mockResolvedValue(found);
  classes.offerings.list.mockResolvedValue({ move: 'none', offerings: found ? [found] : [] });
  classes.offerings.attachment.mockImplementation(async (userId) => attached[userId]);
  classes.offerings.attachments.mockImplementation(async (userId) => {
    const as = attached[userId];
    return as ? [{ offeringId: ID, as }] : [];
  });
  const store = {
    outline: vi.fn<CourseStore['outline']>(async () => ({
      version: 2,
      thisWeek: SECTION,
      syllabusOpen: false,
      every: 'week',
      sections: SECTIONS,
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(async () => ({
      version: 3,
      thisWeek: null,
      syllabusOpen: false,
      every: 'week',
      sections: [],
    })),
    syllabus: vi.fn<CourseStore['syllabus']>(async () => ({ version: 3, body: words })),
    saveSyllabus: vi.fn<CourseStore['saveSyllabus']>(async () => ({ version: 4 })),
    text: vi.fn<CourseStore['text']>(async () => ({ version: 3, body: words })),
    addText: vi.fn<CourseStore['addText']>(async () => ({ id: TEXT_ITEM, version: 3 })),
    saveText: vi.fn<CourseStore['saveText']>(async () => ({ version: 4 })),
    startUpload: vi.fn<CourseStore['startUpload']>(async () => ({
      uploadId: UPLOAD,
      url: 'https://files.example/form',
      fields: { key: `pending/${UPLOAD}` },
    })),
    addDocument: vi.fn<CourseStore['addDocument']>(async () => ({ id: FILE_ITEM, version: 3 })),
    documentLink: vi.fn<CourseStore['documentLink']>(async () => 'https://files.example/get'),
    startPicture: vi.fn<CourseStore['startPicture']>(async () => ({
      id: UPLOAD,
      url: 'https://files.example/form',
      fields: { key: `pending/${UPLOAD}` },
      viewUrl: 'https://files.example/get',
    })),
    pictureLinks: vi.fn<CourseStore['pictureLinks']>(async () => ({})),
  };
  const app = createCoursesApp({
    authenticate: () => ({ userId: CALLER }),
    store,
    people,
    ...classes,
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: () => undefined }),
  });
  return { app, store, classes: classes.offerings };
}

const call = (t: ReturnType<typeof setup>, route: (typeof ROUTES)[number], teaching = false) =>
  t.app.request(
    `${route.path}${teaching ? `${route.path.includes('?') ? '&' : '?'}teaching=true` : ''}`,
    {
      method: route.method,
      headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
      body: route.body === undefined ? undefined : JSON.stringify(route.body),
    },
  );

const WRITES = [
  'saveOutline',
  'saveSyllabus',
  'addText',
  'saveText',
  'startUpload',
  'addDocument',
  'startPicture',
] as const;

function noChange(t: ReturnType<typeof setup>) {
  for (const name of WRITES) expect(t.store[name]).not.toHaveBeenCalled();
}

/**
 * What the table allows: a reader reads; a teaching view also reads as a teacher; only "edit"
 * changes, and never in a view. The list answers everyone with "courses.view".
 */
function expected(may: ClassAccess, route: (typeof ROUTES)[number], teaching: boolean) {
  if (route.name === 'list') return 200;
  if (route.edit) return may === 'edit' ? route.success : 403;
  if (may === null || (teaching && may === 'read')) return 403;
  // Teaching sees the syllabus that a reader does not.
  return teaching && route.name === 'read the syllabus' ? 200 : route.success;
}

const VIEWS_COURSES: Role[] = ['student', 'teacher', 'administrator', 'support'];

describe('every role against every route of a class', () => {
  for (const role of ROLES) {
    for (const as of [undefined, 'teacher', 'student'] as const) {
      for (const closed of [false, true]) {
        const label = `${role}, ${as ?? 'not'} attached, ${closed ? 'closed' : 'open'}`;
        const may = classAccess(person([role]), as, closed);

        describe(label, () => {
          it.each(ROUTES)('$method $name', async (route) => {
            for (const teaching of route.edit ? [false] : [false, true]) {
              const t = setup(person([role]), {
                found: offering({ closed }),
                attached: as ? { [CALLER]: as } : {},
              });
              const response = await call(t, route, teaching);
              const want = VIEWS_COURSES.includes(role) ? expected(may, route, teaching) : 403;
              expect(response.status).toBe(want);
              if (response.status >= 400 || !route.edit) noChange(t);
            }
          });
        });
      }
    }
  }
});

describe('every status other than approved', () => {
  for (const status of STATUSES.filter((one) => one !== 'approved')) {
    it.each(ROUTES)(`is refused while ${status}: $method $name`, async (route) => {
      const t = setup(person([...ROLES], { status }), { attached: { [CALLER]: 'teacher' } });
      expect((await call(t, route)).status).toBe(403);
      noChange(t);
    });
  }
});

describe('the reply for one class', () => {
  const read = async (t: ReturnType<typeof setup>, teaching = true) => {
    const response = await t.app.request(`${CLASS}${teaching ? '?teaching=true' : ''}`);
    expect(response.status).toBe(200);
    return builtCourseSchema.parse(await response.json());
  };
  const attached = (roles: Role[], as: AttachAs, world: World = {}) =>
    setup(person(roles), { attached: { [CALLER]: as }, ...world });

  it('has the names, the description, and for a teaching view the notes', async () => {
    const t = attached(['teacher'], 'teacher');
    expect(await read(t)).toMatchObject({
      className: 'AA',
      yearName: 'Year 1',
      termName: 'Fall 2027',
      title: 'Liturgy',
      description: 'What we read',
      notes: NOTES,
      closed: false,
      mayEdit: true,
      sections: SECTIONS,
    });
    expect(t.store.outline).toHaveBeenCalledWith({ offeringId: ID });
  });

  it('keeps the notes and unopened weeks from a reader, whoever they are', async () => {
    for (const [roles, as] of [
      [['student'], 'student'],
      [['teacher'], 'teacher'],
      [['administrator'], 'student'],
    ] as const) {
      const answer = await read(attached([...roles], as), false);
      expect(answer).not.toHaveProperty('notes');
      expect(answer.mayEdit).toBe(false);
      expect(JSON.stringify(answer)).not.toContain('Secret');
    }
  });

  it('gives a teacher of a closed class the teaching view, and no change', async () => {
    const t = attached(['teacher'], 'teacher', { found: offering({ closed: true }) });
    expect(await read(t)).toMatchObject({ mayEdit: false, notes: NOTES, closed: true });
  });

  it('lets an administrator change a closed class', async () => {
    const t = setup(person(['administrator']), { found: offering({ closed: true }) });
    expect(await read(t)).toMatchObject({ mayEdit: true, notes: NOTES });
  });

  it('leaves out an optional value that the class has not', async () => {
    const t = setup(person(['administrator']), {
      found: offering({ title: undefined, description: undefined, notes: undefined }),
    });
    const answer = await read(t);
    for (const name of ['title', 'description', 'notes', 'groupName']) {
      expect(answer).not.toHaveProperty(name);
    }
  });
});

describe('a class that is not to be seen', () => {
  it.each(ROUTES.filter((route) => route.name !== 'list'))(
    'is not found when hidden or gone, or being deleted: $method $name',
    async (route) => {
      for (const found of [undefined, offering({ deleting: true })]) {
        const t = setup(person(['administrator']), { found });
        expect((await call(t, route)).status).toBe(404);
        noChange(t);
      }
    },
  );

  it('is refused, not "not found", to someone who is not attached', async () => {
    const t = setup(person(['teacher']), { found: undefined });
    expect((await t.app.request(CLASS)).status).toBe(403);
  });

  it('is not listed while being deleted', async () => {
    const t = setup(person(['administrator']), { found: offering({ deleting: true }) });
    const response = await t.app.request('/api/classes');
    expect(classListingSchema.parse(await response.json()).classes).toEqual([]);
  });
});

describe('a support view', () => {
  const expiresAt = '2027-09-09T13:00:00.000Z';
  const member = (roles: Role[]) => person(roles, { userId: MEMBER, email: 'member@example.com' });

  describe.each<[string, Role[], AttachAs]>([
    ['a teacher of the class', ['teacher'], 'teacher'],
    ['a student of the class', ['student'], 'student'],
  ])('of %s', (_who, roles, as) => {
    const view = () =>
      setup(person(['support']), {
        session: { userId: MEMBER, expiresAt },
        member: member(roles),
        attached: { [MEMBER]: as },
      });

    it.each(ROUTES.filter((route) => route.edit))('changes nothing: $method $name', async (r) => {
      const t = view();
      expect((await call(t, r)).status).toBe(403);
      noChange(t);
    });

    it('uses the member’s classes, and gives no notes', async () => {
      const t = view();
      const teaching = await t.app.request(`${CLASS}?teaching=true`);
      expect(teaching.status).toBe(as === 'teacher' ? 200 : 403);
      expect(await teaching.text()).not.toContain(NOTES);
      const reading = await t.app.request(CLASS);
      expect(reading.status).toBe(200);
      expect(await reading.text()).not.toContain(NOTES);
      const list = classListingSchema.parse(await (await t.app.request('/api/classes')).json());
      expect(list.classes.map((one) => one.id)).toEqual([ID]);
    });
  });

  it('of a role uses nobody’s classes, not even the support person’s own', async () => {
    const t = setup(person(['support', 'teacher']), {
      session: { role: 'teacher', expiresAt },
      attached: { [CALLER]: 'teacher' },
    });
    expect((await t.app.request(CLASS)).status).toBe(403);
    expect((await t.app.request(`${CLASS}?teaching=true`)).status).toBe(403);
    const list = await t.app.request('/api/classes?teaching=true');
    expect(classListingSchema.parse(await list.json()).classes).toEqual([]);
    expect(t.classes.attachment).not.toHaveBeenCalled();
    expect(t.classes.attachments).not.toHaveBeenCalled();
  });

  it('as an administrator sees every class, with no notes and no change', async () => {
    const t = setup(person(['support']), { session: { role: 'administrator', expiresAt } });
    const response = await t.app.request(`${CLASS}?teaching=true`);
    const answer = builtCourseSchema.parse(await response.json());
    expect(answer).toMatchObject({ mayEdit: false });
    expect(answer).not.toHaveProperty('notes');
  });
});

describe('the list of classes', () => {
  const list = async (t: ReturnType<typeof setup>, teaching = false) => {
    const response = await t.app.request(`/api/classes${teaching ? '?teaching=true' : ''}`);
    expect(response.status).toBe(200);
    return classListingSchema.parse(await response.json()).classes;
  };

  it('gives a student their classes, with no notes and no summary', async () => {
    const t = setup(person(['student']), { attached: { [CALLER]: 'student' } });
    expect(await list(t)).toEqual([
      {
        id: ID,
        programName: 'AA',
        yearName: 'Year 1',
        termName: 'Fall 2027',
        title: 'Liturgy',
        closed: false,
        mayEdit: false,
      },
    ]);
    expect(await list(t, true)).toEqual([]);
    expect(t.store.outline).not.toHaveBeenCalled();
  });

  it('gives Teach only what the person may teach, with how far each has come', async () => {
    const t = setup(person(['teacher']), {
      found: offering({ closed: true }),
      attached: { [CALLER]: 'teacher' },
    });
    const [one] = await list(t, true);
    expect(one).toMatchObject({ mayEdit: false, closed: true, summary: { sections: 2, open: 1 } });
    expect(await list(setup(person(['teacher'])), true)).toEqual([]);
  });

  it('is ordered by term, program, year level, and title, without summaries over 40', async () => {
    const t = setup(person(['administrator']));
    const many = Array.from({ length: 41 }, (_one, index) =>
      offering({
        id: `019a0000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        title: `T${String(40 - index).padStart(2, '0')}`,
      }),
    );
    t.classes.list.mockResolvedValue({ move: 'none', offerings: many });
    const found = await list(t, true);
    expect(found.map((one) => one.title)).toEqual(many.map((one) => one.title).sort());
    expect(found[0]).not.toHaveProperty('summary');
    expect(t.store.outline).not.toHaveBeenCalled();
  });
});
