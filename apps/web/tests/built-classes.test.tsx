// The lists that a class is built from, and the classes themselves
// (docs/specs/024-class-builder/contracts/screens.md, part 1). The lists' older behaviour is
// in admin-classes.test.tsx.
import type { Ability, ListEntry, Offering, PersonDetail } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ID = '019a0000-0000-4000-8000-00000000000a';
const AA = '019a0000-0000-4000-8000-0000000000a1';
const BA = '019a0000-0000-4000-8000-0000000000b1';
const YEAR = '019a0000-0000-4000-8000-0000000000a2';
const FALL = '019a0000-0000-4000-8000-0000000000a3';
const SPRING = '019a0000-0000-4000-8000-0000000000b3';
const GROUP = '019a0000-0000-4000-8000-0000000000a4';

let abilities: Ability[];
let lists: Record<'classes' | 'years' | 'terms' | 'groups', ListEntry[]>;
let classes: Offering[];
let sent: { method: string; path: string; body: unknown; key: string | null }[];
/** What a change answers, if not that it worked. */
let refusal: { status: number; code: string } | undefined;
let person: PersonDetail;

const liturgy: Offering = {
  id: ID,
  programId: AA,
  yearId: YEAR,
  termId: FALL,
  title: 'Liturgy',
  description: 'What we read',
  notes: 'Room key',
  closed: false,
  version: 2,
};

beforeEach(() => {
  abilities = ['notes.own', 'admin.view', 'admin.change'];
  lists = {
    classes: [
      { id: AA, name: 'AA', retired: false },
      { id: BA, name: 'BA', retired: true },
    ],
    years: [{ id: YEAR, name: 'Year 1', order: 1, retired: false }],
    terms: [
      { id: FALL, name: 'Fall 2027', order: 1, retired: false },
      { id: SPRING, name: 'Spring 2028', order: 2, retired: false },
    ],
    groups: [],
  };
  classes = [liturgy];
  sent = [];
  refusal = undefined;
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
      const [, , , kind = '', id] = url.pathname.split('/');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      if (url.pathname.endsWith('/material')) {
        return json({
          people: 0,
          weeks: 2,
          texts: 1,
          files: 3,
          state: 'a'.repeat(32),
          deleting: false,
        });
      }
      if (init?.method) {
        const body =
          init.body === undefined ? undefined : (JSON.parse(String(init.body)) as object);
        const key = new Headers(init.headers).get('idempotency-key');
        sent.push({ method: init.method, path: url.pathname, body, key });
        if (refusal) {
          const error = { code: refusal.code, message: 'No.' };
          return json({ error, correlationId: 'ref-1' }, refusal.status);
        }
        if (init.method === 'DELETE') {
          return kind === 'offerings' ? json({ done: true }) : new Response(null, { status: 204 });
        }
        if (kind !== 'offerings') return json({ id, ...body });
        const saved = { ...(body as Offering), id: id!, version: (body as Offering).version + 1 };
        classes = [...classes.filter((one) => one.id !== id), saved];
        return json(saved);
      }
      if (kind === 'offerings') return json({ move: 'none', offerings: classes });
      if (kind in lists) return json({ items: lists[kind as keyof typeof lists] });
      return json(person);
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

const choose = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const region = async (name: string) => within(await screen.findByRole('region', { name }));
const field = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const textbox = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const options = (name: string) =>
  [...field(name).querySelectorAll('option')].map((one) => one.textContent);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('/admin/lists', () => {
  it('has the four lists, and adds a term after the ones there are', async () => {
    open('/admin/lists');
    const terms = await region('Terms');
    await terms.findByDisplayValue('Fall 2027');
    for (const name of ['Programs', 'Year levels', 'Terms', 'Groups']) {
      expect(screen.getByRole('region', { name })).toBeTruthy();
    }
    choose(terms.getByRole('textbox', { name: 'New term' }), 'Fall 2028');
    fireEvent.click(terms.getByRole('button', { name: 'Add' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.path).toMatch(/^\/api\/admin\/terms\/[0-9a-f-]{36}$/);
    expect(sent[0]?.body).toEqual({ name: 'Fall 2028', order: 3, retired: false });
  });

  it('gives a new program a place only once the programs have places', async () => {
    lists.classes = [{ id: AA, name: 'AA', retired: false, order: 4 }];
    open('/admin/lists');
    const programs = await region('Programs');
    await programs.findByDisplayValue('AA');
    choose(programs.getByRole('textbox', { name: 'New program' }), 'MA');
    fireEvent.click(programs.getByRole('button', { name: 'Add' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({ name: 'MA', order: 5, retired: false });
  });

  it('moves an entry, saving each one whose place changes', async () => {
    open('/admin/lists');
    const terms = await region('Terms');
    await terms.findByDisplayValue('Fall 2027');
    const button = (name: string) => terms.getByRole<HTMLButtonElement>('button', { name });
    expect(button('Move Fall 2027 up').disabled).toBe(true);
    expect(button('Move Spring 2028 down').disabled).toBe(true);
    fireEvent.click(button('Move Spring 2028 up'));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map((one) => [one.path.split('/').at(-1), one.body])).toEqual([
      [SPRING, { name: 'Spring 2028', order: 1, retired: false }],
      [FALL, { name: 'Fall 2027', order: 2, retired: false }],
    ]);
    expect(new Set(sent.map((one) => one.key)).size).toBe(2);
  });

  it('deletes a retired term after asking once', async () => {
    lists.terms = [{ id: FALL, name: 'Fall 2027', order: 1, retired: true }];
    open('/admin/lists');
    const terms = await region('Terms');
    fireEvent.click(await terms.findByRole('button', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete "Fall 2027"?' }));
    expect(dialog.getByText('This cannot be undone.')).toBeTruthy();
    lists.terms = [];
    fireEvent.click(dialog.getByRole('button', { name: 'Delete for good' }));
    expect(await terms.findByText('Fall 2027 was deleted.')).toBeTruthy();
    expect(sent).toMatchObject([{ method: 'DELETE', path: `/api/admin/terms/${FALL}` }]);
    expect(sent[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('says that a class uses the term, and deletes nothing', async () => {
    lists.terms = [{ id: FALL, name: 'Fall 2027', order: 1, retired: true }];
    refusal = { status: 409, code: 'in_use' };
    open('/admin/lists');
    fireEvent.click(await (await region('Terms')).findByRole('button', { name: 'Delete' }));
    press('Delete for good');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A class uses this. It cannot be deleted.',
    );
    expect(screen.queryByRole('button', { name: 'Delete for good' })).toBeNull();
  });

  it('says that a class uses the program, after the word is typed', async () => {
    lists.classes = [{ id: BA, name: 'BA', retired: true }];
    refusal = { status: 409, code: 'in_use' };
    open('/admin/lists');
    fireEvent.click(await (await region('Programs')).findByRole('button', { name: 'Delete' }));
    choose(await screen.findByRole('textbox', { name: 'Type delete to confirm' }), 'delete');
    press('Delete for good');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A class uses this. It cannot be deleted.',
    );
  });
});

describe('/admin/classes', () => {
  const ready = () => screen.findByRole('heading', { level: 2, name: 'New class' });

  it('lists the classes by term, with their line under a title', async () => {
    classes = [{ ...liturgy, id: BA, termId: SPRING, title: undefined, closed: true }, liturgy];
    open('/admin/classes');
    await ready();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((one) => one.textContent);
    expect(headings).toEqual(['Fall 2027', 'Spring 2028', 'New class']);
    const fall = await region('Fall 2027');
    const link = fall.getByRole('link', { name: 'Liturgy' });
    expect(link.getAttribute('href')).toBe(`/admin/classes/${ID}`);
    expect(fall.getByText('AA · Year 1 · Fall 2027')).toBeTruthy();
    const spring = await region('Spring 2028');
    expect(spring.getByRole('link', { name: 'AA · Year 1 · Spring 2028' })).toBeTruthy();
    expect(spring.getByText('Closed')).toBeTruthy();
  });

  it('builds a class from the values that are not retired', async () => {
    classes = [];
    open('/admin/classes');
    await ready();
    expect(options('Program')).toEqual(['Choose…', 'AA']);
    // No screen asks for a group while there is none.
    expect(screen.queryByRole('combobox', { name: /Group/ })).toBeNull();
    press('Save');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Choose a program, a year level, and a term.',
    );
    expect(sent).toEqual([]);

    choose(field('Program'), AA);
    choose(field('Year level'), YEAR);
    choose(field('Term'), FALL);
    choose(textbox('Title (optional)'), ' Homiletics ');
    choose(textbox('Description (optional)'), 'one\ntwo');
    press('Save');
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.method).toBe('PUT');
    expect(sent[0]?.path).toMatch(/^\/api\/admin\/offerings\/[0-9a-f-]{36}$/);
    expect(sent[0]?.body).toEqual({
      programId: AA,
      yearId: YEAR,
      termId: FALL,
      title: 'Homiletics',
      description: 'one\ntwo',
      closed: false,
      version: 0,
    });
    expect(await screen.findByRole('link', { name: 'Homiletics' })).toBeTruthy();
    // The form is empty again, ready for the next.
    expect(textbox('Title (optional)').value).toBe('');
  });

  it('offers a group once there is one', async () => {
    lists.groups = [{ id: GROUP, name: 'Group B', order: 1, retired: false }];
    open('/admin/classes');
    await ready();
    expect(options('Group (optional)')).toEqual(['None', 'Group B']);
  });

  it('tries again with the same class and key after a failure', async () => {
    refusal = { status: 500, code: 'internal_error' };
    open('/admin/classes');
    await ready();
    choose(field('Program'), AA);
    choose(field('Year level'), YEAR);
    choose(field('Term'), FALL);
    press('Save');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The class was not saved. Try again. Reference: ref-1',
    );
    refusal = undefined;
    press('Save');
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual(sent[0]);
  });

  it('shows support the classes, with no form', async () => {
    abilities = ['notes.own', 'admin.view'];
    classes = [{ ...liturgy, notes: undefined }];
    open('/admin/classes');
    expect(await screen.findByRole('link', { name: 'Liturgy' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'New class' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('/admin/classes/{id}', () => {
  const ready = () => screen.findByRole('heading', { level: 1, name: 'Liturgy' });

  it('shows the saved values, and saves a change to its version', async () => {
    open(`/admin/classes/${ID}`);
    await ready();
    expect(screen.getByText('AA · Year 1 · Fall 2027')).toBeTruthy();
    expect(field('Program').value).toBe(AA);
    expect(textbox('Notes (optional)').value).toBe('Room key');
    expect(
      screen.getByText("Only administrators and this class's teachers see notes."),
    ).toBeTruthy();
    choose(textbox('Notes (optional)'), '');
    press('Save');
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ path: `/api/admin/offerings/${ID}` });
    expect(sent[0]?.body).toEqual({
      programId: AA,
      yearId: YEAR,
      termId: FALL,
      title: 'Liturgy',
      description: 'What we read',
      closed: false,
      version: 2,
    });
    expect(await screen.findByText('The change was saved.')).toBeTruthy();
    // Only a closed class can be deleted.
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('keeps a retired value that the class has', async () => {
    classes = [{ ...liturgy, programId: BA }];
    open(`/admin/classes/${ID}`);
    await ready();
    expect(options('Program')).toEqual(['Choose…', 'AA', 'BA']);
  });

  it('closes, and then can delete, going back to the list', async () => {
    const router = open(`/admin/classes/${ID}`);
    await ready();
    press('Close');
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ closed: true, version: 2, notes: 'Room key' });
    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(
      await screen.findByText('This will be lost for good: 2 weeks, 1 text, and 3 files.'),
    ).toBeTruthy();
    choose(textbox('Type delete to confirm'), 'delete');
    classes = [];
    press('Delete for good');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/admin/classes'));
    expect(sent.at(-1)).toMatchObject({ method: 'DELETE', path: `/api/admin/offerings/${ID}` });
  });

  it('says when someone else changed it', async () => {
    refusal = { status: 409, code: 'conflict' };
    open(`/admin/classes/${ID}`);
    await ready();
    press('Save');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This class was changed by someone else. The page has been refreshed.',
    );
  });

  it('shows support the description, with no buttons and no notes', async () => {
    abilities = ['notes.own', 'admin.view'];
    classes = [{ ...liturgy, notes: undefined }];
    open(`/admin/classes/${ID}`);
    await ready();
    expect(screen.getByText('What we read')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    for (const name of ['Save', 'Close', 'Reopen', 'Delete']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('says that there is no such class', async () => {
    classes = [];
    open(`/admin/classes/${ID}`);
    expect(await screen.findByText('There is no such class.')).toBeTruthy();
  });
});

describe('a person’s history', () => {
  it('names the class that was added', async () => {
    const standing = { status: 'approved' as const, roles: ['teacher' as const], placements: [] };
    person = {
      userId: ID,
      name: 'Ada',
      email: 'ada@example.com',
      status: 'approved',
      roles: ['teacher'],
      version: 1,
      placements: [],
      createdAt: '2026-12-08T12:00:00.000Z',
      changes: [
        {
          at: '2026-12-08T12:00:00.000Z',
          action: 'class-add',
          by: 'Sam',
          before: standing,
          after: standing,
          class: { name: 'Liturgy', as: 'teacher' },
        },
      ],
    };
    open(`/admin/people/${ID}`);
    expect(await screen.findByText('Added to a class by Sam')).toBeTruthy();
    expect(screen.getByText(/Class: Liturgy \(Teacher\)/)).toBeTruthy();
  });
});
