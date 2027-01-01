// Teach: preparing weeks and opening them (docs/specs/010-teach-and-weeks/contracts/pages.md).
// Writing texts is checked in course-text.test.tsx and adding documents in
// course-documents.test.tsx.
import {
  saveCourseSchema,
  thisWeekOf,
  type Ability,
  type Course,
  type CourseSummary,
  type SaveCourse,
  type Section,
} from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const CLASS = id('c');
const YEAR = id('d');
const [ONE, TWO, THREE] = [id('a1'), id('a2'), id('a3')];
const PATH = `/teach/${CLASS}/${YEAR}`;
const API = `/api/courses/${CLASS}/${YEAR}`;

let abilities: Ability[];
let course: Course;
let summaries: CourseSummary[];
let requests: string[];
let saves: { key: string | null; change: SaveCourse }[];
let saveReply: (() => Response) | undefined;

const week = (one: Partial<Section> & { id: string; title: string }): Section => ({
  topic: '',
  date: null,
  open: false,
  items: [],
  ...one,
});

beforeEach(() => {
  abilities = ['notes.own', 'courses.view', 'courses.teach'];
  course = {
    className: 'Foundations',
    yearName: 'Year 1',
    mayEdit: true,
    version: 4,
    thisWeek: ONE,
    syllabusOpen: false,
    sections: [
      week({ id: ONE, title: 'Week 1', topic: 'Welcome', date: '2026-12-16', open: true }),
      week({ id: TWO, title: 'Week 2', topic: 'Praying', date: '2026-12-23' }),
      week({ id: THREE, title: 'Week 3' }),
    ],
  };
  summaries = [
    { classId: CLASS, yearId: YEAR, className: 'Foundations', yearName: 'Year 1', mayEdit: true },
  ];
  requests = [];
  saves = [];
  saveReply = undefined;
  signedIn();
  // jsdom has the dialog element but cannot show one.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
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
      if (init?.method === 'PUT') {
        // Refused here as the service would refuse it.
        const change = saveCourseSchema.parse(JSON.parse(String(init.body)));
        saves.push({ key: new Headers(init.headers).get('idempotency-key'), change });
        if (saveReply) return saveReply();
        const held = course.sections.flatMap((one) => one.items);
        course = {
          ...course,
          ...change,
          version: change.version + 1,
          thisWeek: thisWeekOf(change),
          sections: change.sections.map((one) => ({
            ...one,
            items: one.items.map((item) => ({
              ...held.find((was) => was.id === item.id)!,
              title: item.title,
            })),
          })),
        };
        return json(course);
      }
      requests.push(url.pathname + url.search);
      if (url.pathname === '/api/courses') return json({ courses: summaries });
      if (url.pathname === '/api/classes') return json({ classes: [] });
      if (url.pathname.includes('/sections/')) {
        return json({
          section: course.sections.find((one) => url.pathname.endsWith(one.id)),
          texts: {},
          pictures: {},
        });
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
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
const weeks = () => within(screen.getByRole('list', { name: 'Weeks' }));
const change = () => saves.at(-1)!.change;
const said = (message: string) =>
  waitFor(() => expect(screen.getByRole('status').textContent).toBe(message));
const refuse = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-1' }, status);

describe('/teach', () => {
  it('is linked from the header, and shows each class with how far it has come', async () => {
    summaries[0]!.summary = {
      sections: 6,
      open: 3,
      thisWeek: { id: ONE, title: 'Week 3', topic: 'Learning to listen' },
      next: { id: TWO, title: 'Week 4', topic: '' },
    };
    open('/teach');
    expect(await screen.findByRole('link', { name: 'Teach' })).toBeDefined();
    const card = within((await screen.findAllByRole('listitem'))[0]!);
    expect(card.getByRole('heading', { name: 'Foundations · Year 1' })).toBeDefined();
    expect(card.getByText('3 of 6 weeks open')).toBeDefined();
    expect(card.getByText('Week 3: Learning to listen', { exact: false })).toBeDefined();
    expect(card.getByRole('link', { name: 'Go to class' }).getAttribute('href')).toBe(PATH);
    expect(card.getByRole('link', { name: 'Get Week 4 ready' }).getAttribute('href')).toBe(
      `${PATH}/weeks/${TWO}`,
    );
    expect(requests).toEqual(['/api/courses?teaching=true', '/api/classes?teaching=true']);
  });

  it('says when no week is open, when there are no weeks, and when it was not counted', async () => {
    const uncounted = { ...summaries[0]! };
    const none = { open: 0, thisWeek: null, next: null };
    summaries[0]!.summary = { ...none, sections: 2 };
    summaries.push({ ...summaries[0]!, yearId: ONE, summary: { ...none, sections: 0 } });
    summaries.push({ ...uncounted, yearId: TWO });
    open('/teach');
    expect(await screen.findAllByText('No week is open yet.')).toHaveLength(1);
    expect(
      screen.getAllByText('This class has no weeks yet. Add the first ones to start.'),
    ).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Go to class' })).toHaveLength(3);
  });

  it('says when there are no classes', async () => {
    summaries = [];
    open('/teach');
    expect(await screen.findByText('You have no classes to teach yet.')).toBeDefined();
  });

  it('is not for a student', async () => {
    abilities = ['notes.own', 'courses.view'];
    for (const address of ['/teach', PATH, `${PATH}/weeks/${ONE}`]) {
      open(address);
      expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
      expect(screen.queryByRole('link', { name: 'Teach' })).toBeNull();
      cleanup();
    }
    expect(requests).toEqual([]);
  });
});

describe('a class in Teach', () => {
  it('opens on this week and lists every week as a link, with its state', async () => {
    const router = open(PATH);
    await heading('Welcome');
    expect(router.state.location.pathname).toBe(`${PATH}/weeks/${ONE}`);
    expect(
      weeks()
        .getAllByRole('link')
        .map((one) => one.textContent),
    ).toEqual(['Week 1WelcomeThis week', 'Week 2PrayingNot open · Dec 23', 'Week 3Not open']);
    expect(requests[0]).toBe(`${API}?teaching=true`);
  });

  it('opens on the first week when none is open', async () => {
    course.thisWeek = null;
    course.sections[0]!.open = false;
    const router = open(PATH);
    await heading('Welcome');
    expect(router.state.location.pathname).toBe(`${PATH}/weeks/${ONE}`);
  });

  it('shows it as a student: the week if it is open, or else the class', async () => {
    open(`${PATH}/weeks/${ONE}`);
    await heading('Welcome');
    const link = () => screen.getByRole('link', { name: 'See as a student' }).getAttribute('href');
    expect(link()).toBe(`/courses/${CLASS}/${YEAR}/weeks/${ONE}?preview=1`);
    fireEvent.click(weeks().getByRole('link', { name: /Week 2/ }));
    await heading('Praying');
    expect(link()).toBe(`/courses/${CLASS}/${YEAR}?preview=1`);
  });

  it('shows someone who looks on everything and lets them change nothing', async () => {
    course.mayEdit = false;
    open(`${PATH}/weeks/${TWO}`);
    await heading('Praying');
    expect(screen.getByText('Week 2 is not open.')).toBeDefined();
    // The header's round button alone: the page itself has none.
    const names = screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'));
    expect(names).toEqual(['Your account']);
  });

  it('says when access is refused', async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      if (String(input) === '/config.json') return json(config);
      if (String(input) === '/api/me') return json(me({ abilities }));
      return refuse(403, 'forbidden')();
    });
    open(PATH);
    expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
  });
});

describe('opening and closing a week', () => {
  it('opens one, which makes it this week, and says so', async () => {
    open(`${PATH}/weeks/${TWO}`);
    await heading('Praying');
    expect(
      screen.getByText(/Students see its name, topic, and date only\. Opening it shows them/),
    ).toBeDefined();
    await press('Open Week 2');
    await said('Week 2 is open. It is now this week.');
    expect(change().thisWeek).toBe(TWO);
    expect(change().sections.map((one) => one.open)).toEqual([true, true, false]);
    expect(screen.getByText('Open, and shown as “This week”.')).toBeDefined();
    expect(document.activeElement?.textContent).toContain('Open, and shown as');
    expect(saves[0]!.key).toBeTruthy();
    expect(change().version).toBe(4);
  });

  it('makes an earlier week this week again, and closes one', async () => {
    course.thisWeek = TWO;
    course.sections[1]!.open = true;
    open(`${PATH}/weeks/${ONE}`);
    await press('Make this week');
    await said('Week 1 is now this week.');
    expect(change().thisWeek).toBe(ONE);
    expect(screen.queryByRole('button', { name: 'Make this week' })).toBeNull();

    await press('Close Week 1');
    await said('Week 1 is closed.');
    expect(change().thisWeek).toBeNull();
    expect(change().sections.map((one) => one.open)).toEqual([false, true, false]);
    expect(weeks().getByRole('link', { name: /Week 2.*This week/ })).toBeDefined();
  });
});

describe('changing a week', () => {
  it('renames it, with its topic and date', async () => {
    open(`${PATH}/weeks/${THREE}`);
    await press('Edit name and date');
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: ' Retreat ' } });
    fireEvent.change(screen.getByLabelText('Topic (optional)'), { target: { value: 'Rest' } });
    fireEvent.change(screen.getByLabelText('Date (optional)'), {
      target: { value: '2027-01-06' },
    });
    await press('Save');
    await heading('Rest');
    expect(change().sections[2]).toMatchObject({
      title: 'Retreat',
      topic: 'Rest',
      date: '2027-01-06',
      open: false,
    });
    expect(screen.getByText('Retreat · January 6')).toBeDefined();
    expect(document.activeElement?.textContent).toBe('Edit name and date');
  });

  it('can take the topic and date away, but not the name', async () => {
    open(`${PATH}/weeks/${TWO}`);
    await press('Edit name and date');
    fireEvent.change(await screen.findByLabelText('Topic (optional)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Date (optional)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  ' } });
    fireEvent.submit(screen.getByLabelText('Name').closest('form')!);
    expect(saves).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Week 2' } });
    await press('Save');
    await heading('Week 2');
    expect(change().sections[1]).toMatchObject({ topic: '', date: null });
  });

  it('moves it, as far as the list goes', async () => {
    open(`${PATH}/weeks/${TWO}`);
    await press('Move earlier');
    await waitFor(() => expect(change().sections.map((one) => one.id)).toEqual([TWO, ONE, THREE]));
    const earlier = await screen.findByRole('button', { name: 'Move earlier' });
    await waitFor(() => expect(earlier.getAttribute('aria-disabled')).toBe('true'));
    fireEvent.click(earlier);
    expect(saves).toHaveLength(1);
  });

  it('deletes it after asking, and goes to this week', async () => {
    const router = open(`${PATH}/weeks/${TWO}`);
    vi.mocked(confirm).mockReturnValueOnce(false);
    await press('Delete week');
    expect(confirm).toHaveBeenCalledWith(
      'Delete this week and everything in it? This cannot be undone.',
    );
    expect(saves).toHaveLength(0);

    await press('Delete week');
    const welcome = await heading('Welcome');
    expect(change().sections.map((one) => one.id)).toEqual([ONE, THREE]);
    expect(router.state.location.pathname).toBe(`${PATH}/weeks/${ONE}`);
    await waitFor(() => expect(document.activeElement).toBe(welcome));
  });

  it('says when someone else changed the class, and shows it again', async () => {
    saveReply = refuse(409, 'conflict');
    open(`${PATH}/weeks/${TWO}`);
    await press('Move later');
    expect(
      await screen.findByText('Someone else changed this course. It has been refreshed.'),
    ).toBeDefined();
    await waitFor(() =>
      expect(requests.filter((one) => one === `${API}?teaching=true`)).toHaveLength(2),
    );
  });

  it.each([
    [400, 'too_large'],
    [413, 'payload_too_large'],
  ])('says when the class is too large to save (%i %s)', async (status, code) => {
    saveReply = refuse(status, code);
    open(`${PATH}/weeks/${TWO}`);
    await press('Move later');
    expect(
      await screen.findByText(
        'This class has too many long names to save. Shorten some and try again.',
      ),
    ).toBeDefined();
  });
});

describe('adding weeks', () => {
  const dialog = () => within(screen.getByRole('dialog', { name: 'Add weeks' }));
  const start = async (address: string) => {
    const router = open(address);
    await press('Add weeks');
    return router;
  };
  const submit = () => fireEvent.click(dialog().getByRole('button', { name: 'Add weeks' }));

  it('names them on from the last, dates them a week apart, and leaves them closed', async () => {
    course.sections[2]!.date = '2026-12-30';
    const router = await start(`${PATH}/weeks/${ONE}`);
    const date = dialog().getByLabelText<HTMLInputElement>('Date of the first one (optional)');
    expect(date.value).toBe('2027-01-06');
    fireEvent.change(dialog().getByLabelText('How many weeks'), { target: { value: '2' } });
    expect(
      dialog()
        .getAllByRole('listitem')
        .map((one) => one.textContent),
    ).toEqual(['Week 4 · January 6', 'Week 5 · January 13']);
    submit();
    const first = await heading('Week 4');
    await said('Weeks added.');
    const added = change().sections.slice(3);
    expect(added).toMatchObject([
      { title: 'Week 4', topic: '', date: '2027-01-06', open: false, items: [] },
      { title: 'Week 5', topic: '', date: '2027-01-13', open: false, items: [] },
    ]);
    expect(router.state.location.pathname).toBe(`${PATH}/weeks/${added[0]!.id}`);
    await waitFor(() => expect(document.activeElement).toBe(first));
  });

  it('starts a class that has none, without dates if none is given', async () => {
    course = { ...course, version: 0, thisWeek: null, sections: [] };
    open(PATH);
    expect(
      await screen.findByText('This class has no weeks yet. Add the first ones to start.'),
    ).toBeDefined();
    await press('Add weeks');
    submit();
    await heading('Week 1');
    expect(change()).toMatchObject({ version: 0, sections: [{ title: 'Week 1', date: null }] });
  });

  it('asks for the same weeks again when the first try failed', async () => {
    saveReply = refuse(500, 'internal_error');
    await start(`${PATH}/weeks/${ONE}`);
    submit();
    expect(
      await dialog().findByText('The change was not saved. Try again. Reference: ref-1'),
    ).toBeDefined();
    saveReply = undefined;
    submit();
    await heading('Week 4');
    expect(saves[1]).toEqual(saves[0]);
  });

  it('can be cancelled', async () => {
    await start(`${PATH}/weeks/${ONE}`);
    fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(saves).toHaveLength(0);
  });

  it('stops at 40 weeks', async () => {
    course.sections = Array.from({ length: 39 }, (_, n) =>
      week({ id: n === 0 ? ONE : id(`e${n + 10}`), title: `Week ${n + 1}`, open: n === 0 }),
    );
    await start(`${PATH}/weeks/${ONE}`);
    const count = dialog().getByLabelText<HTMLInputElement>('How many weeks');
    expect(count.max).toBe('1');
    submit();
    expect(await screen.findByText('A class can have at most 40 weeks.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add weeks' })).toBeNull();
  });
  // How often (docs/specs/012-week-cadence/contracts/pages.md).
  const often = () => dialog().getByRole('group', { name: 'How often' });
  const listed = () =>
    dialog()
      .getAllByRole('listitem')
      .map((one) => one.textContent);
  const fill = (count: string, date: string) => {
    fireEvent.change(dialog().getByLabelText('How many weeks'), { target: { value: count } });
    fireEvent.change(dialog().getByLabelText('Date of the first one (optional)'), {
      target: { value: date },
    });
  };

  it('asks how often, between the number and the date, every week first', async () => {
    await start(`${PATH}/weeks/${ONE}`);
    const choices = within(often()).getAllByRole<HTMLInputElement>('radio');
    expect(choices.map((one) => [one.labels?.[0]?.textContent?.trim(), one.checked])).toEqual([
      ['Every week', true],
      ['Every 2 weeks', false],
      ['Every month', false],
    ]);
    const count = dialog().getByLabelText('How many weeks');
    const date = dialog().getByLabelText('Date of the first one (optional)');
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(count, often())).toBe(true);
    expect(follows(often(), date)).toBe(true);
  });

  it.each<[string, string[], string[]]>([
    [
      'Every week',
      ['2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07'],
      ['August 10', 'August 17', 'August 24', 'August 31', 'September 7'],
    ],
    [
      'Every 2 weeks',
      ['2026-08-10', '2026-08-24', '2026-09-07', '2026-09-21', '2026-10-05'],
      ['August 10', 'August 24', 'September 7', 'September 21', 'October 5'],
    ],
    [
      'Every month',
      ['2026-08-10', '2026-09-14', '2026-10-12', '2026-11-09', '2026-12-14'],
      ['August 10', 'September 14', 'October 12', 'November 9', 'December 14'],
    ],
  ])('lists and adds the dates of "%s"', async (choice, dates, shown) => {
    await start(`${PATH}/weeks/${ONE}`);
    fireEvent.click(within(often()).getByRole('radio', { name: choice }));
    fill('5', '2026-08-10');
    expect(listed()).toEqual(shown.map((date, n) => `Week ${n + 4} · ${date}`));
    submit();
    await heading('Week 4');
    expect(
      change()
        .sections.slice(3)
        .map((one) => [one.title, one.date, one.open]),
    ).toEqual(dates.map((date, n) => [`Week ${n + 4}`, date, false]));
  });

  it('adds weeks with no date, whatever the choice, when none is given', async () => {
    await start(`${PATH}/weeks/${ONE}`);
    fireEvent.click(within(often()).getByRole('radio', { name: 'Every month' }));
    fill('2', '');
    expect(listed()).toEqual(['Week 4', 'Week 5']);
    submit();
    await heading('Week 4');
    expect(
      change()
        .sections.slice(3)
        .map((one) => one.date),
    ).toEqual([null, null]);
  });
});

describe('a class that remembers how often it meets', () => {
  const dialog = () => within(screen.getByRole('dialog', { name: 'Add weeks' }));
  const choice = (name: string) =>
    within(dialog().getByRole('group', { name: 'How often' })).getByRole<HTMLInputElement>(
      'radio',
      { name },
    );
  const date = () => dialog().getByLabelText<HTMLInputElement>('Date of the first one (optional)');

  it('starts with the class’s frequency and the date after its last dated week', async () => {
    course.every = '2-weeks';
    open(`${PATH}/weeks/${ONE}`);
    await press('Add weeks');
    expect(choice('Every 2 weeks').checked).toBe(true);
    expect(date().value).toBe('2027-01-06');
  });

  it('offers the date of each choice, until the date is changed by hand', async () => {
    open(`${PATH}/weeks/${ONE}`);
    await press('Add weeks');
    expect(date().value).toBe('2026-12-30');
    fireEvent.click(choice('Every 2 weeks'));
    expect(date().value).toBe('2027-01-06');
    // December 23 is the fourth Wednesday.
    fireEvent.click(choice('Every month'));
    expect(date().value).toBe('2027-01-27');
    fireEvent.change(date(), { target: { value: '2027-02-01' } });
    fireEvent.click(choice('Every week'));
    expect(date().value).toBe('2027-02-01');
  });

  it('is saved in the same change as the weeks it was used for', async () => {
    open(`${PATH}/weeks/${ONE}`);
    await press('Add weeks');
    fireEvent.click(choice('Every month'));
    fireEvent.click(dialog().getByRole('button', { name: 'Add weeks' }));
    await heading('Week 4');
    expect(saves).toHaveLength(1);
    expect(change()).toMatchObject({
      every: 'month',
      sections: [{}, {}, {}, { date: '2027-01-27' }],
    });
    await press('Add weeks');
    expect(choice('Every month').checked).toBe(true);
  });

  it('is not changed by cancelling', async () => {
    course.every = '2-weeks';
    open(`${PATH}/weeks/${ONE}`);
    await press('Add weeks');
    fireEvent.click(choice('Every month'));
    fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(saves).toHaveLength(0);
    await press('Add weeks');
    expect(choice('Every 2 weeks').checked).toBe(true);
    expect(date().value).toBe('2027-01-06');
  });

  it('is not sent by any other change', async () => {
    course.every = '2-weeks';
    open(`${PATH}/weeks/${TWO}`);
    await heading('Praying');
    await press('Open Week 2');
    await said('Week 2 is open. It is now this week.');
    expect(change()).not.toHaveProperty('every');
  });
});
