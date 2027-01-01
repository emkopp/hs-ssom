// Completions on Your account and on one person's page
// (docs/specs/023-account-and-navigation, contracts/screens.md "Part 3").
import type { Ability, Completion, Me, PersonDetail } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ID = '019a0000-0000-4000-8000-000000000002';
const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const CLASS = id('c');
const YEAR = id('d');
const OLD_CLASS = id('e');

const OFFICIAL =
  "The school's own records are the official ones. If something here is missing or wrong, " +
  'tell the school.';
const first: Completion = {
  id: id('a1'),
  className: 'Foundations',
  yearName: 'Year 1',
  date: '2026-12-12',
  semester: 'Fall 2026',
};
const second: Completion = {
  id: id('a2'),
  className: 'Pilot',
  yearName: 'Year 1',
  date: '2026-05-01',
};

let account: Me;
let abilities: Ability[] | undefined;
let mine: () => Response;
let ada: PersonDetail;
let changes: { method: string; path: string; key: string | null; body: unknown }[];
let changeReply: () => Response;

const failure = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-9' }, status);
const changed = () => json({ userId: ID, status: 'approved', roles: ['student'], version: 4 });

beforeEach(() => {
  account = me();
  abilities = undefined;
  mine = () => json({ completions: [first, second] });
  ada = {
    userId: ID,
    name: 'Ada',
    email: 'ada@example.com',
    status: 'approved',
    roles: ['student'],
    placements: [{ classId: CLASS, yearId: YEAR }],
    version: 3,
    createdAt: '2026-12-08T12:00:00.000Z',
    changes: [],
  };
  changes = [];
  changeReply = changed;
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      if (pathname === '/config.json') return json(config);
      if (pathname === '/api/me') return json(abilities ? me({ abilities }) : account);
      if (pathname === '/api/me/signin') return failure(404, 'not_found')();
      if (pathname === '/api/me/completions') return mine();
      if (pathname === '/api/me/links') return json({ links: {}, private: true, version: 0 });
      if (pathname === '/api/admin/classes') {
        return json({
          items: [
            { id: OLD_CLASS, name: 'Pilot', retired: true },
            { id: CLASS, name: 'Foundations', retired: false },
          ],
        });
      }
      if (pathname === '/api/admin/terms' || pathname === '/api/admin/groups') {
        return json({ items: [] });
      }
      if (pathname === '/api/admin/offerings') return json({ move: 'none', offerings: [] });
      if (pathname.endsWith('/classes') && pathname.includes('/people/'))
        return json({ classes: [] });
      if (pathname === '/api/admin/years') {
        return json({ items: [{ id: YEAR, name: 'Year 1', order: 1, retired: false }] });
      }
      if (pathname === `/api/admin/people/${ID}` && !init?.method) return json(ada);
      changes.push({
        method: init?.method ?? 'GET',
        path: pathname,
        key: new Headers(init?.headers).get('idempotency-key'),
        body: JSON.parse(String(init?.body)) as unknown,
      });
      return changeReply();
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(address: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [address] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const completed = () => screen.queryByRole('heading', { level: 2, name: 'Completed' });
const part = async () =>
  (await screen.findByRole('heading', { level: 2, name: 'Completed' })).parentElement!;
const cards = (in_: HTMLElement) =>
  [...in_.querySelectorAll('.done-list li')].map((card) =>
    [...card.querySelectorAll('p')].map((line) => line.textContent),
  );

describe('Completed, on Your account', () => {
  it('has a card for each, as the service orders them, and whose records count', async () => {
    open('/account');
    const section = await part();
    await within(section).findByText(OFFICIAL);
    expect(cards(section)).toEqual([
      ['Foundations · Year 1', 'Completed 12 December 2026 · Fall 2026'],
      ['Pilot · Year 1', 'Completed 1 May 2026'],
    ]);
    expect(within(section).queryByRole('button')).toBeNull();
  });

  it('says so when there are none', async () => {
    mine = () => json({ completions: [] });
    open('/account');
    expect(await screen.findByText('No completions yet.')).toBeTruthy();
    expect(screen.getByText(OFFICIAL)).toBeTruthy();
  });

  it('says that they could not be loaded, and can try again', async () => {
    mine = failure(500, 'internal_error');
    open('/account');
    const alert = await screen.findByRole('alert', undefined, { timeout: 10_000 });
    expect(alert.textContent).toContain('Your completions could not be loaded.');
    expect(alert.textContent).toContain('ref-9');
    // The rest of the page stands.
    expect(screen.getByText('Your account is approved.')).toBeTruthy();

    mine = () => json({ completions: [first] });
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Foundations · Year 1')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  }, 15_000);

  it('shows someone who is not approved what they completed before', async () => {
    account = me({ status: 'suspended' });
    open('/account');
    expect(await screen.findByText('Foundations · Year 1')).toBeTruthy();
  });

  it('is left out for someone who is not approved and has none', async () => {
    account = me({ status: 'waiting' });
    let asked = false;
    mine = () => {
      asked = true;
      return json({ completions: [] });
    };
    open('/account');
    await screen.findByText('Your request is waiting for the school to review it.');
    await vi.waitFor(() => expect(asked).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(completed()).toBeNull();
  });

  it('is about the person viewed in a support view', async () => {
    account = me({
      session: {
        userId: ID,
        name: 'Ada',
        role: null,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      },
    });
    mine = () => json({ completions: [second] });
    open('/account');
    expect(await screen.findByText('Pilot · Year 1')).toBeTruthy();
  });
});

describe('Completed, on one person’s page', () => {
  const page = `/admin/people/${ID}`;
  const record = () => screen.findByRole('button', { name: 'Record completion' });
  // The placement form above has fields of the same names.
  const field = (name: string) =>
    within(completed()!.parentElement!).getByLabelText<HTMLSelectElement & HTMLInputElement>(name);
  const set = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
  const press = async () => fireEvent.click(await record());

  beforeEach(() => {
    abilities = ['admin.view', 'admin.change'];
    // Noon, so that "today" is the same day in any time zone.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 30, 12));
  });

  it('stands between Program and year and History', async () => {
    open(page);
    await record();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((one) => one.textContent);
    expect(headings).toEqual(['Program and year', 'Classes', 'Completed', 'Links', 'History']);
  });

  it('starts with their program and year and today, and records with one press', async () => {
    open(page);
    await record();
    expect(screen.getByText('No completions yet.')).toBeTruthy();
    expect(field('Program').value).toBe(CLASS);
    expect(field('Year level').value).toBe(YEAR);
    expect(field('Date completed').value).toBe('2026-12-30');
    expect(field('Semester (optional)').getAttribute('aria-describedby')).toBe('semester-example');
    expect(screen.getByText('Such as Fall 2026')).toBeTruthy();

    ada = { ...ada, version: 4, completions: [first] };
    const button = await record();
    button.focus();
    fireEvent.click(button);
    expect(await screen.findByText('The completion is recorded.')).toBeTruthy();
    expect(await screen.findByText('Foundations · Year 1')).toBeTruthy();
    expect(changes).toEqual([
      {
        method: 'POST',
        path: `/api/admin/people/${ID}/completions`,
        key: expect.any(String),
        body: { version: 3, classId: CLASS, yearId: YEAR, date: '2026-12-30' },
      },
    ]);
    // The form keeps what it has, and the focus stays.
    expect(field('Program').value).toBe(CLASS);
    expect(document.activeElement).toBe(button);
  });

  it('sends a semester without the spaces at its ends', async () => {
    open(page);
    await record();
    set('Semester (optional)', '  Fall 2026  ');
    await press();
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]!.body).toMatchObject({ semester: 'Fall 2026' });
  });

  it('starts empty for someone with two classes, and asks for them', async () => {
    ada = {
      ...ada,
      placements: [
        { classId: CLASS, yearId: YEAR },
        { classId: OLD_CLASS, yearId: YEAR },
      ],
    };
    open(page);
    await press();
    expect(screen.getByRole('alert').textContent).toBe('Choose a program and a year level.');
    expect(changes).toEqual([]);
  });

  it('puts retired ones last, and says so', async () => {
    open(page);
    await record();
    const options = [...field('Program').querySelectorAll('option')].map((one) => one.textContent);
    expect(options).toEqual(['Choose…', 'Foundations', 'Pilot (retired)']);
  });

  it.each([
    ['', 'Choose a date.'],
    ['2026-12-31', 'The date cannot be after today.'],
  ])('refuses the date %j, sending nothing', async (date, words) => {
    open(page);
    await record();
    set('Date completed', date);
    await press();
    expect(screen.getByRole('alert').textContent).toBe(words);
    expect(changes).toEqual([]);
  });

  it.each([
    [409, 'already_recorded', 'This completion is already recorded.'],
    [409, 'conflict', 'This person was changed by someone else. The page has been refreshed.'],
    [500, 'internal_error', 'The change was not saved. Try again. Reference: ref-9'],
  ])('says what went wrong for %i %s', async (status, code, words) => {
    changeReply = failure(status, code);
    open(page);
    await press();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(words);
    expect(screen.queryByText('The completion is recorded.')).toBeNull();
  });

  it('removes one, naming it, and takes the focus to the heading', async () => {
    ada = { ...ada, completions: [first, second] };
    open(page);
    const remove = await screen.findByRole('button', { name: 'Remove Foundations · Year 1' });
    ada = { ...ada, version: 4, completions: [second] };
    fireEvent.click(remove);
    expect(await screen.findByText('The completion was removed.')).toBeTruthy();
    expect(changes).toEqual([
      {
        method: 'DELETE',
        path: `/api/admin/people/${ID}/completions/${first.id}`,
        key: expect.any(String),
        body: { version: 3 },
      },
    ]);
    await vi.waitFor(() => expect(document.activeElement).toBe(completed()));
    expect(screen.queryByText('Foundations · Year 1')).toBeNull();
  });

  it('gives support staff the cards without buttons or form', async () => {
    abilities = ['admin.view'];
    ada = { ...ada, completions: [first] };
    open(page);
    const section = await part();
    expect(within(section).getByText('Foundations · Year 1')).toBeTruthy();
    expect(within(section).queryByRole('button')).toBeNull();
    expect(screen.queryByLabelText('Date completed')).toBeNull();
  });

  it('records nothing for someone who is not approved, and still removes', async () => {
    ada = { ...ada, status: 'suspended', completions: [first] };
    open(page);
    expect(await screen.findByRole('button', { name: 'Remove Foundations · Year 1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record completion' })).toBeNull();
  });
});
