// The class and year lists, placing a person, filtering by placement, and the placement on
// the account page.
import type { Ability, Me, PersonDetail } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ID = '019a0000-0000-4000-8000-000000000002';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';

let abilities: Ability[];
let account: Partial<Me>;
let ada: PersonDetail;
let listed: string[];
let changes: { path: string; body: unknown }[];

beforeEach(() => {
  abilities = ['notes.own', 'admin.view', 'admin.change'];
  account = {};
  ada = {
    userId: ID,
    name: 'Ada',
    email: 'ada@example.com',
    status: 'approved',
    roles: ['student'],
    placements: [],
    version: 3,
    createdAt: '2026-12-08T12:00:00.000Z',
    changes: [],
  };
  listed = [];
  changes = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities, ...account }));
      if (init?.method) {
        const body = JSON.parse(String(init.body)) as object;
        changes.push({ path: url.pathname, body });
        const id = url.pathname.split('/').at(-1);
        return url.pathname.includes('/people/')
          ? json({ userId: ID, status: 'approved', roles: ['student'], version: 4 })
          : json({ id, ...body });
      }
      if (url.pathname === '/api/admin/classes') {
        return json({ items: [{ id: CLASS, name: '2026-27', retired: false }] });
      }
      if (url.pathname === '/api/admin/years') {
        return json({ items: [{ id: YEAR, name: 'First year', order: 1, retired: false }] });
      }
      if (url.pathname === '/api/admin/people') {
        listed.push(url.search);
        return json({ people: [], nextCursor: null });
      }
      return json(ada);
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

const choose = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const region = async (name: string) => within(await screen.findByRole('region', { name }));

describe('/admin/classes', () => {
  it('adds a class', async () => {
    open('/admin/classes');
    const classes = await region('Classes');
    choose(classes.getByRole('textbox', { name: 'New class' }), '2027-28');
    fireEvent.click(classes.getByRole('button', { name: 'Add' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.path).toMatch(/^\/api\/admin\/classes\/[0-9a-f-]{36}$/);
    expect(changes[0]?.body).toEqual({ name: '2027-28', retired: false });
  });

  it('adds a year level after the ones there are', async () => {
    open('/admin/classes');
    const years = await region('Year levels');
    await years.findByDisplayValue('First year');
    choose(years.getByRole('textbox', { name: 'New year level' }), 'Second year');
    fireEvent.click(years.getByRole('button', { name: 'Add' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.body).toEqual({ name: 'Second year', order: 2, retired: false });
  });

  it('renames and retires', async () => {
    open('/admin/classes');
    const classes = await region('Classes');
    choose(await classes.findByDisplayValue('2026-27'), 'Intake 2026');
    fireEvent.click(classes.getByRole('button', { name: 'Rename' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]).toEqual({
      path: `/api/admin/classes/${CLASS}`,
      body: { name: 'Intake 2026', retired: false },
    });
    fireEvent.click(classes.getByRole('button', { name: 'Retire' }));
    await vi.waitFor(() => expect(changes).toHaveLength(2));
    expect(changes[1]?.body).toMatchObject({ retired: true });
  });

  it('lets support look but not change', async () => {
    abilities = ['notes.own', 'admin.view'];
    open('/admin/classes');
    const classes = await region('Classes');
    expect(await classes.findByText('2026-27')).toBeTruthy();
    expect(classes.queryByRole('button')).toBeNull();
  });
});

describe('placing a person', () => {
  it('places a student', async () => {
    open(`/admin/people/${ID}`);
    const form = await region('Class and year');
    fireEvent.click(await form.findByRole('button', { name: 'Add a placement' }));
    // A student has room for one.
    expect(form.queryByRole('button', { name: 'Add a placement' })).toBeNull();
    choose(form.getByRole('combobox', { name: 'Class' }), CLASS);
    choose(form.getByRole('combobox', { name: 'Year level' }), YEAR);
    fireEvent.click(form.getByRole('button', { name: 'Save placement' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]).toEqual({
      path: `/api/admin/people/${ID}/placements`,
      body: { version: 3, placements: [{ classId: CLASS, yearId: YEAR }] },
    });
  });

  it('removes a placement', async () => {
    ada.placements = [{ classId: CLASS, yearId: YEAR }];
    open(`/admin/people/${ID}`);
    const form = await region('Class and year');
    fireEvent.click(await form.findByRole('button', { name: 'Remove' }));
    fireEvent.click(form.getByRole('button', { name: 'Save placement' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.body).toEqual({ version: 3, placements: [] });
  });

  it('offers none to a guest', async () => {
    ada.roles = ['guest'];
    open(`/admin/people/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Ada' });
    expect(screen.queryByRole('region', { name: 'Class and year' })).toBeNull();
  });
});

describe('filtering by placement', () => {
  it('asks for the chosen class and year', async () => {
    open('/admin/people');
    await screen.findByRole('option', { name: '2026-27' });
    await screen.findByRole('option', { name: 'First year' });
    choose(screen.getByRole('combobox', { name: 'Class' }), CLASS);
    choose(screen.getByRole('combobox', { name: 'Year level' }), YEAR);
    await vi.waitFor(() =>
      expect(listed.at(-1)).toBe(`?status=approved&classId=${CLASS}&yearId=${YEAR}`),
    );
  });
});

describe('/account', () => {
  it('shows the placement of an approved person', async () => {
    account = {
      placements: [{ classId: CLASS, yearId: YEAR, className: '2026-27', yearName: 'First year' }],
    };
    open('/account');
    expect(await screen.findByText('2026-27 · First year')).toBeTruthy();
  });
});
