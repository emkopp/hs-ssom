// The course list and a course's sections (specs/005-course-management/contracts).
import type { Ability, Course } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const ONE = '019a0000-0000-4000-8000-0000000000a1';
const TWO = '019a0000-0000-4000-8000-0000000000a2';
const PATH = `/courses/${CLASS}/${YEAR}`;

let abilities: Ability[];
let course: Course;
let saves: { key: string | null; body: { version: number; sections: { title: string }[] } }[];
let saveReply: (() => Response) | undefined;

const section = (id: string, title: string) => ({ id, title, items: [] });

beforeEach(() => {
  abilities = ['notes.own', 'courses.view'];
  course = {
    className: '2026-27',
    yearName: 'First year',
    mayEdit: true,
    version: 4,
    sections: [section(ONE, 'Weeks 1 and 2'), section(TWO, 'Weeks 3 and 4')],
  };
  saves = [];
  saveReply = undefined;
  signedIn();
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      if (url.pathname === '/api/courses') {
        const { className, yearName, mayEdit } = course;
        return json({
          courses: [{ classId: CLASS, yearId: YEAR, className, yearName, mayEdit }],
        });
      }
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as (typeof saves)[number]['body'];
        saves.push({ key: new Headers(init.headers).get('idempotency-key'), body });
        if (saveReply) return saveReply();
        course = {
          ...course,
          ...(body as unknown as Pick<Course, 'sections'>),
          version: body.version + 1,
        };
        return json(course);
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
}

const button = (name: string) => screen.findByRole('button', { name });
/** The part of the page for one section. */
const part = async (title: string) => within(await screen.findByRole('region', { name: title }));
const titles = () => saves.at(-1)?.body.sections.map((one) => one.title);

describe('/courses', () => {
  it('is linked from the header and lists the courses', async () => {
    open('/courses');
    expect(await screen.findByRole('link', { name: 'Courses' })).toBeDefined();
    const link = await screen.findByRole('link', { name: '2026-27 · First year' });
    expect(link.getAttribute('href')).toBe(PATH);
  });

  it('is not offered to a guest', async () => {
    abilities = ['notes.own'];
    open('/courses');
    expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Courses' })).toBeNull();
  });
});

describe('a course', () => {
  it('shows a student the sections with nothing to change', async () => {
    course.mayEdit = false;
    open(PATH);
    expect(await screen.findByRole('heading', { name: 'Weeks 1 and 2' })).toBeDefined();
    expect(screen.getAllByText('This section is empty.')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('adds a section', async () => {
    open(PATH);
    fireEvent.change(await screen.findByLabelText('Add a section'), {
      target: { value: ' Weeks 5 and 6 ' },
    });
    fireEvent.click(await button('Add'));
    await screen.findByRole('heading', { name: 'Weeks 5 and 6' });
    expect(titles()).toEqual(['Weeks 1 and 2', 'Weeks 3 and 4', 'Weeks 5 and 6']);
    expect(saves[0]?.body.version).toBe(4);
    expect(saves[0]?.key).toBeTruthy();
  });

  it('renames, reorders, and deletes', async () => {
    open(PATH);
    fireEvent.click((await part('Weeks 1 and 2')).getByRole('button', { name: 'Rename' }));
    fireEvent.change(await screen.findByLabelText('Section name'), {
      target: { value: 'Start' },
    });
    fireEvent.click(await button('Save'));
    await screen.findByRole('heading', { name: 'Start' });

    fireEvent.click((await part('Start')).getByRole('button', { name: 'Move down' }));
    await vi.waitFor(() => expect(titles()).toEqual(['Weeks 3 and 4', 'Start']));

    await vi.waitFor(async () =>
      expect(
        (await part('Start')).getByRole('button', { name: 'Delete' }).hasAttribute('disabled'),
      ).toBe(false),
    );
    fireEvent.click((await part('Start')).getByRole('button', { name: 'Delete' }));
    await vi.waitFor(() => expect(titles()).toEqual(['Weeks 3 and 4']));
    expect(confirm).toHaveBeenCalledWith(
      'Delete this section and everything in it? This cannot be undone.',
    );
  });

  it('keeps a section when the deletion is not confirmed', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => false),
    );
    open(PATH);
    fireEvent.click((await part('Weeks 1 and 2')).getByRole('button', { name: 'Delete' }));
    expect(saves).toHaveLength(0);
  });

  it('says when someone else changed it, and shows it again', async () => {
    saveReply = () =>
      json({ error: { code: 'conflict', message: 'No.' }, correlationId: 'ref-1' }, 409);
    open(PATH);
    fireEvent.click((await part('Weeks 1 and 2')).getByRole('button', { name: 'Move down' }));
    expect(
      await screen.findByText('Someone else changed this course. It has been refreshed.'),
    ).toBeDefined();
  });

  it('says when there are 25 sections already', async () => {
    course.sections = Array.from({ length: 25 }, (_, n) =>
      section(`019a0000-0000-4000-8000-${String(n).padStart(12, '0')}`, `Part ${n}`),
    );
    open(PATH);
    expect(await screen.findByText('A course can have at most 25 sections.')).toBeDefined();
    expect(screen.queryByLabelText('Add a section')).toBeNull();
  });
});
