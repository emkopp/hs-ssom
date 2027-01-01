// The people of a class, and the classes of a person
// (docs/specs/024-class-builder/contracts/screens.md, part 2).
import type {
  Ability,
  ClassPeople,
  CopyPreview,
  ListEntry,
  Offering,
  PersonClasses,
  PersonDetail,
} from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const [CLASS, OTHER] = [id('c1'), id('c2')];
const [PROGRAM, YEAR, FALL, SPRING] = [id('a1'), id('a2'), id('a3'), id('b3')];
const [ADA, BEN, CLEO, DOT] = [id('d1'), id('d2'), id('d3'), id('d4')];

const lists: Record<string, ListEntry[]> = {
  classes: [{ id: PROGRAM, name: 'AA', retired: false }],
  years: [{ id: YEAR, name: 'Year 1', order: 1, retired: false }],
  terms: [
    { id: FALL, name: 'Fall 2027', order: 1, retired: false },
    { id: SPRING, name: 'Spring 2028', order: 2, retired: false },
  ],
  groups: [],
};

const offering = (over: Partial<Offering> & { id: string }): Offering => ({
  programId: PROGRAM,
  yearId: YEAR,
  termId: FALL,
  closed: false,
  version: 1,
  ...over,
});

const member = (
  userId: string,
  name: string,
  as: 'teacher' | 'student',
): ClassPeople['people'][number] => ({
  userId,
  name,
  email: `${name.toLowerCase()}@example.com`,
  as,
  status: 'approved',
  roles: [as],
  version: 3,
});

const summary = (userId: string, name: string, role: 'teacher' | 'student') => ({
  userId,
  name,
  email: `${name.toLowerCase()}@example.com`,
  status: 'approved' as const,
  roles: [role],
  version: 7,
});

let abilities: Ability[];
let classes: Offering[];
let people: ClassPeople['people'];
let held: PersonClasses['classes'];
let preview: CopyPreview;
let person: PersonDetail;
let sent: { method: string; path: string; body: unknown; key: string | null }[];
let listed: string[];
let refusal: { status: number; code: string } | undefined;
let nextPage: string | null;

beforeEach(() => {
  abilities = ['notes.own', 'admin.view', 'admin.change'];
  classes = [
    offering({ id: CLASS, title: 'Liturgy' }),
    offering({ id: OTHER, termId: SPRING, closed: true }),
  ];
  people = [member(ADA, 'Ada', 'teacher'), member(BEN, 'Ben', 'student')];
  held = [];
  preview = { add: [], already: [], leftOut: [] };
  person = {
    userId: ADA,
    name: 'Ada',
    email: 'ada@example.com',
    status: 'approved',
    roles: ['teacher', 'student'],
    version: 5,
    placements: [],
    createdAt: '2026-12-08T12:00:00.000Z',
    changes: [],
  };
  sent = [];
  listed = [];
  refusal = undefined;
  nextPage = null;
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      const path = url.pathname;
      if (path === '/config.json') return json(config);
      if (path === '/api/me') return json(me({ abilities }));
      if (init?.method) {
        const body = JSON.parse(String(init.body)) as object;
        const key = new Headers(init.headers).get('idempotency-key');
        sent.push({ method: init.method, path, body, key });
        if (refusal) {
          const error = { code: refusal.code, message: 'No.' };
          return json({ error, correlationId: 'ref-1' }, refusal.status);
        }
        if (path.endsWith('/copy')) {
          return json({ added: preview.add, leftOut: preview.leftOut });
        }
        return json({ userId: ADA, status: 'approved', roles: ['teacher'], version: 6 });
      }
      if (path === `/api/admin/offerings/${CLASS}/people`) return json({ people });
      if (path === `/api/admin/offerings/${CLASS}/copy`) return json(preview);
      if (path === '/api/admin/offerings') return json({ move: 'none', offerings: classes });
      if (path === `/api/admin/people/${ADA}/classes`) return json({ classes: held });
      if (path === `/api/admin/people/${ADA}`) return json(person);
      if (path === '/api/admin/people') {
        listed.push(url.search);
        if (url.searchParams.has('email')) {
          const found = url.searchParams.get('email') === 'ada@example.com';
          return json({
            people: found ? [summary(ADA, 'Ada', 'teacher')] : [summary(DOT, 'Dot', 'student')],
            nextCursor: null,
          });
        }
        const role = url.searchParams.get('role') as 'teacher' | 'student';
        if (url.searchParams.has('cursor')) {
          return json({ people: [summary(DOT, 'Dot', role)], nextCursor: null });
        }
        return json({
          people: [summary(ADA, 'Ada', role), summary(CLEO, 'Cleo', role)],
          nextCursor: nextPage,
        });
      }
      const kind = path.split('/').at(-1)!;
      return json({ items: lists[kind] ?? [] });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(address: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [address] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
  return router;
}

const region = async (name: string) => within(await screen.findByRole('region', { name }));
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const alert = async () => (await screen.findByRole('alert')).textContent;

describe('a class’s teachers and students', () => {
  const page = `/admin/classes/${CLASS}`;

  it('lists them apart, and removes one by the person’s version', async () => {
    open(page);
    const teachers = await region('Teachers');
    const ada = await teachers.findByRole('link', { name: 'Ada' });
    expect(ada.getAttribute('href')).toBe(`/admin/people/${ADA}`);
    expect((await region('Students')).getByRole('link', { name: 'Ben' })).toBeTruthy();
    await press('Remove Ben');
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'DELETE',
      path: `/api/admin/offerings/${CLASS}/people/${BEN}`,
      body: { version: 3 },
    });
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText('The person was removed.')).toBeTruthy();
  });

  it('adds a teacher from the approved teachers, leaving out who is there', async () => {
    nextPage = 'more';
    open(page);
    await press('Add a teacher');
    const teachers = await region('Teachers');
    await teachers.findByRole('button', { name: 'Add Cleo' });
    expect(teachers.queryByRole('button', { name: 'Add Ada' })).toBeNull();
    expect(listed[0]).toContain('status=approved');
    expect(listed[0]).toContain('role=teacher');
    fireEvent.click(teachers.getByRole('button', { name: 'Load more' }));
    fireEvent.click(await teachers.findByRole('button', { name: 'Add Dot' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'PUT',
      path: `/api/admin/offerings/${CLASS}/people/${DOT}`,
      body: { version: 7, as: 'teacher' },
    });
    expect(await screen.findByText('The person was added.')).toBeTruthy();
  });

  it('finds one by email, and says when they are there or cannot be added', async () => {
    open(page);
    await press('Add a teacher');
    const teachers = await region('Teachers');
    const box = teachers.getByRole('textbox', { name: 'Email address' });
    const find = (email: string) => {
      fireEvent.change(box, { target: { value: email } });
      fireEvent.click(teachers.getByRole('button', { name: 'Find' }));
    };
    find('ada@example.com');
    expect(await teachers.findByText('This person is already in the class.')).toBeTruthy();
    find('dot@example.com');
    expect(await teachers.findByText('Not an approved teacher.')).toBeTruthy();
    expect(teachers.queryByRole('button', { name: 'Add Dot' })).toBeNull();
  });

  it.each([
    [409, 'class_full', 'This class already has 200 people.'],
    [409, 'too_many_classes', 'This person is already in 40 classes.'],
    [409, 'conflict', 'This was changed by someone else. The page has been refreshed.'],
    [400, 'invalid_request', 'This person cannot be added to a class this way.'],
    [500, 'internal_error', 'The change was not saved. Try again. Reference: ref-1'],
  ])('says what went wrong for %i %s', async (status, code, words) => {
    refusal = { status, code };
    open(page);
    await press('Add a student');
    await press('Add Cleo');
    expect(await alert()).toBe(words);
  });

  it('offers nothing that adds to a class that is being deleted', async () => {
    classes = [offering({ id: CLASS, title: 'Liturgy', closed: true, deleting: true })];
    open(page);
    await (await region('Teachers')).findByRole('link', { name: 'Ada' });
    expect(screen.queryByRole('button', { name: 'Add a teacher' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Copy people from another class' })).toBeNull();
  });

  it('shows support the people, with no buttons', async () => {
    abilities = ['notes.own', 'admin.view'];
    open(page);
    await (await region('Teachers')).findByRole('link', { name: 'Ada' });
    for (const name of ['Remove Ada', 'Add a teacher', 'Add a student', 'Add these people']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('heading', { name: 'Copy people from another class' })).toBeNull();
  });
});

describe('copying people from another class', () => {
  const page = `/admin/classes/${CLASS}`;
  const plain = (userId: string, name: string, as: 'teacher' | 'student') => ({
    userId,
    name,
    email: `${name.toLowerCase()}@example.com`,
    as,
  });

  async function choose() {
    open(page);
    const copy = await region('Copy people from another class');
    await (await region('Teachers')).findByRole('link', { name: 'Ada' });
    fireEvent.change(copy.getByRole('combobox', { name: 'Class to copy from' }), {
      target: { value: OTHER },
    });
    return copy;
  }

  beforeEach(() => {
    preview = {
      add: [plain(CLEO, 'Cleo', 'student')],
      already: [plain(ADA, 'Ada', 'teacher')],
      leftOut: [
        { ...plain(DOT, 'Dot', 'teacher'), reason: 'role_lost' },
        { ...plain(BEN, 'Ben', 'student'), reason: 'not_approved' },
      ],
    };
  });

  it('shows who would be added before anything changes, and then adds only them', async () => {
    const copy = await choose();
    await copy.findByRole('heading', { name: 'To add' });
    expect(copy.getByText('Cleo')).toBeTruthy();
    expect(copy.getByRole('heading', { name: 'Already here' })).toBeTruthy();
    expect(copy.getByText('Teacher · No longer has that role')).toBeTruthy();
    expect(copy.getByText('Student · Not approved now')).toBeTruthy();
    expect(sent).toEqual([]);
    fireEvent.click(copy.getByRole('button', { name: 'Add these people' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'POST',
      path: `/api/admin/offerings/${CLASS}/copy`,
      body: { from: OTHER, userIds: [CLEO] },
    });
    expect(await copy.findByText('1 person was added.')).toBeTruthy();
  });

  it('says that some may have been added, and tries again with the same key', async () => {
    refusal = { status: 409, code: 'conflict' };
    const copy = await choose();
    fireEvent.click(await copy.findByRole('button', { name: 'Add these people' }));
    expect(await alert()).toBe(
      'Some people may have been added. Press again to add the rest. Reference: ref-1',
    );
    refusal = undefined;
    fireEvent.click(await copy.findByRole('button', { name: 'Add these people' }));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual(sent[0]);
  });

  it('has no button when there is nobody to add', async () => {
    preview = { add: [], already: [plain(ADA, 'Ada', 'teacher')], leftOut: [] };
    const copy = await choose();
    expect(await copy.findByText('There is nobody to add.')).toBeTruthy();
    expect(copy.queryByRole('button', { name: 'Add these people' })).toBeNull();
  });
});

describe('a person’s classes', () => {
  const page = `/admin/people/${ADA}`;

  beforeEach(() => {
    held = [
      {
        id: CLASS,
        as: 'teacher',
        programName: 'AA',
        yearName: 'Year 1',
        termName: 'Fall 2027',
        title: 'Liturgy',
        closed: false,
      },
    ];
  });

  it('lists them with the role, and removes one', async () => {
    open(page);
    const list = await region('Classes');
    const link = await list.findByRole('link', { name: 'Liturgy' });
    expect(link.getAttribute('href')).toBe(`/admin/classes/${CLASS}`);
    expect(list.getByText('AA · Year 1 · Fall 2027')).toBeTruthy();
    expect(list.getByText('Teacher', { selector: 'p' })).toBeTruthy();
    await press('Remove from Liturgy');
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'DELETE',
      path: `/api/admin/offerings/${CLASS}/people/${ADA}`,
      body: { version: 5 },
    });
    expect(await screen.findByText('The person was removed from the class.')).toBeTruthy();
  });

  it('adds one as a role the person holds, leaving out classes already held so', async () => {
    open(page);
    const list = await region('Classes');
    const box = await list.findByRole('combobox', { name: 'Class' });
    const as = list.getByRole('combobox', { name: 'As' });
    const offered = () => [...box.querySelectorAll('option')].map((one) => one.textContent);
    expect([...as.querySelectorAll('option')].map((one) => one.textContent)).toEqual([
      'Teacher',
      'Student',
    ]);
    // As a student, the class taught is offered too: it changes how the person is in it.
    fireEvent.change(as, { target: { value: 'student' } });
    expect(offered()).toEqual([
      'Choose…',
      'Liturgy (AA · Year 1 · Fall 2027)',
      'AA · Year 1 · Spring 2028',
    ]);
    fireEvent.change(as, { target: { value: 'teacher' } });
    expect(offered()).toEqual(['Choose…', 'AA · Year 1 · Spring 2028']);
    fireEvent.click(list.getByRole('button', { name: 'Add to class' }));
    expect(await alert()).toBe('Choose a class.');
    fireEvent.change(box, { target: { value: OTHER } });
    fireEvent.click(list.getByRole('button', { name: 'Add to class' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'PUT',
      path: `/api/admin/offerings/${OTHER}/people/${ADA}`,
      body: { version: 5, as: 'teacher' },
    });
  });

  it('has no form for a person with neither role, or one not approved', async () => {
    person = { ...person, roles: ['guest'] };
    open(page);
    await (await region('Classes')).findByRole('link', { name: 'Liturgy' });
    expect(screen.queryByRole('button', { name: 'Add to class' })).toBeNull();
  });

  it('shows support the classes, with no buttons', async () => {
    abilities = ['notes.own', 'admin.view'];
    open(page);
    await (await region('Classes')).findByRole('link', { name: 'Liturgy' });
    expect(screen.queryByRole('button', { name: /^Remove from/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add to class' })).toBeNull();
  });
});
