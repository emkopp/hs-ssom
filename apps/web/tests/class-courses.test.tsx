// Courses and Teach from built classes (docs/specs/024-class-builder, US2.3, US2.4, US3.1): the
// same pages as for a program and year level, at /classes and /teach/classes.
import {
  saveCourseSchema,
  type Ability,
  type BuiltCourse,
  type ClassListing,
  type SaveCourse,
} from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const [CLASS, OTHER] = [id('c1'), id('c2')];
const [ONE, TWO, TEXT] = [id('a1'), id('a2'), id('b1')];
const API = `/api/classes/${CLASS}`;

let abilities: Ability[];
let listing: ClassListing['classes'];
let course: BuiltCourse;
let requests: string[];
let saves: SaveCourse[];

const names = { programName: 'AA', yearName: 'Year 1', termName: 'Fall 2027' };

beforeEach(() => {
  abilities = ['notes.own', 'courses.view', 'courses.teach'];
  listing = [
    {
      id: CLASS,
      ...names,
      title: 'Liturgy',
      closed: false,
      mayEdit: true,
      summary: {
        sections: 2,
        open: 1,
        thisWeek: { id: ONE, title: 'Week 1', topic: 'Welcome' },
        next: { id: TWO, title: 'Week 2', topic: '' },
      },
    },
  ];
  course = {
    className: 'AA',
    yearName: 'Year 1',
    termName: 'Fall 2027',
    title: 'Liturgy',
    closed: false,
    description: 'What we read',
    notes: 'The key is at the desk.',
    mayEdit: true,
    version: 3,
    thisWeek: ONE,
    syllabusOpen: false,
    sections: [
      {
        id: ONE,
        title: 'Week 1',
        topic: 'Welcome',
        date: null,
        open: true,
        items: [{ id: TEXT, kind: 'text', title: 'Before class' }],
      },
      { id: TWO, title: 'Week 2', topic: '', date: null, open: false, items: [] },
    ],
  };
  requests = [];
  saves = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      requests.push(url.pathname + url.search);
      if (init?.method === 'PUT') {
        const change = saveCourseSchema.parse(JSON.parse(String(init.body)));
        saves.push(change);
        course = { ...course, version: course.version + 1 };
        return json(course);
      }
      if (url.pathname === '/api/courses') return json({ courses: [] });
      if (url.pathname === '/api/classes') return json({ classes: listing });
      if (url.pathname.startsWith(`${API}/sections/`)) {
        const section = course.sections.find((one) => url.pathname.endsWith(one.id));
        const content = [{ type: 'paragraph', content: [{ type: 'text', text: 'Come rested.' }] }];
        const texts = { [TEXT]: { version: 1, body: { type: 'doc', content } } };
        return json({ section, texts: section?.id === ONE ? texts : {}, pictures: {} });
      }
      if (url.pathname === API) {
        // As the service answers: notes only while teaching.
        const { notes, ...shown } = course;
        return json(url.searchParams.has('teaching') ? { ...shown, notes } : shown);
      }
      return json({ error: { code: 'not_found', message: 'No.' }, correlationId: 'x' }, 404);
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
const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

describe('/courses with built classes', () => {
  it('lists each by its title and line, and says when one is closed', async () => {
    listing.push({ id: OTHER, ...names, groupName: 'B', closed: true, mayEdit: false });
    open('/courses');
    const link = await screen.findByRole('link', { name: 'Liturgy' });
    expect(link.getAttribute('href')).toBe(`/classes/${CLASS}`);
    expect(screen.getByText('AA · Year 1 · Fall 2027')).toBeTruthy();
    expect(href('AA · Year 1 · Fall 2027 · B')).toBe(`/classes/${OTHER}`);
    expect(screen.getByText('Closed')).toBeTruthy();
    expect(requests).toContain('/api/classes');
  });
});

describe('a built class, for reading', () => {
  it('shows its name, description, and this week, without notes', async () => {
    open(`/classes/${CLASS}`);
    await heading('Welcome');
    expect(screen.getByText('Liturgy')).toBeTruthy();
    expect(screen.getByText('AA · Year 1 · Fall 2027')).toBeTruthy();
    expect(screen.getByText('What we read')).toBeTruthy();
    expect(await screen.findByText('Come rested.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Notes' })).toBeNull();
    expect(screen.queryByText('The key is at the desk.')).toBeNull();
    expect(requests).toContain(API);
    // The header marks Courses, as on the pages of a program and year level.
    const pages = within(screen.getByRole('navigation', { name: 'Your pages' }));
    expect(pages.getByRole('link', { name: 'Courses' }).getAttribute('aria-current')).toBe('page');
  });

  it('goes back to Teach at the same week from "See as a student"', async () => {
    open(`/classes/${CLASS}/weeks/${ONE}?preview=1`);
    await heading('Welcome');
    expect(href('Back to teaching')).toBe(`/teach/classes/${CLASS}/weeks/${ONE}`);
  });

  it('leads an address with a week that is not there to the class', async () => {
    const router = open(`/classes/${CLASS}/weeks/${id('ff')}`);
    await heading('Welcome');
    expect(router.state.location.pathname).toBe(`/classes/${CLASS}`);
  });
});

describe('/teach with built classes', () => {
  it('lists only the classes the service says the teacher may teach', async () => {
    open('/teach');
    const card = await screen.findByRole('heading', { level: 2, name: 'Liturgy' });
    expect(card).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Go to class' })).toHaveLength(1);
    expect(href('Go to class')).toBe(`/teach/classes/${CLASS}`);
    expect(href('Get Week 2 ready')).toBe(`/teach/classes/${CLASS}/weeks/${TWO}`);
    // The list that says which classes those are is the teaching one.
    expect(requests).toContain('/api/classes?teaching=true');
    expect(requests).not.toContain('/api/classes');
  });

  it('says that a closed class is closed, and offers nothing that changes it', async () => {
    listing[0] = { ...listing[0]!, closed: true, mayEdit: false };
    open('/teach');
    await screen.findByRole('heading', { level: 2, name: 'Liturgy' });
    expect(screen.getByText('Closed')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Get Week 2 ready' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to class' })).toBeTruthy();
  });

  it('keeps the way to the next week for an administrator in a closed class', async () => {
    listing[0] = { ...listing[0]!, closed: true };
    open('/teach');
    expect(await screen.findByRole('link', { name: 'Get Week 2 ready' })).toBeTruthy();
  });
});

describe('teaching a built class', () => {
  const page = `/teach/classes/${CLASS}/weeks/${ONE}`;

  it('shows the notes, and saves to the class', async () => {
    open(page);
    await heading('Welcome');
    const notes = within(screen.getByRole('region', { name: 'Notes' }));
    expect(notes.getByText('The key is at the desk.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See as a student' }).getAttribute('href')).toBe(
      `/classes/${CLASS}/weeks/${ONE}?preview=1`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close Week 1' }));
    await vi.waitFor(() => expect(saves).toHaveLength(1));
    expect(requests).toContain(`${API}?teaching=true`);
    expect(saves[0]?.version).toBe(3);
    // The reply, with its class's fields, is read: nothing failed.
    expect(await screen.findByText('Week 1 is closed.')).toBeTruthy();
  });

  it('has no controls that change a closed class', async () => {
    course = { ...course, closed: true, mayEdit: false };
    open(page);
    await heading('Welcome');
    expect(screen.getByText('Closed')).toBeTruthy();
    expect(await screen.findByText('Come rested.')).toBeTruthy();
    for (const name of ['Close Week 1', 'Delete week', 'Add weeks', 'Move later']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('button', { name: /Rename|Edit|Add a/ })).toBeNull();
  });

  it('says that the class has no weeks, without asking a teacher of a closed one to add any', async () => {
    course = { ...course, closed: true, mayEdit: false, sections: [], thisWeek: null };
    const router = open(`/teach/classes/${CLASS}`);
    expect(await screen.findByText('This class has no weeks yet.')).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/teach/classes/${CLASS}/syllabus`);
  });
});
