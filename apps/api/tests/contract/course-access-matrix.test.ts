// SC-003: every kind of person against every course route, made straight to the service with
// no screen, and each result compared with the access table
// (specs/005-course-management/contracts/access.md). Refusal is checked first, so a route that
// forgot its check would show here as a success for someone who may not.
import { ROLES, STATUSES, courseAccess, type Role } from '@hs-ssom/shared';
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
const ELSEWHERE = '019a0000-0000-4000-8000-00000000000e';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const TEXT_ITEM = '019a0000-0000-4000-8000-0000000000b1';
const FILE_ITEM = '019a0000-0000-4000-8000-0000000000b2';
const UPLOAD = '019a0000-0000-4000-8000-0000000000c1';
const COURSE = `/api/courses/${CLASS}/${YEAR}`;

const words = { type: 'doc' as const, content: [{ type: 'paragraph' }] };

/** Every course route, with a request that is valid for it. */
const ROUTES: {
  name: string;
  method: 'GET' | 'PUT' | 'POST';
  path: string;
  body?: unknown;
  needs: 'read' | 'edit';
  success: number;
}[] = [
  { name: 'read the course', method: 'GET', path: COURSE, needs: 'read', success: 200 },
  {
    name: 'save the outline',
    method: 'PUT',
    path: COURSE,
    body: { version: 2, sections: [{ id: SECTION, title: 'Weeks 1 and 2', items: [] }] },
    needs: 'edit',
    success: 200,
  },
  {
    name: 'add a text',
    method: 'POST',
    path: `${COURSE}/sections/${SECTION}/texts`,
    body: { title: 'Notes', body: words },
    needs: 'edit',
    success: 201,
  },
  {
    name: 'read a text',
    method: 'GET',
    path: `${COURSE}/texts/${TEXT_ITEM}`,
    needs: 'read',
    success: 200,
  },
  {
    name: 'save a text',
    method: 'PUT',
    path: `${COURSE}/texts/${TEXT_ITEM}`,
    body: { version: 3, body: words },
    needs: 'edit',
    success: 200,
  },
  {
    name: 'start an upload',
    method: 'POST',
    path: `${COURSE}/sections/${SECTION}/uploads`,
    body: { fileName: 'a.pdf', size: 10 },
    needs: 'edit',
    success: 201,
  },
  {
    name: 'add a document',
    method: 'POST',
    path: `${COURSE}/sections/${SECTION}/documents`,
    body: { uploadId: UPLOAD, title: 'Plan' },
    needs: 'edit',
    success: 201,
  },
  {
    name: 'get a document link',
    method: 'GET',
    path: `${COURSE}/documents/${FILE_ITEM}/link?as=download`,
    needs: 'read',
    success: 200,
  },
];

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
      version: 2,
      sections: [
        {
          id: SECTION,
          title: 'Weeks 1 and 2',
          items: [
            { id: TEXT_ITEM, kind: 'text' as const, title: 'Notes' },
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
    saveOutline: vi.fn<CourseStore['saveOutline']>(async ({ sections }) => ({
      version: 3,
      sections: sections.map((one) => ({ ...one, items: [] })),
    })),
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
  };
  const app = createCoursesApp({
    authenticate: () => ({ userId: CALLER }),
    store,
    people,
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: () => undefined }),
  });
  return { app, store };
}

async function call(t: ReturnType<typeof setup>, route: (typeof ROUTES)[number], place = COURSE) {
  return t.app.request(route.path.replace(COURSE, place), {
    method: route.method,
    headers: {
      'content-type': 'application/json',
      'idempotency-key': crypto.randomUUID(),
    },
    body: route.body === undefined ? undefined : JSON.stringify(route.body),
  });
}

/** What the table allows for this person, and so what each route must answer. */
function expected(may: 'edit' | 'read' | null, route: (typeof ROUTES)[number], viewing = false) {
  const allowed = may !== null && (route.needs === 'read' || (may === 'edit' && !viewing));
  return allowed ? route.success : 403;
}

/** No change reaches the store when the answer is a refusal. */
function untouched(t: ReturnType<typeof setup>) {
  const { store } = t;
  for (const change of [
    store.saveOutline,
    store.addText,
    store.saveText,
    store.startUpload,
    store.addDocument,
  ]) {
    expect(change).not.toHaveBeenCalled();
  }
  // Nothing private is read for someone who may not see it.
  expect(store.text).not.toHaveBeenCalled();
  expect(store.documentLink).not.toHaveBeenCalled();
}

describe('every role against every course route', () => {
  for (const role of ROLES) {
    for (const placed of [true, false]) {
      const label = `${role}, ${placed ? 'placed there' : 'not placed there'}`;
      const caller = () => person([role], { placements: placed ? person([]).placements : [] });
      const may = courseAccess(caller(), CLASS, YEAR);

      describe(label, () => {
        it.each(ROUTES)('$method $name', async (route) => {
          const t = setup(caller());
          const response = await call(t, route);
          expect(response.status).toBe(expected(may, route));
          if (response.status === 403) {
            untouched(t);
            expect(await response.json()).toMatchObject({ error: { code: 'forbidden' } });
          }
        });
      });
    }
  }

  it('matches the table the owner approved', () => {
    const roles = (list: Role[], placed: boolean) =>
      courseAccess(person(list, { placements: placed ? person([]).placements : [] }), CLASS, YEAR);
    expect(roles(['administrator'], false)).toBe('edit');
    expect(roles(['teacher'], true)).toBe('edit');
    expect(roles(['teacher'], false)).toBeNull();
    expect(roles(['student'], true)).toBe('read');
    expect(roles(['student'], false)).toBeNull();
    expect(roles(['support'], false)).toBe('read');
    expect(roles(['guest'], true)).toBeNull();
  });
});

describe('a person placed in another year', () => {
  it.each(ROUTES)('is refused: $method $name', async (route) => {
    const t = setup(
      person(['teacher', 'student'], { placements: [{ classId: CLASS, yearId: ELSEWHERE }] }),
    );
    expect((await call(t, route)).status).toBe(403);
    untouched(t);
  });
});

describe('every status other than approved', () => {
  for (const status of STATUSES.filter((one) => one !== 'approved')) {
    it.each(ROUTES)(`is refused while ${status}: $method $name`, async (route) => {
      const t = setup(person([...ROLES], { status }));
      expect((await call(t, route)).status).toBe(403);
      untouched(t);
    });
  }
});

describe('someone the service does not know', () => {
  it.each(ROUTES)('is refused: $method $name', async (route) => {
    const t = setup(undefined);
    expect((await call(t, route)).status).toBe(403);
    untouched(t);
  });

  it.each(ROUTES)('is refused without signing in: $method $name', async (route) => {
    const t = setup(person(['administrator']));
    const signedOut = createCoursesApp({
      store: t.store,
      people: { get: vi.fn(), session: vi.fn(), entries: vi.fn() },
      metrics: createMetrics({ environment: 'test', write: () => undefined }),
      loggerFor: (id) =>
        createLogger({ functionName: 'test', correlationId: id, write: () => undefined }),
    });
    const response = await signedOut.request(route.path, { method: route.method });
    expect(response.status).toBe(401);
    untouched(t);
  });
});

describe('a support person viewing', () => {
  const expires = '2026-12-09T13:00:00.000Z';

  describe.each(ROLES)('as the role %s', (role) => {
    // A role view has no placements, so only a role that sees every course gets one.
    const may = courseAccess(person([role], { placements: [] }), CLASS, YEAR);
    it.each(ROUTES)('$method $name', async (route) => {
      const t = setup(person(['support']), { role, expiresAt: expires });
      expect((await call(t, route)).status).toBe(expected(may, route, true));
      // Looking never changes anything.
      if (route.needs === 'edit') untouched(t);
    });
  });

  describe.each(ROLES)('as a member who is a %s, placed there', (role) => {
    const member = person([role], { userId: MEMBER, email: 'member@example.com' });
    const may = role === 'support' ? 'read' : courseAccess(member, CLASS, YEAR);
    it.each(ROUTES)('$method $name', async (route) => {
      const t = setup(person(['support']), { userId: MEMBER, expiresAt: expires }, member);
      const response = await call(t, route);
      // A member who may not be impersonated is shown nothing at all.
      const refused = response.status === 403;
      if (refused) {
        untouched(t);
      } else {
        expect(response.status).toBe(expected(may, route, true));
      }
      // Whatever the member may do, a change is never made during the view.
      if (route.needs === 'edit') expect(response.status).toBe(403);
    });
  });
});
