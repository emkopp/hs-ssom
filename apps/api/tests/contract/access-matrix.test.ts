// SC-003 (spec 004): every role and status against every protected route, made straight to
// the service with no screen, and each result compared with the table in
// docs/specs/004-roles-and-admin/contracts/access.md. The table is written out here on purpose, so
// that the code under test is not the source of the answers.
import { ROLES, STATUSES, type Role } from '@hs-ssom/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeleteStore } from '../../src/data/class-delete.ts';
import type { NotesStore } from '../../src/data/notes.ts';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { createClassDeleteApp } from '../../src/routes/class-delete/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { jpeg } from '../support/jpeg.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';
import { fakeAccounts, fakePeople } from '../support/signin.ts';
import { createNotesApp } from '../../src/routes/notes/app.ts';

// Notes are hidden from everyone (spec 011), except where a test shows them.
const switches = vi.hoisted(() => ({ notesShown: false }));
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({
  get NOTES_SHOWN() {
    return switches.notesShown;
  },
}));

type Ability = 'notes.own' | 'admin.view' | 'admin.change' | 'support.impersonate';

/**
 * The table in contracts/access.md (placement.own is not used by a route here), as it is when
 * notes are shown.
 */
const TABLE: Record<Role, Ability[]> = {
  guest: ['notes.own'],
  student: ['notes.own'],
  teacher: ['notes.own'],
  administrator: ['notes.own', 'admin.view', 'admin.change'],
  support: ['notes.own', 'admin.view', 'support.impersonate'],
};
const may = (roles: Role[], ability: Ability) =>
  (ability !== 'notes.own' || switches.notesShown) && roles.some((r) => TABLE[r].includes(ability));

const CALLER = '019a0000-0000-4000-8000-000000000001';
const TARGET = '019a0000-0000-4000-8000-000000000002';
const ENTRY = '019a0000-0000-4000-8000-0000000000e1';
const NOTE = '019a0000-0000-7000-8000-000000000001';
const until = '2026-12-09T13:00:00.000Z';

interface Route {
  name: string;
  app: 'admin' | 'classDelete' | 'notes' | 'me';
  method: 'GET' | 'PUT' | 'POST' | 'DELETE';
  path: string;
  body?: unknown;
  /** The ability the route needs, or none for the caller's own account. */
  needs: Ability | null;
  success: number;
  /** A change to the caller's own things that only an approved person may make. */
  approvedOnly?: boolean;
  /** One that anyone with a record may make, whatever their status. */
  needsRecord?: boolean;
}

const ROUTES: Route[] = [
  {
    name: 'admin queue',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/queue',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'people list',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/people',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'people by address',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/people?email=a@example.com',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'one person',
    app: 'admin',
    method: 'GET',
    path: `/api/admin/people/${TARGET}`,
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'decide',
    app: 'admin',
    method: 'POST',
    path: `/api/admin/people/${TARGET}/decision`,
    body: { version: 1, decision: 'approve', role: 'guest' },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'change roles',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/people/${TARGET}/roles`,
    body: { version: 1, roles: ['guest'] },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'change status',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/people/${TARGET}/status`,
    body: { version: 1, status: 'suspended' },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'change placements',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/people/${TARGET}/placements`,
    body: { version: 1, placements: [] },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'record a completion',
    app: 'admin',
    method: 'POST',
    path: `/api/admin/people/${TARGET}/completions`,
    body: { version: 1, classId: ENTRY, yearId: ENTRY, date: '2026-12-01' },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'remove a completion',
    app: 'admin',
    method: 'DELETE',
    path: `/api/admin/people/${TARGET}/completions/${ENTRY}`,
    body: { version: 1 },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: "remove someone's picture",
    app: 'admin',
    method: 'DELETE',
    path: `/api/admin/people/${TARGET}/picture`,
    needs: 'admin.change',
    success: 204,
  },
  {
    name: "remove someone's link",
    app: 'admin',
    method: 'DELETE',
    path: `/api/admin/people/${TARGET}/links/x`,
    needs: 'admin.change',
    success: 204,
  },
  {
    name: 'list classes',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/classes',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'save a class',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/classes/${ENTRY}`,
    body: { name: '2026-27', retired: false },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'list years',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/years',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'save a year',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/years/${ENTRY}`,
    body: { name: 'First year', order: 1, retired: false },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'what deleting a class loses',
    app: 'classDelete',
    method: 'GET',
    path: `/api/admin/classes/${ENTRY}/material`,
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'delete a class',
    app: 'classDelete',
    method: 'DELETE',
    path: `/api/admin/classes/${ENTRY}?state=${'a'.repeat(32)}`,
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'what deleting a year loses',
    app: 'classDelete',
    method: 'GET',
    path: `/api/admin/years/${ENTRY}/material`,
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'delete a year',
    app: 'classDelete',
    method: 'DELETE',
    path: `/api/admin/years/${ENTRY}?state=${'a'.repeat(32)}`,
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'list terms',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/terms',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'save a term',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/terms/${ENTRY}`,
    body: { name: 'Fall', order: 1, retired: false },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'delete a term',
    app: 'admin',
    method: 'DELETE',
    path: `/api/admin/terms/${ENTRY}`,
    needs: 'admin.change',
    success: 204,
  },
  {
    name: 'list groups',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/groups',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'save a group',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/groups/${ENTRY}`,
    body: { name: 'Fall', order: 1, retired: false },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'delete a group',
    app: 'admin',
    method: 'DELETE',
    path: `/api/admin/groups/${ENTRY}`,
    needs: 'admin.change',
    success: 204,
  },
  {
    name: 'list built classes',
    app: 'admin',
    method: 'GET',
    path: '/api/admin/offerings',
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'save a built class',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/offerings/${ENTRY}`,
    body: { programId: ENTRY, yearId: ENTRY, termId: ENTRY, closed: false, version: 0 },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'what deleting a built class loses',
    app: 'classDelete',
    method: 'GET',
    path: `/api/admin/offerings/${ENTRY}/material`,
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'delete a built class',
    app: 'classDelete',
    method: 'DELETE',
    path: `/api/admin/offerings/${ENTRY}?state=${'a'.repeat(32)}`,
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'the people of a class',
    app: 'admin',
    method: 'GET',
    path: `/api/admin/offerings/${ENTRY}/people`,
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'add a person to a class',
    app: 'admin',
    method: 'PUT',
    path: `/api/admin/offerings/${ENTRY}/people/${TARGET}`,
    body: { version: 1, as: 'student' },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'remove a person from a class',
    app: 'admin',
    method: 'DELETE',
    path: `/api/admin/offerings/${ENTRY}/people/${TARGET}`,
    body: { version: 1 },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'preview a copy',
    app: 'admin',
    method: 'GET',
    path: `/api/admin/offerings/${ENTRY}/copy?from=${ENTRY}`,
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'copy the people of a class',
    app: 'admin',
    method: 'POST',
    path: `/api/admin/offerings/${ENTRY}/copy`,
    body: { from: ENTRY, userIds: [TARGET] },
    needs: 'admin.change',
    success: 200,
  },
  {
    name: 'the classes of a person',
    app: 'admin',
    method: 'GET',
    path: `/api/admin/people/${TARGET}/classes`,
    needs: 'admin.view',
    success: 200,
  },
  {
    name: 'list notes',
    app: 'notes',
    method: 'GET',
    path: '/api/notes',
    needs: 'notes.own',
    success: 200,
  },
  {
    name: 'add a note',
    app: 'notes',
    method: 'POST',
    path: '/api/notes',
    body: { text: 'buy milk' },
    needs: 'notes.own',
    success: 201,
  },
  {
    name: 'delete a note',
    app: 'notes',
    method: 'DELETE',
    path: `/api/notes/${NOTE}`,
    needs: 'notes.own',
    success: 204,
  },
  {
    name: 'start a session',
    app: 'admin',
    method: 'PUT',
    path: '/api/support/session',
    body: { userId: TARGET },
    needs: 'support.impersonate',
    success: 200,
  },
  {
    name: 'end a session',
    app: 'admin',
    method: 'DELETE',
    path: '/api/support/session',
    needs: 'support.impersonate',
    success: 204,
  },
  {
    name: 'read own account',
    app: 'me',
    method: 'GET',
    path: '/api/me',
    needs: null,
    success: 200,
  },
  {
    name: 'read own completions',
    app: 'me',
    method: 'GET',
    path: '/api/me/completions',
    needs: null,
    success: 200,
  },
  {
    name: 'set own name',
    app: 'me',
    method: 'PUT',
    path: '/api/me/name',
    body: { name: 'Sam' },
    needs: null,
    success: 200,
  },
  {
    name: 'read own links',
    app: 'me',
    method: 'GET',
    path: '/api/me/links',
    needs: null,
    success: 200,
  },
  {
    name: 'save own links',
    app: 'me',
    method: 'PUT',
    path: '/api/me/links',
    body: { links: {}, private: true, version: 0 },
    needs: null,
    success: 200,
    approvedOnly: true,
  },
  {
    name: 'set who sees own links',
    app: 'me',
    method: 'PUT',
    path: '/api/me/links/private',
    body: { private: false },
    needs: null,
    success: 200,
    needsRecord: true,
  },
  {
    name: 'remove own link',
    app: 'me',
    method: 'DELETE',
    path: '/api/me/links/x',
    needs: null,
    success: 204,
    needsRecord: true,
  },
  {
    name: 'save own picture',
    app: 'me',
    method: 'PUT',
    path: '/api/me/picture',
    body: { jpeg: Buffer.from(jpeg({ width: 16, height: 16 })).toString('base64') },
    needs: null,
    success: 200,
    approvedOnly: true,
  },
  {
    name: 'remove own picture',
    app: 'me',
    method: 'DELETE',
    path: '/api/me/picture',
    needs: null,
    success: 204,
    needsRecord: true,
  },
  // The sign-in routes are about the caller's own account, so no ability opens or closes
  // them. These callers signed in with a password and already have a record, which each
  // route refuses in its own way; contract/signin.test.ts covers the rest.
  {
    name: 'read own sign-in',
    app: 'me',
    method: 'GET',
    path: '/api/me/signin',
    needs: null,
    success: 404,
  },
  {
    name: 'send a sign-in code',
    app: 'me',
    method: 'POST',
    path: '/api/me/signin/code',
    needs: null,
    success: 409,
  },
  {
    name: 'confirm a sign-in code',
    app: 'me',
    method: 'POST',
    path: '/api/me/signin/code/confirm',
    body: { code: '123456' },
    needs: null,
    success: 409,
  },
  {
    name: 'start a link',
    app: 'me',
    method: 'POST',
    path: '/api/me/signin/link',
    needs: null,
    success: 409,
  },
  {
    name: 'confirm a link',
    app: 'me',
    method: 'POST',
    path: '/api/me/signin/link/confirm',
    body: { linkToken: 'A'.repeat(43) },
    needs: null,
    success: 410,
  },
];

const person = (roles: Role[], over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  name: 'Sam',
  status: 'approved',
  roles,
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

function setup(caller: Person | undefined, session?: SupportSession, member?: Person) {
  const target = person(['guest'], { userId: TARGET, email: 'target@example.com' });
  const result = (p: Person) => p;
  const people = {
    get: vi.fn<PeopleStore['get']>(async (id) =>
      id === CALLER ? caller : id === member?.userId ? member : id === TARGET ? target : undefined,
    ),
    session: vi.fn<PeopleStore['session']>(async () => session),
    startSession: vi.fn<PeopleStore['startSession']>(async ({ target: t }) => ({
      ...t,
      expiresAt: until,
    })),
    endSession: vi.fn<PeopleStore['endSession']>(),
    completions: vi.fn<PeopleStore['completions']>(async () => []),
    addCompletion: vi.fn<PeopleStore['addCompletion']>(async () => target),
    removeCompletion: vi.fn<PeopleStore['removeCompletion']>(async () => target),
    setName: vi.fn<PeopleStore['setName']>(async () => result(caller ?? target)),
    entry: vi.fn<PeopleStore['entry']>(),
    entries: vi.fn<PeopleStore['entries']>(async () => []),
    saveEntry: vi.fn<PeopleStore['saveEntry']>(),
    queue: vi.fn<PeopleStore['queue']>(async () => ({ people: [], nextCursor: null })),
    decide: vi.fn<PeopleStore['decide']>(async () => target),
    members: vi.fn<PeopleStore['members']>(async () => ({ people: [], nextCursor: null })),
    findByEmail: vi.fn<PeopleStore['findByEmail']>(),
    changes: vi.fn<PeopleStore['changes']>(async () => []),
    changeRoles: vi.fn<PeopleStore['changeRoles']>(async () => target),
    changeStatus: vi.fn<PeopleStore['changeStatus']>(async () => target),
    changePlacements: vi.fn<PeopleStore['changePlacements']>(async () => target),
  };
  const notes = {
    create: vi.fn<NotesStore['create']>(async (_id, { text }) => ({
      id: NOTE,
      text,
      createdAt: '2026-12-09T12:00:00.000Z',
    })),
    list: vi.fn<NotesStore['list']>(async () => ({ notes: [] })),
    delete: vi.fn<NotesStore['delete']>(),
  };
  const deletes = {
    material: vi.fn<DeleteStore['material']>(async () => ({
      people: 0,
      weeks: 0,
      texts: 0,
      files: 0,
      state: 'a'.repeat(32),
      deleting: false,
    })),
    remove: vi.fn<DeleteStore['remove']>(async () => true),
  };
  const shared = {
    authenticate: () => ({ userId: CALLER }),
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (id: string) =>
      createLogger({ functionName: 'test', correlationId: id, write: () => undefined }),
  };
  const profile = noProfile();
  const classes = noClasses();
  classes.offerings.save.mockImplementation(async ({ programId, yearId, termId }) => ({
    id: ENTRY,
    programId,
    yearId,
    termId,
    closed: false,
    version: 1,
  }));
  const changed = {
    userId: TARGET,
    email: 'target@example.com',
    status: 'approved' as const,
    roles: ['student' as const],
    placements: [],
    createdAt: '2026-12-08T12:00:00.000Z',
    version: 2,
  };
  classes.offerings.attach.mockResolvedValue(changed);
  classes.offerings.detach.mockResolvedValue(changed);
  return {
    classes,
    people,
    notes,
    deletes,
    profile,
    apps: {
      admin: createAdminApp({ ...shared, ...profile, ...classes, store: people }),
      classDelete: createClassDeleteApp({ ...shared, store: deletes, people }),
      notes: createNotesApp({ ...shared, store: notes, people }),
      me: createMeApp({
        ...noClasses(),
        ...shared,
        authenticate: () => ({ userId: CALLER, username: CALLER }),
        ...profile,
        store: people,
        signin: { accounts: fakeAccounts().accounts, store: { ...fakePeople().store, ...people } },
      }),
    },
  };
}
type Setup = ReturnType<typeof setup>;

const call = (t: Setup, route: Route) =>
  t.apps[route.app].request(route.path, {
    method: route.method,
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() },
    body: route.body === undefined ? undefined : JSON.stringify(route.body),
  });

/** A refusal must not have reached anything that changes or reads private data. */
function untouched(t: Setup, route: Route) {
  const { people, notes, deletes, profile } = t;
  // A refused change to one's own, or to another's, links or picture reaches neither.
  for (const fn of [
    profile.links.save,
    profile.links.setPrivate,
    profile.links.removeOwn,
    profile.links.removeByAdmin,
    profile.pictures.save,
    profile.pictures.removeOwn,
    profile.pictures.removeByAdmin,
  ]) {
    expect(fn).not.toHaveBeenCalled();
  }
  if (route.needs === null) return;
  for (const fn of [
    t.classes.offerings.list,
    t.classes.offerings.save,
    t.classes.offerings.deleteEntry,
    t.classes.offerings.people,
    t.classes.offerings.attach,
    t.classes.offerings.detach,
    t.classes.offerings.previewCopy,
    t.classes.offerings.copy,
    t.classes.offerings.attachments,
    people.decide,
    people.changeRoles,
    people.changeStatus,
    people.changePlacements,
    people.addCompletion,
    people.removeCompletion,
    people.completions,
    people.saveEntry,
    people.queue,
    people.members,
    people.findByEmail,
    people.changes,
    notes.create,
    notes.list,
    notes.delete,
    deletes.material,
    deletes.remove,
  ]) {
    expect(fn).not.toHaveBeenCalled();
  }
  if (route.needs !== 'support.impersonate') {
    expect(people.startSession).not.toHaveBeenCalled();
    expect(people.endSession).not.toHaveBeenCalled();
  }
}

describe('every role and status against every route', () => {
  for (const role of ROLES) {
    describe(`approved ${role}`, () => {
      it.each(ROUTES)('$method $name', async (route) => {
        const t = setup(person([role]));
        const response = await call(t, route);
        const allowed = route.needs === null || may([role], route.needs);
        expect(response.status).toBe(allowed ? route.success : 403);
        if (!allowed) untouched(t, route);
      });
    });
  }

  it('gives the most that any of several roles allows', async () => {
    for (const route of ROUTES.filter((r) => r.needs === 'admin.change')) {
      const t = setup(person(['student', 'teacher', 'administrator']));
      expect((await call(t, route)).status).toBe(route.success);
    }
    for (const route of ROUTES.filter((r) => r.needs === 'support.impersonate')) {
      const t = setup(person(['teacher', 'administrator']));
      expect((await call(t, route)).status).toBe(403);
    }
  });

  for (const status of STATUSES.filter((one) => one !== 'approved')) {
    describe(`a person who is ${status}, with every role`, () => {
      it.each(ROUTES)('$method $name', async (route) => {
        const t = setup(person([...ROLES], { status }));
        const response = await call(t, route);
        // Only the caller's own account answers, whatever the status.
        const allowed = route.needs === null && !route.approvedOnly;
        expect(response.status).toBe(allowed ? route.success : 403);
        if (!allowed) untouched(t, route);
      });
    });
  }

  describe('someone the service does not know', () => {
    it.each(ROUTES)('$method $name', async (route) => {
      const t = setup(undefined);
      const response = await call(t, route);
      if (route.name === 'set own name') {
        // Setting a name is how a first record is made; it is not an ability.
        expect(response.status).toBeLessThan(500);
        return;
      }
      if (route.name === 'confirm a link') {
        // Connecting needs a record to connect to.
        expect(response.status).toBe(403);
        return;
      }
      const allowed = route.needs === null && !route.approvedOnly && !route.needsRecord;
      expect(response.status).toBe(allowed ? route.success : 403);
      if (!allowed) untouched(t, route);
    });
  });

  describe('someone who is not signed in', () => {
    it.each(ROUTES)('$method $name', async (route) => {
      const t = setup(person(['administrator', 'support']));
      const shared = {
        metrics: createMetrics({ environment: 'test', write: () => undefined }),
        loggerFor: (id: string) =>
          createLogger({ functionName: 'test', correlationId: id, write: () => undefined }),
      };
      const closed = {
        admin: createAdminApp({ ...shared, ...t.profile, ...t.classes, store: t.people }),
        classDelete: createClassDeleteApp({ ...shared, store: t.deletes, people: t.people }),
        notes: createNotesApp({ ...shared, store: t.notes, people: t.people }),
        me: createMeApp({ ...shared, ...t.profile, ...noClasses(), store: t.people }),
      };
      const response = await closed[route.app].request(route.path, { method: route.method });
      expect(response.status).toBe(401);
      untouched(t, route);
    });
  });
});

describe('with notes shown again', () => {
  beforeEach(() => {
    switches.notesShown = true;
  });
  afterEach(() => {
    switches.notesShown = false;
  });
  const routes = ROUTES.filter((route) => route.needs === 'notes.own');

  describe.each(ROLES)('an approved %s', (role) => {
    it.each(routes)('may $name', async (route) => {
      const response = await call(setup(person([role])), route);
      expect(response.status).toBe(route.success);
    });
  });

  it('refuses everyone who is not approved, and a support view', async () => {
    const views = [{ role: 'guest' } as const, { userId: TARGET }];
    for (const route of routes) {
      for (const t of [
        ...STATUSES.filter((one) => one !== 'approved').map((status) =>
          setup(person([...ROLES], { status })),
        ),
        ...views.map((view) => setup(person(['support']), { ...view, expiresAt: until })),
      ]) {
        expect((await call(t, route)).status).toBe(403);
        untouched(t, route);
      }
    }
  });
});

describe('a support person viewing', () => {
  describe.each(ROLES)('as the role %s', (role) => {
    it.each(ROUTES)('$method $name', async (route) => {
      const t = setup(person(['support']), { role, expiresAt: until });
      const response = await call(t, route);
      const read = route.method === 'GET';
      let expected: number;
      if (route.needs === 'support.impersonate') {
        // Ending or starting is checked against the support person's own record.
        expected = route.success;
      } else if (route.needs === null) {
        expected = read ? route.success : 403;
      } else if (route.needs === 'notes.own') {
        // Note text is never shown, and nothing changes, during any session.
        expected = 403;
      } else {
        expected = read && may([role], route.needs) ? route.success : 403;
      }
      expect(response.status).toBe(expected);
      if (expected === 403) untouched(t, route);
    });
  });

  describe.each(ROLES)('as a member who is a %s', (role) => {
    const member = person([role], { userId: TARGET, email: 'member@example.com' });
    // Administrators and support cannot be impersonated, so they are shown nothing.
    const shown = role !== 'administrator' && role !== 'support';
    it.each(ROUTES)('$method $name', async (route) => {
      const t = setup(person(['support']), { userId: TARGET, expiresAt: until }, member);
      const response = await call(t, route);
      const read = route.method === 'GET';
      let expected: number;
      if (route.needs === 'support.impersonate') expected = route.success;
      else if (route.needs === null) expected = read ? route.success : 403;
      else if (route.needs === 'notes.own') expected = 403;
      else expected = read && shown && may([role], route.needs) ? route.success : 403;
      expect(response.status).toBe(expected);
      if (expected === 403) untouched(t, route);
    });
  });

  it('is never allowed to change anything, whatever the viewed person may do', async () => {
    const changes = ROUTES.filter(
      (r) => r.method !== 'GET' && r.needs !== null && r.needs !== 'support.impersonate',
    );
    for (const route of changes) {
      const t = setup(person(['support']), { role: 'administrator', expiresAt: until });
      expect((await call(t, route)).status).toBe(403);
      untouched(t, route);
    }
  });
});

describe('the table the owner approved', () => {
  it('gives administrators view and change, and support view and impersonate', () => {
    expect(may(['administrator'], 'admin.change')).toBe(true);
    expect(may(['support'], 'admin.change')).toBe(false);
    expect(may(['support'], 'admin.view')).toBe(true);
    expect(may(['administrator'], 'support.impersonate')).toBe(false);
    for (const role of ['guest', 'student', 'teacher'] as const) {
      expect(may([role], 'admin.view')).toBe(false);
    }
  });
});
