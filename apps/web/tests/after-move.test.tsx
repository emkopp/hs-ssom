// What changes once the old courses have moved, and people are no longer placed by program and
// year level (docs/specs/024-class-builder/contracts/screens.md, "After the move").
import type { Ability, Me, MoveState, Offering, PersonDetail } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const [CLASS, PROGRAM, OLD_PROGRAM, YEAR, OLD_YEAR, FALL, ADA] = [
  id('c1'),
  id('a1'),
  id('b1'),
  id('a2'),
  id('b2'),
  id('a3'),
  id('d1'),
];

const offering: Offering = {
  id: CLASS,
  programId: PROGRAM,
  yearId: YEAR,
  termId: FALL,
  closed: false,
  version: 1,
};

const theClass = {
  id: CLASS,
  programName: 'AA',
  yearName: 'Year 1',
  termName: 'Fall 2027',
  title: 'Liturgy',
  closed: false,
};

let move: MoveState;
let account: Me;
let person: PersonDetail;
let requests: string[];

const abilitiesFor = (...more: Ability[]): Ability[] => ['notes.own', 'courses.view', ...more];
const placed = [{ classId: OLD_PROGRAM, yearId: OLD_YEAR, className: 'Old', yearName: 'Old year' }];

beforeEach(() => {
  move = 'none';
  account = me({ abilities: abilitiesFor('admin.view', 'admin.change') });
  person = {
    userId: ADA,
    name: 'Ada',
    email: 'ada@example.com',
    status: 'approved',
    roles: ['student'],
    version: 2,
    placements: [{ classId: OLD_PROGRAM, yearId: OLD_YEAR }],
    createdAt: '2026-12-08T12:00:00.000Z',
    changes: [],
  };
  requests = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input), 'https://site.example');
      const path = url.pathname;
      if (path === '/config.json') return json(config);
      if (path === '/api/me') return json(account);
      requests.push(path);
      if (path === '/api/me/completions') return json({ completions: [] });
      if (path === '/api/me/links') return json({ links: {}, private: true, version: 0 });
      if (path === '/api/me/signin') return json({}, 404);
      if (path === '/api/admin/offerings') return json({ move, offerings: [offering] });
      // The person on the page, and the signed-in one, whose ID is the sign-in's.
      if (path.endsWith('/classes') && path.includes('/people/')) {
        return json({ classes: [{ ...theClass, as: 'student' }] });
      }
      if (path === '/api/classes') return json({ classes: [{ ...theClass, mayEdit: false }] });
      if (path === `/api/admin/people/${ADA}`) return json(person);
      if (path === '/api/admin/people') return json({ people: [], nextCursor: null });
      const program = [
        { id: PROGRAM, name: 'AA', retired: false },
        { id: OLD_PROGRAM, name: 'Old', retired: false },
      ];
      const year = [
        { id: YEAR, name: 'Year 1', order: 1, retired: false },
        { id: OLD_YEAR, name: 'Old year', order: 2, retired: false },
      ];
      if (path === '/api/admin/classes') return json({ items: program });
      if (path === '/api/admin/years') return json({ items: year });
      return json({ items: [] });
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
}

const region = async (name: string) => within(await screen.findByRole('region', { name }));
const field = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });

describe('before the move', () => {
  it('has the placement form, and the completion form starts at the placement', async () => {
    person.placements = [{ classId: OLD_PROGRAM, yearId: OLD_YEAR }];
    open(`/admin/people/${ADA}`);
    await (await region('Program and year')).findByRole('button', { name: /Save/ });
    const done = await region('Completed');
    await done.findByRole('button', { name: 'Record completion' });
    expect(done.getByRole<HTMLSelectElement>('combobox', { name: 'Program' }).value).toBe(
      OLD_PROGRAM,
    );
  });

  it('has the program and year filters on People', async () => {
    open('/admin/people');
    expect(await screen.findByRole('combobox', { name: 'Program' })).toBeTruthy();
    expect(field('Year level')).toBeTruthy();
  });

  it('shows Program and year on Your account, and no list of classes', async () => {
    account = me({ abilities: abilitiesFor(), placements: placed });
    open('/account');
    expect(await screen.findByRole('heading', { name: 'Program and year' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Your classes' })).toBeNull();
    expect(requests).not.toContain('/api/classes');
  });
});

describe('after the move', () => {
  beforeEach(() => {
    move = 'moved';
    person.placements = [];
  });

  it('has no placement form, and the completion form starts at the one class', async () => {
    open(`/admin/people/${ADA}`);
    await (await region('Classes')).findByRole('link', { name: 'Liturgy' });
    const done = await region('Completed');
    await done.findByRole('button', { name: 'Record completion' });
    const chosen = (name: string) => done.getByRole<HTMLSelectElement>('combobox', { name }).value;
    expect(chosen('Program')).toBe(PROGRAM);
    expect(chosen('Year level')).toBe(YEAR);
    expect(screen.queryByRole('region', { name: 'Program and year' })).toBeNull();
  });

  it('has no program or year filters on People', async () => {
    open('/admin/people');
    expect(await screen.findByRole('combobox', { name: 'Status' })).toBeTruthy();
    await vi.waitFor(() => expect(requests).toContain('/api/admin/offerings'));
    await vi.waitFor(() => expect(screen.queryByRole('combobox', { name: 'Program' })).toBeNull());
    expect(screen.queryByRole('combobox', { name: 'Year level' })).toBeNull();
  });

  const yours = () => screen.findByRole('heading', { name: 'Your classes' });

  it('lists a member’s classes on Your account', async () => {
    account = me({ abilities: abilitiesFor(), roles: ['student'] });
    open('/account');
    await yours();
    const link = screen.getByRole('link', { name: 'Liturgy' });
    expect(link.getAttribute('href')).toBe(`/classes/${CLASS}`);
    expect(requests).toContain('/api/classes');
  });

  it('lists an administrator’s own classes, not every class', async () => {
    open('/account');
    await yours();
    expect(requests).toContain('/api/admin/people/user-1/classes');
    expect(requests).not.toContain('/api/classes');
  });

  it('lists the viewed member’s classes in a support view', async () => {
    account = me({
      abilities: abilitiesFor(),
      session: { userId: ADA, name: 'Ada', role: null, expiresAt: '2030-01-01T00:00:00.000Z' },
    });
    open('/account');
    await yours();
    expect(requests).toContain('/api/classes');
  });

  it('lists none in a role view', async () => {
    account = me({
      abilities: abilitiesFor(),
      session: { userId: null, name: null, role: 'teacher', expiresAt: '2030-01-01T00:00:00.000Z' },
    });
    open('/account');
    await screen.findByRole('heading', { level: 1, name: 'Your account' });
    await vi.waitFor(() => expect(requests).toContain('/api/me/completions'));
    expect(screen.queryByRole('heading', { name: 'Your classes' })).toBeNull();
    expect(requests).not.toContain('/api/classes');
  });
});
