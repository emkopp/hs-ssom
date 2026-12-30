// Reading a class: the course list, this week first, and moving between open weeks
// (docs/specs/010-teach-and-weeks/contracts/pages.md).
import type { Ability, Course, Section } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const CLASS = id('c');
const YEAR = id('d');
const [ONE, TWO, THREE] = [id('a1'), id('a2'), id('a3')];
const [TEXT, FILE] = [id('b1'), id('b2')];
const PATH = `/courses/${CLASS}/${YEAR}`;
const API = `/api/courses/${CLASS}/${YEAR}`;

let abilities: Ability[];
let course: Course;
let requests: string[];
let weekReply: (() => Response) | undefined;

const week = (one: Partial<Section> & { id: string; title: string }): Section => ({
  topic: '',
  date: null,
  open: true,
  items: [],
  ...one,
});

beforeEach(() => {
  abilities = ['notes.own', 'courses.view'];
  course = {
    className: 'Foundations',
    yearName: 'Year 1',
    mayEdit: false,
    version: 4,
    thisWeek: TWO,
    syllabusOpen: false,
    sections: [
      week({ id: ONE, title: 'Week 1', topic: 'Welcome' }),
      week({
        id: TWO,
        title: 'Week 2',
        topic: 'Learning to listen',
        date: '2026-12-16',
        items: [
          { id: TEXT, kind: 'text', title: 'Before class' },
          { id: FILE, kind: 'document', title: 'Journal', fileType: 'pdf', size: 215_000 },
        ],
      }),
      // As the service gives it to a reader: its name and date, and nothing in it.
      week({ id: THREE, title: 'Week 3', topic: 'Serving', date: '2026-12-23', open: false }),
    ],
  };
  requests = [];
  weekReply = undefined;
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      requests.push(url.pathname + url.search);
      if (url.pathname === '/api/courses') {
        const { className, yearName, mayEdit } = course;
        return json({
          courses: [{ classId: CLASS, yearId: YEAR, className, yearName, mayEdit }],
        });
      }
      if (url.pathname.includes('/sections/')) {
        if (weekReply) return weekReply();
        const section = course.sections.find((one) => url.pathname.endsWith(one.id))!;
        const content = [{ type: 'paragraph', content: [{ type: 'text', text: 'Come rested.' }] }];
        const texts = { [TEXT]: { version: 1, body: { type: 'doc', content } } };
        return json({ section, texts: section.id === TWO ? texts : {}, pictures: {} });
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
  render(<App router={router} queryClient={createQueryClient()} />);
  return router;
}

const heading = (name: string) => screen.findByRole('heading', { name, level: 1 });
const weeks = () => within(screen.getByRole('list', { name: 'Weeks' }));
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-1' }, status);

describe('/courses', () => {
  it('is linked from the header and lists the courses', async () => {
    open('/courses');
    expect(await screen.findByRole('link', { name: 'Courses' })).toBeDefined();
    const link = await screen.findByRole('link', { name: 'Foundations · Year 1' });
    expect(link.getAttribute('href')).toBe(PATH);
    expect(screen.queryByRole('link', { name: 'Teach' })).toBeNull();
  });

  it('is not offered to a guest', async () => {
    abilities = ['notes.own'];
    open('/courses');
    expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Courses' })).toBeNull();
  });
});

describe('a class', () => {
  it('opens on this week, with its texts in full and its documents', async () => {
    open(PATH);
    await heading('Learning to listen');
    expect(screen.getByText('Week 2 · December 16')).toBeDefined();
    const text = within(await screen.findByRole('region', { name: 'Before class' }));
    expect(text.getByText('Come rested.')).toBeDefined();
    const document = screen.getByRole('link', { name: 'Journal' });
    expect(document.getAttribute('href')).toBe(`${PATH}/items/${FILE}`);
    expect(screen.getByText('PDF · 210 KB')).toBeDefined();
  });

  it('lists the weeks, and only an open one is a link', async () => {
    open(PATH);
    await heading('Learning to listen');
    const links = weeks().getAllByRole('link');
    expect(links.map((one) => one.textContent)).toEqual([
      'Week 1Welcome',
      'Week 2Learning to listenThis week',
    ]);
    expect(links.map((one) => one.getAttribute('aria-current'))).toEqual([null, 'page']);
    expect(weeks().getByText('Week 3')).toBeDefined();
    expect(weeks().getByText('Not open yet · Dec 23')).toBeDefined();
  });

  it('moves between open weeks, and the keyboard moves to the new heading', async () => {
    const router = open(PATH);
    await heading('Learning to listen');
    fireEvent.click(await screen.findByRole('link', { name: '← Week 1: Welcome' }));
    const welcome = await heading('Welcome');
    expect(router.state.location.pathname).toBe(`${PATH}/weeks/${ONE}`);
    await waitFor(() => expect(document.activeElement).toBe(welcome));
    expect(await screen.findByText('Nothing has been added to this week yet.')).toBeDefined();

    fireEvent.click(screen.getByRole('link', { name: 'Week 2: Learning to listen →' }));
    await heading('Learning to listen');
    // Week 3 is not open, so nothing leads to it.
    expect(screen.queryByRole('link', { name: /Week 3/ })).toBeNull();
  });

  it('folds the list of weeks away, for a narrow screen', async () => {
    open(PATH);
    await heading('Learning to listen');
    // Hidden by the style file here, because the test page counts as a wide one.
    const fold = screen.getByText('Show').closest('button')!;
    expect(fold.textContent).toBe('Week 2 Show');
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
  });

  it('says so at the address of a week that is not open, and asks for nothing in it', async () => {
    open(`${PATH}/weeks/${THREE}`);
    await heading('Serving');
    expect(screen.getByText('This week is not open yet.')).toBeDefined();
    expect(weeks().getAllByRole('link')).toHaveLength(2);
    expect(requests.some((one) => one.includes('/sections/'))).toBe(false);
  });

  it('says so when the week was closed meanwhile', async () => {
    weekReply = () => refusal(404, 'not_found');
    open(PATH);
    expect(await screen.findByText('This week is not open yet.')).toBeDefined();
  });

  it('goes to this week from the address of a week or an item that is not there', async () => {
    for (const address of [`${PATH}/weeks/${id('ff')}`, `${PATH}/items/${id('ff')}`]) {
      const router = open(address);
      await heading('Learning to listen');
      expect(router.state.location.pathname).toBe(PATH);
      cleanup();
    }
  });

  it('says when no week is open, and when there are no weeks', async () => {
    course.thisWeek = null;
    course.sections = [week({ id: THREE, title: 'Week 3', open: false })];
    open(PATH);
    await heading('This class has not started yet');
    expect(screen.getByText('Your teacher has not opened a week.')).toBeDefined();
    expect(weeks().getByText('Week 3')).toBeDefined();
    cleanup();

    course.sections = [];
    open(PATH);
    await heading('This class has not started yet');
    expect(screen.queryByRole('navigation', { name: 'Class' })).toBeNull();
  });

  it('says when access is refused, and when it cannot be loaded', async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (String(input) === '/config.json') return json(config);
      if (String(input) === '/api/me') return json(me({ abilities }));
      return refusal(403, 'forbidden');
    });
    open(PATH);
    expect(
      await screen.findByText('You do not have access to this page.', {}, { timeout: 10_000 }),
    ).toBeDefined();
  }, 15_000);

  it('has nothing to change for anyone, and never asks for what is not open', async () => {
    abilities = ['notes.own', 'courses.view', 'courses.teach', 'admin.view'];
    course.mayEdit = true;
    open(PATH);
    await screen.findByRole('region', { name: 'Before class' });
    // The header's round button alone: the page itself has none.
    const names = screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'));
    expect(names).toEqual(['Your account']);
    expect(screen.queryByText('This is what students see.')).toBeNull();
    expect(requests).toEqual([API, `${API}/sections/${TWO}`]);
  });
});

describe('seeing a class as a student', () => {
  it('says so to a teacher on every page, with the way back', async () => {
    abilities = ['notes.own', 'courses.view', 'courses.teach'];
    const router = open(`${PATH}/weeks/${TWO}?preview=1`);
    await heading('Learning to listen');
    expect(screen.getByText('This is what students see.')).toBeDefined();
    const back = () => screen.getByRole('link', { name: 'Back to teaching' }).getAttribute('href');
    expect(back()).toBe(`/teach/${CLASS}/${YEAR}/weeks/${TWO}`);

    fireEvent.click(await screen.findByRole('link', { name: '← Week 1: Welcome' }));
    await heading('Welcome');
    expect(router.state.location.search).toEqual({ preview: 1 });
    expect(back()).toBe(`/teach/${CLASS}/${YEAR}/weeks/${ONE}`);
    // It is exactly what a student is served.
    expect(requests.every((one) => !one.includes('teaching'))).toBe(true);
  });

  it('means nothing to a student', async () => {
    open(`${PATH}?preview=1`);
    await heading('Learning to listen');
    expect(screen.queryByText('This is what students see.')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Back to teaching' })).toBeNull();
  });
});
