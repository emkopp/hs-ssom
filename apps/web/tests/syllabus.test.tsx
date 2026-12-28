// The syllabus: writing it, opening it, and reading it, with the schedule made from the weeks
// (docs/specs/010-teach-and-weeks/contracts/pages.md, User Story 4).
import {
  EMPTY_TEXT,
  saveCourseSchema,
  saveSyllabusSchema,
  thisWeekOf,
  type Ability,
  type Course,
  type SaveCourse,
  type SaveSyllabus,
  type Section,
  type Syllabus,
  type TextBody,
} from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const CLASS = id('c');
const YEAR = id('d');
const [ONE, TWO] = [id('a1'), id('a2')];
const TEACH = `/teach/${CLASS}/${YEAR}`;
const READ = `/courses/${CLASS}/${YEAR}`;
const API = `/api/courses/${CLASS}/${YEAR}`;

const written = (text: string): TextBody => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

let abilities: Ability[];
let course: Course;
let syllabus: Syllabus;
let requests: string[];
let outlines: SaveCourse[];
let saved: { key: string | null; change: SaveSyllabus }[];
let syllabusReply: ((method: string) => Response | undefined) | undefined;

const week = (one: Partial<Section> & { id: string; title: string }): Section => ({
  topic: '',
  date: null,
  open: false,
  items: [],
  ...one,
});

beforeAll(async () => {
  // jsdom draws nothing, so it has no sizes or places to give the editor.
  const none = { length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] };
  const box = { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0 };
  Range.prototype.getClientRects = () => none as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
  window.scrollTo = () => undefined;
  await import('../src/features/teach/text-editor.tsx');
}, 30_000);

beforeEach(() => {
  abilities = ['notes.own', 'courses.view', 'courses.teach'];
  course = {
    className: 'Foundations',
    yearName: 'Year 1',
    mayEdit: true,
    version: 4,
    thisWeek: ONE,
    syllabusOpen: true,
    sections: [
      week({ id: ONE, title: 'Week 1', topic: 'Welcome', date: '2026-12-16', open: true }),
      week({ id: TWO, title: 'Week 2', date: '2026-12-23' }),
    ],
  };
  syllabus = { version: 3, body: written('We meet on Wednesdays.'), pictures: {} };
  requests = [];
  outlines = [];
  saved = [];
  syllabusReply = undefined;
  signedIn();
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      const method = init?.method ?? 'GET';
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      if (method === 'GET') requests.push(url.pathname + url.search);
      if (url.pathname.endsWith('/syllabus')) {
        const early = syllabusReply?.(method);
        if (method === 'PUT') {
          const change = saveSyllabusSchema.parse(JSON.parse(String(init?.body)));
          saved.push({ key: new Headers(init?.headers).get('idempotency-key'), change });
          if (early) return early;
          syllabus = { ...change, version: change.version + 1, pictures: {} };
          return json({ version: syllabus.version });
        }
        return early ?? json(syllabus);
      }
      if (url.pathname.includes('/sections/')) {
        return json({
          section: course.sections.find((one) => url.pathname.endsWith(one.id)),
          texts: {},
          pictures: {},
        });
      }
      if (method === 'PUT') {
        const change = saveCourseSchema.parse(JSON.parse(String(init?.body)));
        outlines.push(change);
        course = {
          ...course,
          ...change,
          version: change.version + 1,
          thisWeek: thisWeekOf(change),
          sections: change.sections.map((one) => ({ ...one, items: [] })),
        };
      }
      return json(course);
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
  render(
    <App
      router={router}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    />,
  );
  return router;
}

const heading = (name: string) => screen.findByRole('heading', { name, level: 1 });
const button = (name: string) => screen.findByRole('button', { name });
const list = () => within(screen.getByRole('navigation', { name: 'Class' }));
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-1' }, status);
/** The schedule's rows, as their cells' words. */
const schedule = () =>
  within(screen.getByRole('region', { name: 'Class schedule' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));

describe('preparing the syllabus', () => {
  it('starts with suggested headings, and is saved from version 0', async () => {
    syllabus = { version: 0, body: EMPTY_TEXT, pictures: {} };
    course.syllabusOpen = false;
    open(`${TEACH}/syllabus`);
    await heading('Syllabus');
    expect(screen.getByText('The syllabus is not open.')).toBeDefined();
    expect(screen.getByText('Students cannot see it yet.', { exact: false })).toBeDefined();
    fireEvent.click(await button('Edit syllabus'));
    const box = await screen.findByRole('textbox', { name: 'Syllabus' });
    expect(
      within(box)
        .getAllByRole('heading', { level: 2 })
        .map((one) => one.textContent),
    ).toEqual(['About this class', 'What you need', 'How the class works']);
    fireEvent.click(await button('Save syllabus'));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.key).toBeTruthy();
    expect(saved[0]!.change.version).toBe(0);
    // Shown again afterwards, with the keyboard back on the button.
    const edit = await button('Edit syllabus');
    await waitFor(() => expect(document.activeElement).toBe(edit));
    expect(await screen.findByRole('heading', { name: 'What you need', level: 2 })).toBeDefined();
    expect(screen.getByRole('status').textContent).toBe('Saved.');
  });

  it('is edited from the version that was read, and cancelled without a question', async () => {
    open(`${TEACH}/syllabus`);
    fireEvent.click(await button('Edit syllabus'));
    const box = await screen.findByRole('textbox', { name: 'Syllabus' });
    expect(within(box).getByText('We meet on Wednesdays.')).toBeDefined();
    fireEvent.click(await button('Cancel'));
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(saved).toEqual([]);

    fireEvent.click(await button('Edit syllabus'));
    fireEvent.click(await button('Save syllabus'));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.change).toEqual({ version: 3, body: written('We meet on Wednesdays.') });
    expect(confirm).not.toHaveBeenCalled();
  });

  it('keeps the writing when someone else saved first', async () => {
    syllabusReply = (method) => (method === 'PUT' ? refusal(409, 'conflict') : undefined);
    open(`${TEACH}/syllabus`);
    fireEvent.click(await button('Edit syllabus'));
    fireEvent.click(await button('Save syllabus'));
    expect(
      await screen.findByText(
        'Someone else changed this text. Your writing is still here: copy it before reloading.',
      ),
    ).toBeDefined();
    expect(screen.getByRole('textbox', { name: 'Syllabus' })).toBeDefined();
  });

  it('is opened and closed, and changes nothing else', async () => {
    course.syllabusOpen = false;
    open(`${TEACH}/syllabus`);
    fireEvent.click(await button('Open syllabus'));
    expect(await screen.findByText('The syllabus is open.', { selector: 'strong' })).toBeDefined();
    expect(outlines[0]).toMatchObject({ version: 4, syllabusOpen: true, thisWeek: ONE });
    expect(outlines[0]!.sections.map((one) => one.open)).toEqual([true, false]);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('The syllabus is open.'),
    );
    expect(document.activeElement?.className).toBe('week-gate');
    expect(list().getByRole('link', { name: /Syllabus/ }).textContent).toBe('SyllabusOpen');

    fireEvent.click(await button('Close syllabus'));
    expect(await button('Open syllabus')).toBeDefined();
    expect(outlines[1]).toMatchObject({ version: 5, syllabusOpen: false });
    expect(list().getByRole('link', { name: /Syllabus/ }).textContent).toBe('SyllabusNot open');
  });

  it('ends with a schedule of every week, each with a link', async () => {
    open(`${TEACH}/syllabus`);
    await heading('Syllabus');
    expect(schedule()).toEqual([
      ['Week 1', 'Welcome', 'December 16'],
      ['Week 2', 'To come', 'December 23'],
    ]);
    expect(screen.getByText('Made from your weeks. It updates itself.')).toBeDefined();
    const links = within(screen.getByRole('table')).getAllByRole('link');
    expect(links.map((one) => one.getAttribute('href'))).toEqual([
      `${TEACH}/weeks/${ONE}`,
      `${TEACH}/weeks/${TWO}`,
    ]);
  });

  it('is where a class with no weeks opens, with the way to add the first', async () => {
    course.sections = [];
    course.thisWeek = null;
    const router = open(TEACH);
    await heading('Syllabus');
    expect(router.state.location.pathname).toBe(`${TEACH}/syllabus`);
    expect(
      screen.getByText('This class has no weeks yet. Add the first ones to start.'),
    ).toBeDefined();
    expect(screen.getAllByRole('button', { name: 'Add weeks' })).toHaveLength(1);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('says when it cannot be loaded, and then cannot be edited', async () => {
    syllabusReply = () => refusal(500, 'internal_error');
    open(`${TEACH}/syllabus`);
    expect(await screen.findByText(/The syllabus could not be loaded\./)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Edit syllabus' })).toBeNull();
  });

  it('has nothing to change for someone who looks on', async () => {
    course.mayEdit = false;
    open(`${TEACH}/syllabus`);
    expect(await screen.findByText('We meet on Wednesdays.')).toBeDefined();
    expect(screen.queryByRole('button', { name: /syllabus|weeks/i })).toBeNull();
  });
});

describe('reading the syllabus', () => {
  beforeEach(() => {
    abilities = ['notes.own', 'courses.view'];
    course.mayEdit = false;
  });

  it('is first in the list, with the schedule, where only open weeks are links', async () => {
    open(READ);
    await heading('Welcome');
    const [first] = list().getAllByRole('link');
    expect(first!.textContent).toBe('Syllabus');
    fireEvent.click(first!);
    const title = await heading('Syllabus');
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(await screen.findByText('We meet on Wednesdays.')).toBeDefined();
    expect(schedule()).toEqual([
      ['Week 1', 'Welcome', 'December 16'],
      ['Week 2', 'To come', 'December 23'],
    ]);
    const links = within(screen.getByRole('table')).getAllByRole('link');
    expect(links.map((one) => one.getAttribute('href'))).toEqual([`${READ}/weeks/${ONE}`]);
    expect(screen.queryByText(/Made from your weeks/)).toBeNull();
    expect(screen.queryByRole('button', { name: /syllabus/i })).toBeNull();
    // Asked for as a student would.
    expect(requests.some((one) => one.includes('teaching'))).toBe(false);
  });

  it('is shown for the class while no week is open', async () => {
    course.thisWeek = null;
    course.sections = [week({ id: TWO, title: 'Week 2' })];
    open(READ);
    await heading('Syllabus');
    expect(await screen.findByText('We meet on Wednesdays.')).toBeDefined();
  });

  it('is not listed, asked for, or shown while it is not open', async () => {
    course.syllabusOpen = false;
    const router = open(`${READ}/syllabus`);
    await heading('Welcome');
    expect(router.state.location.pathname).toBe(READ);
    expect(list().queryByText('Syllabus')).toBeNull();
    expect(requests).not.toContain(`${API}/syllabus`);
  });
});

describe('seeing the syllabus as a student', () => {
  it('goes there and back', async () => {
    open(`${TEACH}/syllabus`);
    fireEvent.click(await screen.findByRole('link', { name: 'See as a student' }));
    expect(await screen.findByText('This is what students see.')).toBeDefined();
    await heading('Syllabus');
    expect(screen.getByRole('link', { name: 'Back to teaching' }).getAttribute('href')).toBe(
      `${TEACH}/syllabus`,
    );
  });

  it('shows the class while the syllabus is not open', async () => {
    course.syllabusOpen = false;
    open(`${TEACH}/syllabus`);
    const link = await screen.findByRole('link', { name: 'See as a student' });
    expect(link.getAttribute('href')).toBe(`${READ}?preview=1`);
  });
});
