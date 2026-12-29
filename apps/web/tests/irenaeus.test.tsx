// The Irenaeus page (docs/specs/017-irenaeus/contracts/page.md, and the page address, "Read it
// all", and the two links of spec 019). The browser tests cover the pointer, the real security
// headers, and narrow screens.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterContextProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IrenaeusPage from '../src/features/fast-tracks/irenaeus/irenaeus-page.tsx';
import { ROMAN } from '../src/features/fast-tracks/irenaeus/passage.ts';
import { search } from '../src/features/fast-tracks/irenaeus/search.ts';
import { ProgressProvider } from '../src/features/fast-tracks/progress/context.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { STOPS, topicOf } from '../src/features/fast-tracks/irenaeus/study.ts';
import { SUBTITLES } from '../src/features/fast-tracks/irenaeus/subtitles.ts';
import { BOOKS, RAW_BOOKS } from './irenaeus-books.ts';
import { pressLoadAgain } from './support.ts';

/** The books asked for, in order. */
let asked: number[] = [];
/** Who reads, as the route would know it from the sign-in. */
let account = 'reader-1';
let supportView = false;
/** What a book answers: by default at once, with the book. */
let answer: (book: number) => Promise<Response>;
const bookResponse = (book: number) => new Response(RAW_BOOKS[book - 1]!);

beforeEach(() => {
  asked = [];
  answer = (book) => Promise.resolve(bookResponse(book));
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input) => {
      const book = Number(/book-(\d)/.exec(String(input))![1]);
      asked.push(book);
      return answer(book);
    }),
  );
});

afterEach(() => {
  account = 'reader-1';
  supportView = false;
  vi.restoreAllMocks();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Holds a book back until it is let through. */
function held(book: number) {
  let release = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  const before = answer;
  answer = (one) => (one === book ? waiting.then(() => bookResponse(one)) : before(one));
  return () => release();
}

/** The page's own address, and the history of the last page opened. */
const PATH = '/fast-tracks/irenaeus';
let visit = createMemoryHistory({ initialEntries: [PATH] });

const open = (hash = '') => {
  visit = createMemoryHistory({ initialEntries: [`${PATH}${hash}`] });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      {/* Draws at once, with no route to load first. */}
      <RouterContextProvider router={createAppRouter(visit)}>
        <ProgressProvider account={account} track="irenaeus" support={supportView}>
          <IrenaeusPage />
        </ProgressProvider>
      </RouterContextProvider>
    </QueryClientProvider>,
  );
};

const LOADED = { timeout: 5000 };
const chapterBar = () => within(screen.getByRole('navigation', { name: /^Chapters in Book/ }));
/** An entry of the chapter bar, by the start of its name. */
const entry = (name: RegExp) => chapterBar().getByRole('button', { name });
/** The words of the entries that show, in the row or the list. */
const entries = () =>
  [...document.querySelectorAll('.ir-entry')].map((one) =>
    one.textContent.replace(/\s+/g, ' ').trim(),
  );
const markedStops = () => document.querySelectorAll('.ir-stop[aria-current]');
const stop = (n: number) =>
  screen.getByRole('button', { name: `Stop ${n}: ${topicOf(STOPS[n - 1]!.topic).name}` });
const chapterHeading = (name: RegExp) => screen.getByRole('heading', { level: 2, name });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const passage = (id: string) => document.getElementById(`v-${id}`);
const arrived = (id: string) => vi.waitFor(() => expect(passage(id)).toBeTruthy(), LOADED);
const type = (query: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search all five books' }), {
    target: { value: query },
  });
const says = (words: string) => screen.findByText(words, {}, LOADED);
const partbar = () => within(screen.getByRole('navigation', { name: 'Parts' }));
const pressedBooks = () =>
  partbar()
    .queryAllByRole('button', { pressed: true })
    .map((button) => button.textContent);
/** A book button, 1 to 5, in either way of reading. */
const pressBook = (n: number) =>
  fireEvent.click(partbar().getAllByRole('button')[n - 1] as HTMLElement);
const hash = () => visit.location.hash;
const steps = () => visit.length;
const back = () => act(() => visit.back());
const forward = () => act(() => visit.forward());
const focused = () => document.activeElement;

describe('the page', () => {
  it('starts with "Start here", one main heading, and no skipped level', async () => {
    open();
    await arrived('1-8-1');
    const levels = screen.getAllByRole('heading').map((one) => Number(one.tagName.slice(1)));
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Irenaeus: Against Heresies',
    );
    levels.forEach((level, index) => expect(level - (levels[index - 1] ?? 0)).toBeLessThan(2));
    expect(screen.getAllByRole('heading', { level: 2 })[0]?.textContent).toBe(
      'Who was Irenaeus, and when?',
    );
    expect(document.activeElement).toBe(document.body);
    press('Begin the walk');
    expect(document.activeElement).toBe(chapterHeading(/^Five books, five peaks$/));
  });

  it('asks for Book I only, and shows its chapter and topic', async () => {
    open();
    expect(screen.getByRole('heading', { level: 3, name: 'The king and the fox' })).toBeTruthy();
    expect(screen.getByText('Loading Book I…')).toBeTruthy();
    await arrived('1-8-1');
    expect(asked).toEqual([1]);
    expect(chapterHeading(/^Book I, chapter 8 /)).toBeTruthy();
    expect(stop(1).getAttribute('aria-current')).toBe('step');
    expect(document.querySelectorAll('.ir-stop')).toHaveLength(9);
    expect(passage('1-8-1')?.querySelector('strong')?.textContent).toBe(
      'a beautiful image of a king',
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Scripture in this chapter' }));
    expect(screen.getByRole('button', { name: 'Back to chapter 7' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'On to chapter 9' })).toBeTruthy();
  });

  it('moves to a stop on a click, at once, with the focus on its heading', async () => {
    open();
    await arrived('1-8-1');
    const release = held(3);
    fireEvent.click(stop(5));
    const heading = chapterHeading(/^Book III, chapter 18$/);
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText('Loading Book III…').getAttribute('role')).toBe('status');
    expect(screen.getByRole('heading', { level: 3, name: 'Christ sums up all things' }));
    expect(pressedBooks()).toEqual(['Book IIIThe apostles’ witness']);
    release();
    await arrived('3-18-7');
    expect(document.activeElement).toBe(heading);
    expect(heading.textContent).not.toBe('Book III, chapter 18 ');
  });

  it.each(['Enter', ' '])('moves to a stop with the %j key', async (key) => {
    open();
    fireEvent.keyDown(stop(3), { key });
    expect(document.activeElement).toBe(chapterHeading(/^Book II, chapter 1/));
    fireEvent.keyDown(stop(4), { key: 'a' });
    expect(chapterHeading(/^Book II, chapter 1/)).toBeTruthy();
    await arrived('2-1-1');
  });

  it('goes On and Back chapter by chapter, with the topic only where there is one', async () => {
    open();
    await arrived('1-8-1');
    press('On to chapter 9');
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 9 /));
    expect(entry(/^Chapter 9 /).getAttribute('aria-current')).toBe('true');
    expect(markedStops()).toHaveLength(0);
    expect(document.querySelector('.ir-side')).toBeNull();
    expect(screen.queryByRole('heading', { level: 3, name: 'The king and the fox' })).toBeNull();
    press('On to chapter 10');
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 10 /));
    expect(stop(2).getAttribute('aria-current')).toBe('step');
    expect(screen.getByRole('heading', { level: 3, name: topicOf('one-faith').name }));
    for (const words of ['Back to chapter 9', 'Back to chapter 8', 'Back to chapter 7']) {
      press(words);
    }
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 7 /));
  });

  it('crosses from book to book, and ends at both ends of the work', async () => {
    open();
    press(/^Chapter 8 /);
    press('Later chapters');
    press('Later chapters');
    press('Later chapters');
    press('Later chapters');
    press(/^Chapter 31 /);
    press('On to Book II, preface');
    expect(document.activeElement).toBe(chapterHeading(/^Book II Preface$/));
    expect(pressedBooks()).toEqual(['Book IIAnswering them by reason']);
    expect(chapterBar().getByText('Chapters in Book II')).toBeTruthy();
    press('Back to Book I, chapter 31');
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 31/));
    press('Earlier chapters');
    press('Earlier chapters');
    press('Earlier chapters');
    press('Earlier chapters');
    press('Earlier chapters');
    press(/^Preface /);
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
    press('On to chapter 1');
    press('Back to the preface');
    expect(document.activeElement).toBe(chapterHeading(/^Book I Preface$/));
    fireEvent.click(stop(9));
    expect(screen.queryByRole('button', { name: /^On to/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to chapter 35' })).toBeTruthy();
    await arrived('5-36-3');
  });

  it('opens a book at its first stop, and shows a topic that has no stop', async () => {
    open();
    for (const [book, chapter] of [
      [/^Book II\s*Answering/, /^Book II, chapter 1/],
      [/^Book III\s*The apostles/, /^Book III, chapter 1/],
      [/^Book IV\s*The Lord/, /^Book IV, chapter 15/],
      [/^Book V\s*Resurrection/, /^Book V, chapter 2/],
      [/^Book I\s*Exposing/, /^Book I, chapter 8/],
    ] as const) {
      press(book);
      expect(document.activeElement).toBe(chapterHeading(chapter));
    }
    press(/^Book III\s*The apostles/);
    press(/^All 25 chapters$/);
    press(/^Chapter 11 /);
    expect(screen.getByRole('heading', { level: 3, name: 'Four Gospels' })).toBeTruthy();
    expect(entry(/^Chapter 11 /).textContent).not.toContain('Stop');
    expect(markedStops()).toHaveLength(0);
    await arrived('3-11-8');
  });

  it('shows what was chosen last, whatever arrives first', async () => {
    open();
    await arrived('1-8-1');
    const release = held(4);
    fireEvent.click(stop(6));
    fireEvent.click(stop(3));
    await arrived('2-1-1');
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(passage('4-15-1')).toBeNull();
    expect(chapterHeading(/^Book II, chapter 1/)).toBeTruthy();
    // A book that has arrived is not asked for again.
    fireEvent.click(stop(6));
    fireEvent.click(stop(1));
    fireEvent.click(stop(6));
    await arrived('4-15-1');
    expect(asked).toEqual([1, 4, 2]);
  });

  it('says when a book fails, and Try again asks for it again', async () => {
    answer = () => Promise.resolve(new Response('', { status: 500 }));
    open();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Book I could not be loaded. If trying again does not help, load the page again.',
    );
    pressLoadAgain();
    expect(screen.getByRole('heading', { level: 3, name: 'The king and the fox' })).toBeTruthy();
    answer = (book) => Promise.resolve(bookResponse(book));
    press('Try again');
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 8/));
    await arrived('1-8-1');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(asked).toEqual([1, 1]);
  });
});

describe('notes', () => {
  it('has a button for every edition note and Bible note of all five books', async () => {
    open();
    press('Read it all');
    for (const book of BOOKS) {
      pressBook(book.n);
      const last = book.chapters.at(-1)!;
      await arrived(`${book.n}-${last.n}-${last.s.at(-1)!.n}`);
      const names = new Set(
        [...document.querySelectorAll('.ir-fn')].map((one) => one.getAttribute('aria-label')),
      );
      const expected = [
        ...Object.keys(book.notes).map((n) => `Note ${n}`),
        ...Object.keys(book.refs).map((n) => `Bible reference ${n}`),
      ];
      expect([...names].sort()).toEqual(expected.sort());
    }
  }, 60_000);

  it('opens a note, and gives the focus back on Escape and on Close', async () => {
    open();
    await arrived('1-8-1');
    const button = passage('1-8-1')!.querySelector<HTMLButtonElement>('.ir-fn')!;
    fireEvent.click(button);
    const box = screen.getByRole('dialog');
    expect(document.activeElement).toBe(within(box).getByRole('heading', { level: 2 }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    press('Close');
    expect(document.activeElement).toBe(button);
  });

  it('opens the note on the heading of II.2', async () => {
    open();
    press('Read it all');
    pressBook(2);
    await arrived('2-2-1');
    const heading = chapterHeading(/^Book II, chapter 2 /).parentElement!;
    fireEvent.click(
      within(heading.querySelector<HTMLElement>('.ir-heading-kind')!).getByRole('button', {
        name: 'Note 4',
      }),
    );
    expect(screen.getByRole('dialog').textContent).toContain(BOOKS[1]!.notes['4']);
  }, 20_000);

  it('shows a Bible note, with links where it has them', async () => {
    open();
    press('Read it all');
    const book = BOOKS[0]!;
    await arrived('1-0-1');
    const entries = Object.entries(book.refs);
    const linked = entries.find(([, parts]) => parts.some((part) => typeof part !== 'string'))!;
    fireEvent.click(screen.getAllByRole('button', { name: `Bible reference ${linked[0]}` })[0]!);
    expect(within(screen.getByRole('dialog')).getAllByRole('link').length).toBeGreaterThan(0);
    press('Close');
    const bare = entries.find(([, parts]) => parts.every((part) => typeof part === 'string'))!;
    fireEvent.click(screen.getAllByRole('button', { name: `Bible reference ${bare[0]}` })[0]!);
    const box = screen.getByRole('dialog');
    expect(box.textContent).toContain(bare[1].join(''));
    expect(within(box).queryByRole('link')).toBeNull();
  }, 20_000);

  it('opens Bible links at the site chosen', async () => {
    open();
    await arrived('1-8-1');
    const link = () => screen.getAllByRole('link', { name: /2 Timothy 2:15/ })[0]!;
    expect(link().getAttribute('href')).toContain('biblegateway.com');
    expect(link().getAttribute('rel')).toBe('noopener');
    fireEvent.change(screen.getByRole('combobox', { name: 'Open Bible links in' }), {
      target: { value: 'youversion' },
    });
    expect(link().getAttribute('href')).toBe('https://www.bible.com/bible/1/2TI.2.15.KJV');
    expect(localStorage.getItem('fast-tracks.irenaeus.bible-site')).toBe('youversion');
  });
});

describe('reading it all, and search', () => {
  it('reads one book at a time, and returns to the stop', async () => {
    open();
    fireEvent.click(stop(2));
    press('Read it all');
    press('Go chapter by chapter');
    expect(stop(2).getAttribute('aria-current')).toBe('step');
    press('Read it all');
    await arrived('1-0-1');
    expect(screen.getAllByRole('heading', { level: 2, name: /^Book I\b/ })).toHaveLength(32);
    expect(document.querySelectorAll('.ir-stop[aria-current]')).toHaveLength(0);
    expect(pressedBooks()).toEqual(['Book IExposing the teachers']);
    const release = held(5);
    pressBook(5);
    const preface = chapterHeading(/^Book V Preface$/);
    expect(document.activeElement).toBe(preface);
    release();
    await arrived('5-36-3');
    expect(document.activeElement).toBe(preface);
    expect(pressedBooks()).toEqual(['Book VResurrection and the end']);
    // Another book was chosen, so it opens at its first stop.
    press('Go chapter by chapter');
    expect(stop(9).getAttribute('aria-current')).toBeNull();
    expect(chapterHeading(/^Book V, chapter 2\b/)).toBeTruthy();
    expect(stop(8).getAttribute('aria-current')).toBe('step');
    expect(asked).toEqual([1, 5]);
    // The book being read is the one that opens.
    press('Read it all');
    expect(chapterHeading(/^Book V Preface$/)).toBeTruthy();
  }, 20_000);

  it('fetches the other books at the first search and not before', async () => {
    open();
    await arrived('1-8-1');
    type('of');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(asked).toEqual([1]);
    expect(document.querySelector('.ir-count')?.textContent).toBe('');
    const release = held(5);
    type('church');
    expect(await says('Loading all five books to search them…')).toBeTruthy();
    expect(document.querySelector('.ir-found')).toBeNull();
    // Changed while loading: the results are for what the box says now.
    type('mosaic');
    release();
    const count = search(BOOKS, 'mosaic').length;
    await says(count === 1 ? '1 passage found' : `${count} passages found`);
    expect(asked.sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('shows 30 results at a time, one, or none', async () => {
    open();
    const count = search(BOOKS, 'church').length;
    expect(count).toBeGreaterThan(60);
    type('church');
    expect(await says(`${count} passages found, showing 30`)).toBeTruthy();
    const results = () => document.querySelectorAll('.ir-found li').length;
    expect(results()).toBe(30);
    expect(document.querySelector('.ir-found mark')).toBeTruthy();
    press('Show more');
    expect(results()).toBe(60);
    type('"a beautiful image of a king"');
    expect(await says('1 passage found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    type('zzzz');
    expect(await says('No passage has all of those words.')).toBeTruthy();
    expect(chapterHeading(/^Book I, chapter 8/)).toBeTruthy();
  });

  it('leads a result to its passage, and the bar and books to its chapter', async () => {
    open();
    type('"a beautiful image of a king"');
    await says('1 passage found');
    fireEvent.click(stop(4));
    press(/^I\.8\.1/);
    expect(document.activeElement).toBe(passage('1-8-1'));
    expect(passage('1-8-1')!.classList.contains('ir-flash')).toBe(true);
    expect(stop(1).getAttribute('aria-current')).toBe('step');
    expect(entry(/^Chapter 8 /).getAttribute('aria-current')).toBe('true');

    const stopped = new Set(STOPS.map(({ at }) => `${at[0]}.${at[1]}`));
    const elsewhere = search(BOOKS, 'Polycarp').find(
      (one) => one.c > 1 && !stopped.has(`${one.b}.${one.c}`),
    )!;
    fireEvent.click(stop(5));
    press(/^All 25 chapters$/);
    type('Polycarp');
    await says(`${search(BOOKS, 'Polycarp').length} passages found`);
    const roman = ['I', 'II', 'III', 'IV', 'V'][elsewhere.b - 1]!;
    press(new RegExp(`^${roman}\\.${elsewhere.c}\\.${elsewhere.passage.n}`));
    expect(document.activeElement).toBe(
      passage(`${elsewhere.b}-${elsewhere.c}-${elsewhere.passage.n}`),
    );
    expect(markedStops()).toHaveLength(0);
    expect(pressedBooks()[0]).toMatch(new RegExp(`^Book ${roman}[A-Z]`));
    expect(chapterBar().getByText(`Chapters in Book ${roman}`)).toBeTruthy();
    expect(entry(new RegExp(`^Chapter ${elsewhere.c} `)).getAttribute('aria-current')).toBe('true');
    // The list that was open closed, and there is no way "back to a stop".
    expect(screen.queryByRole('button', { name: 'Close the list' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Back to stop/ })).toBeNull();

    // Read it all, and back to the chapter that was left.
    press('Read it all');
    expect(screen.queryByRole('navigation', { name: /^Chapters in/ })).toBeNull();
    press('Go chapter by chapter');
    expect(entry(new RegExp(`^Chapter ${elsewhere.c} `)).getAttribute('aria-current')).toBe('true');
    expect(markedStops()).toHaveLength(0);
    press(`Back to chapter ${elsewhere.c - 1}`);
    expect(document.activeElement).toBe(
      chapterHeading(new RegExp(`^Book ${roman}, chapter ${elsewhere.c - 1}\\b`)),
    );
  });

  it('shows no partial results when a book fails, and asks only for it again', async () => {
    let broken = true;
    answer = (book) =>
      Promise.resolve(
        book === 3 && broken ? new Response('', { status: 500 }) : bookResponse(book),
      );
    open();
    await arrived('1-8-1');
    type('church');
    const alert = await screen.findByRole('alert', {}, LOADED);
    expect(alert.textContent).toBe(
      'The search needs all five books, and not all of them could be loaded. If trying again ' +
        'does not help, load the page again.',
    );
    pressLoadAgain();
    expect(document.querySelector('.ir-found')).toBeNull();
    // What is loaded still works.
    expect(passage('1-8-1')).toBeTruthy();
    broken = false;
    asked = [];
    press('Try again');
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    expect(asked).toEqual([3]);
  });
});

describe('the chapter bar', () => {
  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
  const current = () =>
    [...document.querySelectorAll('.ir-entry[aria-current="true"]')].map((one) =>
      one.textContent.replace(/\s+/g, ' ').trim(),
    );
  const book = (n: number) =>
    fireEvent.click(partbar().getAllByRole('button')[n - 1] as HTMLElement);
  const listButton = () =>
    screen.getByRole('button', { name: /^(All \d+ chapters|Close the list)$/ });
  const box = () => document.querySelector<HTMLButtonElement>('.ir-box')!;
  const expected = (b: number, n: number) => {
    const stopIndex = STOPS.findIndex(({ at }) => at[0] === b && at[1] === n);
    const top = `${n ? `Chapter ${n}` : 'Preface'} ${stopIndex < 0 ? '' : `Stop ${stopIndex + 1} `}`;
    return `${top}${SUBTITLES[b - 1]![n]}`.replace(/\s+/g, ' ');
  };

  it('stands between the book buttons and the search, around the present chapter', () => {
    open();
    const bar = document.getElementById('ir-chapters')!;
    expect(bar.tagName).toBe('NAV');
    expect(bar.previousElementSibling?.getAttribute('aria-label')).toBe('Parts');
    expect(bar.nextElementSibling?.querySelector('[role="search"]')).toBeTruthy();
    expect(chapterBar().getByText('Chapters in Book I').tagName).toBe('P');
    expect(entries()).toEqual([6, 7, 8, 9, 10, 11].map((n) => expected(1, n)));
    expect(entries()[2]).toBe('Chapter 8 Stop 1 Twisting Scripture');
    expect(current()).toEqual([expected(1, 8)]);
    expect(box().textContent.replace(/\s+/g, ' ')).toContain(
      'Book I, chapter 8 Twisting Scripture',
    );
    expect(box().getAttribute('aria-expanded')).toBe('false');
  });

  it('lists every entry of every book, with its subtitle and stop', async () => {
    open();
    await arrived('1-8-1');
    for (const b of [1, 2, 3, 4, 5]) {
      book(b);
      expect(listButton().textContent).toBe(`All ${SUBTITLES[b - 1]!.length - 1} chapters`);
      fireEvent.click(listButton());
      expect(listButton().textContent).toBe('Close the list');
      expect(entries()).toEqual(SUBTITLES[b - 1]!.map((_, n) => expected(b, n)));
      expect(chapterBar().getByText(`Chapters in Book ${ROMAN[b - 1]}`)).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: /^(Earlier|Later) chapters$/ })).toBeNull();
  }, 30_000);

  it('opens the preface, a chapter without a stop, and the last, under the full heading', async () => {
    open();
    await arrived('1-8-1');
    for (const n of [0, 7, 31]) {
      fireEvent.click(listButton());
      press(expected(1, n));
      const title = BOOKS[0]!.chapters.find((one) => one.n === n)!.title ?? 'Preface';
      const heading = chapterHeading(n ? new RegExp(`^Book I, chapter ${n} `) : /^Book I /);
      expect(heading.textContent).toContain(title);
      expect(document.activeElement).toBe(heading);
      expect(screen.queryByRole('button', { name: 'Close the list' })).toBeNull();
      expect(current()).toEqual([expected(1, n)]);
    }
    expect(entries()).toEqual([26, 27, 28, 29, 30, 31].map((n) => expected(1, n)));
    expect(asked).toEqual([1]);
  });

  it('moves the row by six, keeps the chapter, and stops at both ends', () => {
    open();
    const earlier = screen.getByRole('button', { name: 'Earlier chapters' });
    const later = screen.getByRole('button', { name: 'Later chapters' });
    const first = () => entries()[0];
    later.focus();
    fireEvent.click(later);
    expect(first()).toBe(expected(1, 12));
    expect(document.activeElement).toBe(later);
    expect(chapterHeading(/^Book I, chapter 8/)).toBeTruthy();
    for (let i = 0; i < 3; i++) fireEvent.click(later);
    expect(first()).toBe(expected(1, 26));
    expect(later.getAttribute('aria-disabled')).toBe('true');
    expect(later.hasAttribute('disabled')).toBe(false);
    fireEvent.click(later);
    expect(first()).toBe(expected(1, 26));
    expect(document.activeElement).toBe(later);
    for (let i = 0; i < 4; i++) fireEvent.click(earlier);
    expect(first()).toBe(expected(1, 2));
    expect(earlier.getAttribute('aria-disabled')).toBe('false');
    fireEvent.click(earlier);
    expect(first()).toBe(expected(1, 0));
    expect(earlier.getAttribute('aria-disabled')).toBe('true');
  });

  // The test's window is 64em wide, so the style file hides the box here, and a hidden button
  // takes no focus: for it, the browser test proves where the focus ends.
  it.each([
    ['the list button', listButton],
    ['the box', box],
  ])('moves the focus into the list from %s, and Close and Escape return it', (_name, opener) => {
    open();
    const returned = vi.spyOn(opener(), 'focus');
    fireEvent.click(opener());
    expect(opener().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(entry(/^Chapter 8 /));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(returned).toHaveBeenCalledTimes(1);
    expect(opener().getAttribute('aria-expanded')).toBe('false');
    expect(chapterHeading(/^Book I, chapter 8/)).toBeTruthy();
    fireEvent.click(opener());
    fireEvent.click(opener());
    expect(returned).toHaveBeenCalledTimes(2);
    expect(entries()).toHaveLength(6);
    if (opener === listButton) expect(document.activeElement).toBe(opener());
  });

  it('closes the list on Escape without closing a note', async () => {
    open();
    await arrived('1-8-1');
    fireEvent.click(passage('1-8-1')!.querySelector('.ir-fn')!);
    fireEvent.click(listButton());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Close the list' })).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['the same book', () => book(1)],
    ['the same stop', () => fireEvent.click(stop(1))],
    ['the same entry', () => press(/^Chapter 8 /)],
  ])('closes the list and puts the row back when %s is chosen', (_name, choose) => {
    open();
    press('Later chapters');
    fireEvent.click(listButton());
    choose();
    expect(screen.queryByRole('button', { name: 'Close the list' })).toBeNull();
    expect(entries()).toEqual([6, 7, 8, 9, 10, 11].map((n) => expected(1, n)));
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 8/));
  });

  it('works while a book loads and after it failed', async () => {
    let fail = () => {};
    answer = () =>
      new Promise((resolve) => {
        fail = () => resolve(new Response('', { status: 500 }));
      });
    open();
    press(/^Chapter 9 /);
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 9/));
    expect(screen.getByText('Loading Book I…')).toBeTruthy();
    fail();
    await screen.findByRole('alert', {}, LOADED);
    press(/^Chapter 10 /);
    expect(current()).toEqual([expected(1, 10)]);
    press('On to chapter 11');
    expect(document.activeElement).toBe(chapterHeading(/^Book I, chapter 11/));
    expect(current()).toEqual([expected(1, 11)]);
    press('Later chapters');
    fireEvent.click(listButton());
    expect(entries()).toHaveLength(32);
  });

  it('has headings that skip no level with the list open', async () => {
    open();
    await arrived('1-8-1');
    fireEvent.click(listButton());
    const levels = screen.getAllByRole('heading').map((one) => Number(one.tagName.slice(1)));
    levels.forEach((level, index) => expect(level - (levels[index - 1] ?? 0)).toBeLessThan(2));
    expect(document.querySelector('#ir-chapters h1, #ir-chapters h2, #ir-chapters h3')).toBeNull();
  });
});

const ROMANS = ['I', 'II', 'III', 'IV', 'V'];
/** The heading of a chapter or preface, by the start of its words. */
const headingAt = (b: number, c: number) =>
  chapterHeading(new RegExp(`^Book ${ROMANS[b - 1]}${c ? `, chapter ${c}\\b` : ' Preface'}`));

describe('the address names what is read', () => {
  it.each([1, 2, 3, 4, 5])(
    'opens every chapter of Book %i at its heading, and asks for that book only',
    (b) => {
      for (const [c] of SUBTITLES[b - 1]!.entries()) {
        asked = [];
        const name = `#${ROMANS[b - 1]}.${c || 'preface'}`;
        open(name);
        expect(focused(), name).toBe(document.getElementById(`ir-ch-${c}-title`));
        expect(focused()!.textContent, name).toContain(
          c ? `Book ${ROMANS[b - 1]}, chapter ${c}` : `Book ${ROMANS[b - 1]} Preface`,
        );
        expect(asked, name).toEqual([b]);
        expect(hash(), name).toBe(name);
        expect(steps()).toBe(1);
        cleanup();
      }
    },
    60_000,
  );

  it('adds one step for each change of what is read, however it was made', async () => {
    open();
    await arrived('1-8-1');
    expect(hash()).toBe('');
    const expectStep = (name: string, choose: () => void) => {
      const before = steps();
      choose();
      expect(hash(), name).toBe(name);
      expect(steps(), name).toBe(before + 1);
    };
    expectStep('#II.1', () => pressBook(2));
    expectStep('#II.2', () => press(/^Chapter 2 /));
    expectStep('#III.18', () => fireEvent.click(stop(5)));
    expectStep('#III.19', () => press('On to chapter 19'));
    expectStep('#III.18', () => press('Back to chapter 18'));
    type('"a beautiful image of a king"');
    await says('1 passage found');
    expectStep('#I.8', () => press(/^I\.8\.1/));
    expectStep('#I', () => press('Read it all'));
    expectStep('#I.8', () => press('Go chapter by chapter'));
  });

  it('adds no step for anything else, or for what is already open', async () => {
    open();
    await arrived('1-8-1');
    press('On to chapter 9');
    press('Back to chapter 8');
    const before = steps();
    pressBook(1);
    fireEvent.click(stop(1));
    press(/^Chapter 8 /);
    expect(focused()).toBe(headingAt(1, 8));
    press('Later chapters');
    press('Earlier chapters');
    press(/^All 31 chapters$/);
    press('Close the list');
    fireEvent.click(passage('1-8-1')!.querySelector('.ir-fn')!);
    press('Close');
    type('"a beautiful image of a king"');
    await says('1 passage found');
    press(/^I\.8\.1/);
    expect(focused()).toBe(passage('1-8-1'));
    type('church');
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    press('Show more');
    fireEvent.change(screen.getByRole('combobox', { name: 'Open Bible links in' }), {
      target: { value: 'youversion' },
    });
    press('Begin the walk');
    expect(steps()).toBe(before);
    expect(hash()).toBe('#I.8');
  });

  it('names what is open, with no step, when that is chosen from the plain address', async () => {
    open();
    await arrived('1-8-1');
    pressBook(1);
    expect(hash()).toBe('#I.8');
    expect(steps()).toBe(1);
  });

  it('follows Back and Forward, to each chapter at its heading, with the list closed', async () => {
    open();
    await arrived('1-8-1');
    press('On to chapter 9');
    fireEvent.click(stop(4));
    expect(steps()).toBe(3);
    press(/^All \d+ chapters$/);
    back();
    expect(screen.queryByRole('button', { name: 'Close the list' })).toBeNull();
    expect(focused()).toBe(headingAt(1, 9));
    back();
    expect(focused()).toBe(headingAt(1, 8));
    expect(hash()).toBe('#I.8');
    forward();
    expect(focused()).toBe(headingAt(1, 9));
    expect(steps()).toBe(3);
  });

  it('keeps the words of the search and its results through Back', async () => {
    open();
    type('"a beautiful image of a king"');
    await says('1 passage found');
    fireEvent.click(stop(4));
    back();
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe(
      '"a beautiful image of a king"',
    );
    expect(screen.getByText('1 passage found')).toBeTruthy();
  });

  it.each(['#II.99', '#VI.1', '#iii.11', '#III.0', '#III.011', '#nothing'])(
    'opens the plain page and address for %s, with no step',
    async (name) => {
      open(name);
      await arrived('1-8-1');
      expect(hash()).toBe('');
      expect(visit.location.pathname).toBe(PATH);
      expect(steps()).toBe(1);
      expect(focused()).toBe(document.body);
      expect(headingAt(1, 8)).toBeTruthy();
    },
  );

  it('keeps the chapter of the address when its book fails, and after trying again', async () => {
    answer = () => Promise.resolve(new Response('', { status: 500 }));
    open('#III.11');
    await screen.findByRole('alert', {}, LOADED);
    expect(focused()).toBe(headingAt(3, 11));
    expect(hash()).toBe('#III.11');
    answer = (book) => Promise.resolve(bookResponse(book));
    press('Try again');
    await arrived('3-11-8');
    expect(focused()).toBe(headingAt(3, 11));
    expect(hash()).toBe('#III.11');
    expect(steps()).toBe(1);
  });

  it('puts the browser’s scrolling back as it was on leaving', () => {
    window.history.scrollRestoration = 'auto';
    const view = open('#III.11');
    expect(window.history.scrollRestoration).toBe('manual');
    view.unmount();
    expect(window.history.scrollRestoration).toBe('auto');
  });
});

describe('reading a whole book', () => {
  const PREFACE_LINES = [1, 2, 3, 4, 5] as const;
  const wholeBook = () => document.querySelectorAll('.ir-whole .ir-chapter').length;

  it.each(PREFACE_LINES)(
    'opens the whole of Book %i from a chapter of it',
    async (b) => {
      open(`#${ROMANS[b - 1]}.3`);
      await arrived(`${b}-3-1`);
      press('Read it all');
      await arrived(`${b}-0-1`);
      expect(wholeBook()).toBe(SUBTITLES[b - 1]!.length);
      expect(pressedBooks()).toHaveLength(1);
      expect(pressedBooks()[0]).toMatch(new RegExp(`^Book ${ROMANS[b - 1]}[A-Z]`));
      expect(screen.queryByRole('group', { name: 'Choose a book' })).toBeNull();
      expect(hash()).toBe(`#${ROMANS[b - 1]}`);
      // Back to the chapter that was left.
      press('Go chapter by chapter');
      expect(hash()).toBe(`#${ROMANS[b - 1]}.3`);
      expect(headingAt(b, 3)).toBeTruthy();
    },
    20_000,
  );

  it.each(PREFACE_LINES)(
    'opens Book %i whole from its address, at its preface',
    async (b) => {
      open(`#${ROMANS[b - 1]}`);
      expect(focused()).toBe(headingAt(b, 0));
      await arrived(`${b}-0-1`);
      expect(wholeBook()).toBe(SUBTITLES[b - 1]!.length);
      expect(focused()).toBe(headingAt(b, 0));
      expect(asked).toEqual([b]);
      expect(steps()).toBe(1);
      // No chapter was left, so the book's first stop opens.
      press('Go chapter by chapter');
      const first = [8, 1, 1, 15, 2][b - 1]!;
      expect(hash()).toBe(`#${ROMANS[b - 1]}.${first}`);
      expect(headingAt(b, first)).toBeTruthy();
    },
    20_000,
  );

  it('changes books by the dark buttons, and stays on', () => {
    open('#IV.20');
    press('Read it all');
    pressBook(5);
    expect(screen.getByRole('button', { name: 'Go chapter by chapter' })).toBeTruthy();
    expect(focused()).toBe(headingAt(5, 0));
    expect(hash()).toBe('#V');
    const before = steps();
    pressBook(5);
    expect(steps()).toBe(before);
    expect(focused()).toBe(headingAt(5, 0));
    press('Go chapter by chapter');
    expect(hash()).toBe('#V.2');
  });

  it('gives back the chapter that was left, if the book is the same again', () => {
    open('#IV.20');
    press('Read it all');
    pressBook(5);
    pressBook(4);
    press('Go chapter by chapter');
    expect(hash()).toBe('#IV.20');
  });

  it('opens a stop and a result chapter by chapter, as before', async () => {
    open('#IV.20');
    press('Read it all');
    fireEvent.click(stop(3));
    expect(screen.getByRole('button', { name: 'Read it all' })).toBeTruthy();
    expect(hash()).toBe('#II.1');
    press('Read it all');
    type('"a beautiful image of a king"');
    await says('1 passage found');
    press(/^I\.8\.1/);
    expect(screen.getByRole('button', { name: 'Read it all' })).toBeTruthy();
    expect(hash()).toBe('#I.8');
  });

  it('leads Back from a whole book to what was shown before', () => {
    open('#IV.20');
    press('Read it all');
    pressBook(2);
    back();
    expect(hash()).toBe('#IV');
    expect(focused()).toBe(headingAt(4, 0));
    back();
    expect(screen.getByRole('button', { name: 'Read it all' })).toBeTruthy();
    expect(focused()).toBe(headingAt(4, 20));
    forward();
    expect(screen.getByRole('button', { name: 'Go chapter by chapter' })).toBeTruthy();
  });
});

const NEXT = 'Choose the next stop in the picture';
const LAST_STOP = 'Back to the picture';
const toPicture = () =>
  screen.queryByRole('button', { name: new RegExp(`^(${NEXT}|${LAST_STOP})$`) });

describe('the link to the picture', () => {
  it.each(STOPS.map(({ at }, index) => [index + 1, at] as const))(
    'at stop %i leads to the marked stop, with no step',
    (n, [b, c]) => {
      open(`#${ROMANS[b - 1]}.${c}`);
      const link = toPicture()!;
      expect(link.textContent).toBe(n === 9 ? LAST_STOP : NEXT);
      // A line of its own, below Back and On.
      expect(link.closest('.ir-walk')).toBeNull();
      expect(document.querySelector('.ir-walk')!.compareDocumentPosition(link)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      fireEvent.click(link);
      expect(focused()).toBe(document.getElementById(`ir-stop-${n}`));
      expect(focused()).toBe(stop(n));
      expect(steps()).toBe(1);
      expect(hash()).toBe(`#${ROMANS[b - 1]}.${c}`);
    },
  );

  it.each(['#I.9', '#III.3', '#III.11', '#III.22', '#III.24', '#IV.39', '#V.16'])(
    'is not at %s',
    (name) => {
      open(name);
      expect(toPicture()).toBeNull();
    },
  );

  it('is not there in "Read it all"', () => {
    open();
    expect(toPicture()).toBeTruthy();
    press('Read it all');
    expect(toPicture()).toBeNull();
  });
});

describe('"Back to the results"', () => {
  const links = () => screen.queryAllByRole('button', { name: 'Back to the results' });
  const results = () => [...document.querySelectorAll<HTMLButtonElement>('.ir-found button')];

  it('is not there before a search, after one that finds nothing, or in "Read it all"', async () => {
    open();
    await arrived('1-8-1');
    expect(links()).toHaveLength(0);
    type('zzzz');
    await says('No passage has all of those words.');
    expect(links()).toHaveLength(0);
    type('church');
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    expect(links()).toHaveLength(2);
    press('Read it all');
    expect(links()).toHaveLength(0);
  });

  it('stands after the heading and its caption, and between Back and On', async () => {
    open();
    await arrived('1-8-1');
    type('church');
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    const [top, bottom] = links();
    const caption = headingAt(1, 8).parentElement!.querySelector('.ir-heading-kind')!;
    expect(caption.nextElementSibling?.contains(top!)).toBe(true);
    const walk = [...document.querySelector('.ir-walk')!.children];
    expect(walk.map((one) => one.textContent)).toEqual([
      'Back to chapter 7',
      'Back to the results',
      'On to chapter 9',
    ]);
    expect(walk[1]).toBe(bottom);
  });

  it('leads to the result opened last, past the 30th, with what "Show more" added', async () => {
    open();
    type('church');
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    press('Show more');
    const late = results()[44]!;
    fireEvent.click(late);
    const before = steps();
    for (const link of links()) {
      fireEvent.click(link);
      expect(focused()).toBe(results()[44]);
    }
    press(/^On to /);
    press(/^On to /);
    fireEvent.click(links()[1]!);
    expect(focused()).toBe(results()[44]);
    expect(results()).toHaveLength(60);
    expect(steps()).toBe(before + 2);
  });

  it('leads to the first result if none was opened since the words changed', async () => {
    open();
    type('church');
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    fireEvent.click(links()[0]!);
    expect(focused()).toBe(results()[0]);
    fireEvent.click(results()[3]!);
    type('Polycarp');
    await says(`${search(BOOKS, 'Polycarp').length} passages found`);
    fireEvent.click(links()[1]!);
    expect(focused()).toBe(results()[0]);
    // The same words again, after others: nothing was opened from this search.
    type('church');
    await says(`${search(BOOKS, 'church').length} passages found, showing 30`);
    fireEvent.click(links()[0]!);
    expect(focused()).toBe(results()[0]);
  });
});

/* Reading progress (docs/specs/020-reading-progress) */

const KEYS = 'fast-tracks.progress.reader-1.irenaeus.';
const HOW_TO_BEGIN = 'Check off each chapter when you have read it.';
const IN_BROWSER = 'Your progress is kept only in this browser. The school does not see it.';
const NOWHERE =
  'This browser is not keeping your progress. Your checks will be gone when you close this ' +
  'page or load it again.';
const IN_SUPPORT = 'You are viewing the site as someone else. Checks you make here are not kept.';
const AT = '2026-12-28T15:00:00.000Z';
/** The sections of the nine stops, in their order. */
const AT_STOPS = STOPS.map(({ at: [b, c] }) => `${ROMAN[b]}.${c}`);

/** Checks kept from an earlier visit. */
const keep = (...sections: string[]) =>
  sections.forEach((section) =>
    localStorage.setItem(`${KEYS}read.${section}`, `{"v":1,"read":true,"at":"${AT}"}`),
  );
const keepLast = (section: string) =>
  localStorage.setItem(`${KEYS}last`, JSON.stringify({ v: 1, section, at: AT }));
const kept = (rest: string) =>
  JSON.parse(localStorage.getItem(KEYS + rest) ?? 'null') as {
    read?: boolean;
    section?: string;
  } | null;
/** The first `n` sections of a book, the preface first. */
const firstOf = (b: number, n: number) =>
  Array.from({ length: n }, (_, c) => `${ROMAN[b]}.${c || 'preface'}`);

/** The check controls, without the slow search of the whole page by role. */
const controls = () => [...document.querySelectorAll<HTMLInputElement>('.ft-check input')];
const control = () => controls()[0]!;
const controlName = () => control().closest('label')!.textContent;
const check = () => fireEvent.click(control());
const mainCount = () => document.querySelector('.ft-main')!.textContent;
const moreCount = () => document.querySelector('.ft-counts .ft-more')!.textContent;
const beside = () => document.querySelector('.ft-row-count')?.textContent;
const spoken = () => document.querySelector('[aria-live="polite"]')!.textContent;
const marks = (where: string) => document.querySelectorAll(where).length;
const partCounts = () =>
  [...document.querySelectorAll('.ir-partbar button')].map(
    (button) => button.querySelector('.ft-part-count')?.textContent ?? '',
  );
const offer = () => screen.queryByRole('button', { name: /^Continue at/ });
const box = () => document.querySelector('.ir-box')!;
const headingWords = () =>
  document.querySelector('.ir-chapter .ir-ch')!.textContent.replace(/\s+/g, ' ');
const stopName = (n: number) => `Stop ${n}: ${topicOf(STOPS[n - 1]!.topic).name}`;
const readStop = (n: number) => screen.getByRole('button', { name: `${stopName(n)}, read` });

describe('checking off a chapter', () => {
  it('can be done and undone for each of the 173, from its own control', async () => {
    open('#I.preface');
    const names: string[] = [];
    for (const book of BOOKS) {
      await arrived(`${book.n}-0-1`);
      for (const { n } of book.chapters) {
        expect(controls()).toHaveLength(1);
        expect(controlName()).toBe(n ? `I have read chapter ${n}` : 'I have read the preface');
        const section = `${ROMAN[book.n]}.${n || 'preface'}`;
        check();
        expect(control().checked).toBe(true);
        expect(kept(`read.${section}`)?.read).toBe(true);
        expect(headingWords()).toContain(' Read ');
        check();
        expect(control().checked).toBe(false);
        expect(kept(`read.${section}`)?.read).toBe(false);
        names.push(section);
        const on = document.querySelector<HTMLButtonElement>('.ir-walk .button-primary');
        if (on) fireEvent.click(on);
      }
    }
    expect(new Set(names).size).toBe(173);
    expect(mainCount()).toBe('0 of 9 stops read');
    expect(marks('.irenaeus .ft-mark, .ft-stop-marks circle')).toBe(0);
  }, 120_000);

  it('shows each of the nine stops in the picture, and every other place agrees', async () => {
    open();
    for (const [index, { at }] of STOPS.entries()) {
      const [b, c] = at;
      fireEvent.click(document.querySelectorAll('.ir-stop')[index]!);
      await arrived(`${b}-${c}-1`);
      check();
      expect(readStop(index + 1)).toBeTruthy();
      expect(marks('.ft-stop-marks circle')).toBe(index + 1);
      expect(headingWords()).toContain(`chapter ${c} Read `);
      expect(entry(new RegExp(`^Chapter ${c} .*, read$`)).parentElement!.className).toBe('ir-read');
      expect(box().textContent).toContain(', read');
      expect(box().querySelector('.ft-mark')).toBeTruthy();
      expect(partCounts()[b - 1]).toMatch(new RegExp(`of ${SUBTITLES[b - 1]!.length} read$`));
      const stops = index === 8 ? 'All 9 stops read' : `${index + 1} of 9 stops read`;
      expect(mainCount()).toBe(stops);
      expect(beside()).toBe(stops);
      expect(spoken()).toBe(stops);
      expect(moreCount()).toBe(`${index + 1} of 173 chapters and prefaces read`);
    }
    expect(marks('.ft-main .ft-mark')).toBe(1);
    // One undo ends it, everywhere.
    check();
    expect(mainCount()).toBe('8 of 9 stops read');
    expect(marks('.ft-main .ft-mark')).toBe(0);
    expect(marks('.ft-stop-marks circle')).toBe(8);
    expect(screen.getByRole('button', { name: stopName(9) })).toBeTruthy();
    expect(headingWords()).not.toContain(' Read ');
    expect(box().textContent).not.toContain(', read');
    expect(box().querySelector('.ft-mark')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  }, 30_000);

  it('changes no stop at a chapter without one, and counts its book beside', async () => {
    open('#III.11');
    await arrived('3-11-8');
    expect(beside()).toBe('0 of 26 read in Book III');
    check();
    expect(beside()).toBe('1 of 26 read in Book III');
    expect(spoken()).toBe('1 of 26 read in Book III');
    expect(mainCount()).toBe('0 of 9 stops read');
    expect(moreCount()).toBe('1 of 173 chapters and prefaces read');
    expect(marks('.ft-stop-marks circle')).toBe(0);
    expect(partCounts()).toEqual(['', '', '1 of 26 read', '', '']);
    press(/^On to /);
    expect(spoken()).toBe('');
  });

  it('counts a book, the stops, and the whole, word for word', async () => {
    // Four stops and 38 sections, four of them in Book III.
    keep(...AT_STOPS.slice(0, 4), ...firstOf(2, 30), 'III.2', 'III.3', 'III.4', 'I.1', 'I.2');
    open('#III.1');
    expect(mainCount()).toBe('4 of 9 stops read');
    expect(moreCount()).toBe('38 of 173 chapters and prefaces read');
    expect(screen.queryByText(HOW_TO_BEGIN)).toBeNull();
    expect(partCounts()).toEqual(['4 of 32 read', '30 of 36 read', '4 of 26 read', '', '']);
    await arrived('3-1-1');
    cleanup();
    keep(...firstOf(3, 26));
    open('#III.11');
    await arrived('3-11-8');
    expect(partCounts()[2]).toBe('All read');
    expect(marks('.ir-partbar .ft-mark')).toBe(1);
    expect(beside()).toBe('26 of 26 read in Book III');
  });

  it('completes at the last stop, with no celebration, and at the last chapter', async () => {
    keep(...AT_STOPS.slice(0, 8), ...BOOKS.flatMap((book) => firstOf(book.n, 1)));
    open('#V.36');
    await arrived('5-36-1');
    expect(mainCount()).toBe('8 of 9 stops read');
    check();
    expect(mainCount()).toBe('All 9 stops read');
    expect(marks('.ft-main .ft-mark')).toBe(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    check();
    expect(mainCount()).toBe('8 of 9 stops read');
    cleanup();
    keep(...BOOKS.flatMap((book) => firstOf(book.n, book.chapters.length)));
    open();
    expect(moreCount()).toBe('All 173 chapters and prefaces read');
  });

  it('starts with how to begin beside the count', () => {
    open();
    expect(mainCount()).toBe('0 of 9 stops read');
    expect(screen.getByText(HOW_TO_BEGIN)).toBeTruthy();
    expect(partCounts()).toEqual(['', '', '', '', '']);
    const counts = document.querySelector('.ft-counts')!;
    expect(counts.previousElementSibling).toBe(document.querySelector('.ir-scene'));
    expect(counts.nextElementSibling?.nextElementSibling).toBe(
      screen.getByRole('navigation', { name: 'Parts' }),
    );
  });

  it('has a control for each chapter in "Read it all", with no count beside', async () => {
    open();
    press('Read it all');
    await arrived('1-31-1');
    expect(controls()).toHaveLength(32);
    fireEvent.click(controls()[8]!);
    expect(beside()).toBeUndefined();
    expect(spoken()).toBe('1 of 9 stops read');
    fireEvent.click(controls()[9]!);
    expect(spoken()).toBe('2 of 32 read in Book I');
    expect(marks('[aria-live]')).toBe(1);
    pressBook(2);
    expect(spoken()).toBe('');
  });

  it('offers no control while a book loads or after it failed, but shows the marks', async () => {
    keep('III.1');
    const release = held(3);
    open('#III.1');
    expect(controls()).toHaveLength(0);
    expect(headingWords()).toContain(' Read ');
    expect(mainCount()).toBe('1 of 9 stops read');
    expect(partCounts()[2]).toBe('1 of 26 read');
    release();
    await arrived('3-1-1');
    expect(control().checked).toBe(true);
    cleanup();
    answer = () => Promise.resolve(new Response('', { status: 500 }));
    open('#III.1');
    await screen.findByRole('alert');
    expect(controls()).toHaveLength(0);
    expect(headingWords()).toContain(' Read ');
    expect(mainCount()).toBe('1 of 9 stops read');
  });

  it('adds no step, changes no address, and keeps the focus where it is', async () => {
    open('#III.11');
    await arrived('3-11-8');
    control().focus();
    const before = [steps(), hash()];
    check();
    expect(focused()).toBe(control());
    check();
    check();
    expect([steps(), hash()]).toEqual(before);
    expect(chapterHeading(/^Book III, chapter 11 Read /)).toBeTruthy();
  });

  it('marks nothing by reading all five books', async () => {
    open();
    press('Read it all');
    for (const book of BOOKS) {
      pressBook(book.n);
      await arrived(`${book.n}-${book.chapters.at(-1)!.n}-1`);
      expect(controls()).toHaveLength(book.chapters.length);
      expect(controls().filter((one) => one.checked)).toEqual([]);
    }
    expect(mainCount()).toBe('0 of 9 stops read');
    expect(Object.keys(localStorage).filter((key) => key.includes('.read.'))).toEqual([]);
  }, 60_000);
});

describe('the last chapter and the offer to continue', () => {
  it.each([
    ['a chapter bar entry', () => press(/^Chapter 9 /), 'I.9'],
    ['a stop', () => fireEvent.click(stop(5)), 'III.18'],
    ['a book button', () => pressBook(4), 'IV.15'],
    ['On', () => press('On to chapter 9'), 'I.9'],
    ['Back', () => press('Back to chapter 7'), 'I.7'],
    [
      'a search result',
      async () => {
        type('Polycarp');
        await says(`${search(BOOKS, 'Polycarp').length} passages found`);
        fireEvent.click(document.querySelector('.ir-found button')!);
      },
      'I.preface',
    ],
  ])('is set by %s', async (name, choose, section) => {
    open();
    await choose();
    if (name === 'a search result') expect(kept('last')?.section).toBe(hash().slice(1));
    else expect(kept('last')?.section).toBe(section);
  });

  it.each([
    ['#III.11', 'III.11'],
    ['#V.preface', 'V.preface'],
  ])('is set by opening %s', (address, section) => {
    open(address);
    expect(kept('last')?.section).toBe(section);
  });

  it('is set by Back and Forward to a chapter', () => {
    open('#III.11');
    press('On to chapter 12');
    back();
    expect(kept('last')?.section).toBe('III.11');
    forward();
    expect(kept('last')?.section).toBe('III.12');
  });

  it('is not set by arriving, "Read it all", a whole book, or a check', async () => {
    open();
    await arrived('1-8-1');
    check();
    press('Read it all');
    pressBook(2);
    press('Go chapter by chapter');
    press('Begin the walk');
    expect(kept('last')).toBeNull();
    cleanup();
    open('#IV');
    await arrived('4-41-1');
    fireEvent.click(controls()[3]!);
    expect(kept('last')).toBeNull();
    cleanup();
    open('#II.99');
    expect(kept('last')).toBeNull();
  });

  it('offers the last chapter at the plain address, and going there is like choosing it', () => {
    keep('III.1');
    keepLast('III.11');
    open();
    const found = offer()!;
    expect(found.textContent).toBe('Continue at Book III, chapter 11');
    expect(found.className).toBe('button-primary');
    expect(found.parentElement!.querySelector('p')!.textContent).toBe(
      'John, and why four Gospels. 1 of 9 stops read.',
    );
    // Under "Start here", directly after its first paragraph.
    expect(document.querySelector('.ir-lead')!.nextElementSibling).toBe(found.parentElement);
    // The page opens as today: it does not go there by itself.
    expect(chapterHeading(/^Book I, chapter 8/)).toBeTruthy();
    expect(focused()).toBe(document.body);
    expect(hash()).toBe('');
    const before = steps();
    fireEvent.click(found);
    expect(focused()).toBe(chapterHeading(/^Book III, chapter 11/));
    expect(hash()).toBe('#III.11');
    expect(steps()).toBe(before + 1);
    expect(kept('last')?.section).toBe('III.11');
    expect(offer()).toBeNull();
    back();
    expect(hash()).toBe('#I.8');
    expect(offer()).toBeNull();
  });

  it('offers the chapter already shown below too, with no step', () => {
    keepLast('I.8');
    open();
    const before = steps();
    fireEvent.click(offer()!);
    expect(focused()).toBe(chapterHeading(/^Book I, chapter 8/));
    expect(steps()).toBe(before);
    expect(offer()).toBeNull();
  });

  it('names a preface, and adds no full stop after a question', () => {
    keepLast('III.preface');
    open();
    expect(offer()!.textContent).toBe('Continue at the Book III preface');
    expect(offer()!.nextElementSibling!.textContent).toBe(
      'Now the proof from Scripture. 0 of 9 stops read.',
    );
    cleanup();
    keepLast('V.17');
    open();
    expect(offer()!.nextElementSibling!.textContent).toBe(
      'Who can forgive sins? 0 of 9 stops read.',
    );
  });

  it('is gone at the address of a chapter or book, which decides what opens', () => {
    keepLast('III.11');
    open('#II.3');
    expect(chapterHeading(/^Book II, chapter 3/)).toBeTruthy();
    expect(offer()).toBeNull();
    cleanup();
    keepLast('III.11');
    open('#IV');
    expect(offer()).toBeNull();
  });

  it('is made at an address that names nothing, which gives way to the plain one', () => {
    keepLast('III.11');
    open('#VI.1');
    press('Begin the walk');
    expect(offer()).toBeTruthy();
  });

  it.each(['III', 'III.99', 'VI.1', '9', 'III.011'])(
    'is not made for "%s", which is no chapter',
    (section) => {
      keepLast(section);
      open();
      expect(offer()).toBeNull();
    },
  );

  it('is not made on a first visit', () => {
    open();
    expect(offer()).toBeNull();
  });
});

describe('where the progress is kept', () => {
  it('is said under the count, before the first check', () => {
    open();
    expect(screen.getByText(IN_BROWSER)).toBeTruthy();
    expect(screen.queryByText(NOWHERE)).toBeNull();
  });

  it('is said when the browser keeps nothing, and a chapter of each book opens', async () => {
    account = 'blocked-reader';
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    open();
    expect(screen.getByText(NOWHERE)).toBeTruthy();
    for (const book of BOOKS) {
      pressBook(book.n);
      await vi.waitFor(() => expect(controls()).toHaveLength(1), LOADED);
      check();
    }
    expect(moreCount()).toBe('5 of 173 chapters and prefaces read');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is said in a support view, which shows nothing that is kept', () => {
    keep('III.1');
    keepLast('III.11');
    supportView = true;
    open();
    expect(screen.getByText(IN_SUPPORT)).toBeTruthy();
    expect(mainCount()).toBe('0 of 9 stops read');
    expect(partCounts().filter(Boolean)).toEqual([]);
    expect(offer()).toBeNull();
  });

  it('is explained at the end of the page, beside the other two parts', () => {
    open();
    const about = screen.getByRole('heading', { level: 2, name: 'Your progress' }).parentElement!;
    expect(about.parentElement!.className).toBe('ir-about');
    expect(about.parentElement!.children).toHaveLength(3);
  });

  it('stores nothing but the progress and the choice of Bible site', async () => {
    open('#III.11');
    await arrived('3-11-8');
    check();
    type('church');
    press('Read it all');
    fireEvent.change(screen.getByRole('combobox', { name: 'Open Bible links in' }), {
      target: { value: 'youversion' },
    });
    expect(Object.keys(localStorage).sort()).toEqual([
      'fast-tracks.irenaeus.bible-site',
      `${KEYS}last`,
      `${KEYS}read.III.11`,
    ]);
  });
});
