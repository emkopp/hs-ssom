// The program and year lists, placing a person, filtering by placement, and the placement on
// the account page.
import type { Ability, ListEntry, Material, Me, PersonDetail } from '@hs-ssom/shared';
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
let classes: ListEntry[];
let years: ListEntry[];
/** What the material and delete routes answer, one after another. The last one is repeated. */
let materials: (() => Response | Promise<Response>)[];
let deletes: (() => Response | Promise<Response>)[];
let deleted: { path: string; state: string | null; key: string | null }[];

const STATE = 'a'.repeat(32);
const material = (over: Partial<Material> = {}) =>
  json({ people: 0, weeks: 2, texts: 1, files: 3, state: STATE, deleting: false, ...over });
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-1' }, status);
const next = <T,>(all: T[]) => (all.length > 1 ? all.shift()! : all[0]!);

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
  classes = [{ id: CLASS, name: '2026-27', retired: false }];
  years = [{ id: YEAR, name: 'First year', order: 1, retired: false }];
  materials = [() => material()];
  deletes = [() => json({ done: true })];
  deleted = [];
  signedIn();
  // jsdom has the dialog element but cannot show one.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities, ...account }));
      if (url.pathname.endsWith('/material')) return next(materials)();
      if (init?.method === 'DELETE') {
        const key = new Headers(init.headers).get('idempotency-key');
        deleted.push({ path: url.pathname, state: url.searchParams.get('state'), key });
        return next(deletes)();
      }
      if (init?.method) {
        const body = JSON.parse(String(init.body)) as object;
        changes.push({ path: url.pathname, body });
        const id = url.pathname.split('/').at(-1);
        return url.pathname.includes('/people/')
          ? json({ userId: ID, status: 'approved', roles: ['student'], version: 4 })
          : json({ id, ...body });
      }
      if (url.pathname === '/api/admin/classes') {
        return json({ items: classes });
      }
      if (url.pathname === '/api/admin/offerings') return json({ move: 'none', offerings: [] });
      if (url.pathname.endsWith('/classes') && url.pathname.includes('/people/'))
        return json({ classes: [] });
      if (url.pathname === '/api/admin/years') {
        return json({ items: years });
      }
      if (url.pathname === '/api/admin/terms' || url.pathname === '/api/admin/groups') {
        return json({ items: [] });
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

describe('/admin/lists', () => {
  it('adds a program', async () => {
    open('/admin/lists');
    const classes = await region('Programs');
    choose(classes.getByRole('textbox', { name: 'New program' }), '2027-28');
    fireEvent.click(classes.getByRole('button', { name: 'Add' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.path).toMatch(/^\/api\/admin\/classes\/[0-9a-f-]{36}$/);
    expect(changes[0]?.body).toEqual({ name: '2027-28', retired: false });
  });

  it('adds a year level after the ones there are', async () => {
    open('/admin/lists');
    const years = await region('Year levels');
    await years.findByDisplayValue('First year');
    choose(years.getByRole('textbox', { name: 'New year level' }), 'Second year');
    fireEvent.click(years.getByRole('button', { name: 'Add' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.body).toEqual({ name: 'Second year', order: 2, retired: false });
  });

  it('renames and retires', async () => {
    open('/admin/lists');
    const classes = await region('Programs');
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
    open('/admin/lists');
    const classes = await region('Programs');
    expect(await classes.findByText('2026-27')).toBeTruthy();
    expect(classes.queryByRole('button')).toBeNull();
  });
});

describe('deleting', () => {
  const names = (list: Pick<typeof screen, 'getAllByRole'>) =>
    list
      .getAllByRole('button')
      .map((one) => one.textContent)
      .filter((name) => name !== 'Add');
  const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
  const field = () => screen.getByRole('textbox', { name: 'Type delete to confirm' });

  /** Opens the dialog of the one class, which is retired, and waits for its numbers. */
  async function openDialog() {
    classes = [{ id: CLASS, name: 'Test', retired: true }];
    open('/admin/lists');
    const opener = await (await region('Programs')).findByRole('button', { name: 'Delete' });
    fireEvent.click(opener);
    return { dialog: screen.getByRole('dialog', { name: 'Delete "Test"?' }), opener };
  }
  async function confirm() {
    choose(await screen.findByRole('textbox', { name: 'Type delete to confirm' }), 'delete');
    fireEvent.click(button('Delete for good'));
  }

  it('offers it only for a retired entry, and only to finish one that stopped', async () => {
    classes = [
      { id: CLASS, name: 'Active', retired: false },
      { id: ID, name: 'Retired', retired: true },
      { id: YEAR, name: 'Stopped', retired: true, deleting: true },
    ];
    years = [{ id: YEAR, name: 'First year', order: 1, retired: true }];
    open('/admin/lists');
    const list = await region('Programs');
    await list.findByText('The delete is not finished.');
    expect(names(list)).toEqual([
      // "Up" and "Down" change an entry's place. One that is being deleted cannot be moved.
      ...['Rename', 'Retire', 'Up', 'Down'],
      ...['Rename', 'Restore', 'Up', 'Down', 'Delete'],
      'Finish deleting',
    ]);
    expect(names(await region('Year levels'))).toEqual(['Rename', 'Restore', 'Delete']);
  });

  it('offers support nothing', async () => {
    abilities = ['notes.own', 'admin.view'];
    classes = [{ id: CLASS, name: 'Stopped', retired: true, deleting: true }];
    open('/admin/lists');
    const list = await region('Programs');
    await list.findByText('Stopped');
    expect(list.queryByRole('button')).toBeNull();
  });

  it.each([
    [{}, 'This will be lost for good: 2 weeks, 1 text, and 3 files.'],
    [{ weeks: 1, texts: 2, files: 1 }, 'This will be lost for good: 1 week, 2 texts, and 1 file.'],
    [{ weeks: 0, texts: 0, files: 0 }, 'It has no weeks, texts, or files.'],
  ])('says what is lost: %o', async (over, words) => {
    materials = [() => material(over)];
    await openDialog();
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.getByText('This cannot be undone.')).toBeTruthy();
  });

  it("says that a year level's courses go in every class", async () => {
    years = [{ id: YEAR, name: 'First year', order: 1, retired: true }];
    open('/admin/lists');
    fireEvent.click(await (await region('Year levels')).findByRole('button', { name: 'Delete' }));
    expect(
      await screen.findByText(
        'This will be lost for good, in every program: 2 weeks, 1 text, and 3 files.',
      ),
    ).toBeTruthy();
    await confirm();
    expect(await screen.findByText('First year was deleted.')).toBeTruthy();
    expect(deleted[0]?.path).toBe(`/api/admin/years/${YEAR}`);
  });

  it.each([
    [1, '1 person is placed here. Take them out on their own page first.'],
    [3, '3 people are placed here. Take them out on their own pages first.'],
  ])('offers nothing while people are placed: %i', async (people, words) => {
    materials = [() => material({ people })];
    const { dialog } = await openDialog();
    expect(await screen.findByText(words)).toBeTruthy();
    expect(names(within(dialog))).toEqual(['Close']);
    expect(within(dialog).queryByRole('textbox')).toBeNull();
  });

  it('needs the word "delete"', async () => {
    await openDialog();
    await screen.findByRole('textbox', { name: 'Type delete to confirm' });
    for (const wrong of ['', 'Test', 'delet', 'delete it']) {
      choose(field(), wrong);
      expect(button('Delete for good').disabled).toBe(true);
      fireEvent.submit(field().closest('form')!);
    }
    choose(field(), ' DELETE ');
    expect(button('Delete for good').disabled).toBe(false);
    fireEvent.click(button('Cancel'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleted).toEqual([]);
  });

  it('starts again each time it is opened', async () => {
    const { opener } = await openDialog();
    choose(await screen.findByRole('textbox', { name: 'Type delete to confirm' }), 'delete');
    fireEvent.click(button('Cancel'));
    materials = [() => material({ weeks: 9 })];
    fireEvent.click(opener);
    expect(await screen.findByText(/9 weeks/)).toBeTruthy();
    expect(field()).toHaveProperty('value', '');
  });

  it('repeats the request with one key until it is done, then says so', async () => {
    deletes = [
      () => json({ done: false }),
      () => json({ done: false }),
      () => {
        classes = [];
        return json({ done: true });
      },
    ];
    await openDialog();
    await confirm();
    const list = await region('Programs');
    expect(await list.findByText('Test was deleted.')).toBeTruthy();
    expect(await list.findByText('None yet.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleted).toHaveLength(3);
    expect(deleted[0]).toMatchObject({ path: `/api/admin/classes/${CLASS}`, state: STATE });
    expect(deleted[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(deleted.map((one) => one.key)).size).toBe(1);
    expect(document.activeElement).toBe(list.getByRole('heading', { name: 'Programs' }));
  });

  it('cannot be closed while it runs', async () => {
    deletes = [() => new Promise<Response>(() => undefined)];
    const { dialog } = await openDialog();
    await confirm();
    expect((await within(dialog).findByRole('status')).textContent).toBe(
      'Deleting… This takes at least 10 seconds. Keep this page open.',
    );
    expect(within(dialog).queryByRole('button')).toBeNull();
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
    // A browser may close it all the same. It comes back.
    (dialog as HTMLDialogElement).close();
    expect((dialog as HTMLDialogElement).open).toBe(true);
    // The button that had the focus is gone, so the heading has it.
    expect(document.activeElement).toBe(within(dialog).getByRole('heading'));
  });

  it('shows the new numbers when something changed, and asks again with a new key', async () => {
    materials = [() => material(), () => material({ weeks: 5, state: 'b'.repeat(32) })];
    deletes = [() => refusal(409, 'conflict'), () => json({ done: true })];
    await openDialog();
    await confirm();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This changed after you opened it. Nothing was deleted.',
    );
    expect(await screen.findByText(/5 weeks/)).toBeTruthy();
    expect(field()).toHaveProperty('value', '');
    await confirm();
    await vi.waitFor(() => expect(deleted).toHaveLength(2));
    expect(deleted[1]?.state).toBe('b'.repeat(32));
    expect(deleted[1]?.key).not.toBe(deleted[0]?.key);
  });

  it('tells who must be taken out when someone was placed meanwhile', async () => {
    materials = [() => material(), () => material({ people: 1 })];
    deletes = [() => refusal(409, 'people_placed')];
    await openDialog();
    await confirm();
    expect(await screen.findByText(/^1 person is placed here\./)).toBeTruthy();
  });

  it.each([
    [409, 'not_retired', 'This is no longer retired. Nothing was deleted.'],
    [404, 'not_found', 'This was already deleted.'],
  ])('only closes after %i %s', async (status, code, words) => {
    for (const when of ['before', 'after']) {
      const refuse = () => refusal(status, code);
      if (when === 'before') materials = [refuse];
      else [materials, deletes] = [[() => material()], [refuse]];
      const { dialog } = await openDialog();
      if (when === 'after') await confirm();
      expect((await screen.findByRole('alert')).textContent).toBe(words);
      expect(names(within(dialog))).toEqual(['Close']);
      // The list is loaded again.
      classes = [];
      fireEvent.click(button('Close'));
      expect(await (await region('Programs')).findByText('None yet.')).toBeTruthy();
      cleanup();
    }
  });

  it('says when the numbers could not be loaded, and tries again', async () => {
    materials = [() => refusal(500, 'internal_error'), () => material()];
    await openDialog();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The numbers could not be loaded. Try again. Reference: ref-1',
    );
    fireEvent.click(button('Try again'));
    expect(await screen.findByText(/2 weeks/)).toBeTruthy();
  });

  it('tries again with the same key when it failed', async () => {
    deletes = [() => refusal(500, 'internal_error'), () => json({ done: true })];
    const { dialog } = await openDialog();
    await confirm();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The delete is not finished. Try again. Reference: ref-1',
    );
    expect(names(within(dialog))).toEqual(['Try again', 'Close']);
    fireEvent.click(button('Try again'));
    expect(await screen.findByText('Test was deleted.')).toBeTruthy();
    expect(deleted[1]).toEqual(deleted[0]);
  });

  it('offers to finish after one that failed is closed', async () => {
    deletes = [() => Promise.reject(new Error('offline'))];
    await openDialog();
    await confirm();
    await screen.findByRole('alert');
    classes = [{ id: CLASS, name: 'Test', retired: true, deleting: true }];
    fireEvent.click(button('Close'));
    const list = await region('Programs');
    const finish = await list.findByRole('button', { name: 'Finish deleting' });
    // The same button as before, so the focus stays on it.
    expect(document.activeElement).toBe(finish);
    materials = [() => material({ deleting: true, weeks: 0, texts: 0 })];
    deletes = [() => json({ done: true })];
    fireEvent.click(finish);
    await confirm();
    expect(await list.findByText('Test was deleted.')).toBeTruthy();
  });
});

describe('placing a person', () => {
  it('places a student', async () => {
    open(`/admin/people/${ID}`);
    const form = await region('Program and year');
    fireEvent.click(await form.findByRole('button', { name: 'Add a placement' }));
    // A student has room for one.
    expect(form.queryByRole('button', { name: 'Add a placement' })).toBeNull();
    choose(form.getByRole('combobox', { name: 'Program' }), CLASS);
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
    const form = await region('Program and year');
    fireEvent.click(await form.findByRole('button', { name: 'Remove' }));
    fireEvent.click(form.getByRole('button', { name: 'Save placement' }));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.body).toEqual({ version: 3, placements: [] });
  });

  it('offers none to a guest', async () => {
    ada.roles = ['guest'];
    open(`/admin/people/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Ada' });
    expect(screen.queryByRole('region', { name: 'Program and year' })).toBeNull();
  });
});

describe('filtering by placement', () => {
  it('asks for the chosen class and year', async () => {
    open('/admin/people');
    await screen.findByRole('option', { name: '2026-27' });
    await screen.findByRole('option', { name: 'First year' });
    choose(screen.getByRole('combobox', { name: 'Program' }), CLASS);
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
