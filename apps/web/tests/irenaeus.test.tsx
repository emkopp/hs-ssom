// The Irenaeus page (docs/specs/017-irenaeus/contracts/page.md). The browser tests cover the
// pointer, the real security headers, and narrow screens.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IrenaeusPage from '../src/features/fast-tracks/irenaeus/irenaeus-page.tsx';
import { search } from '../src/features/fast-tracks/irenaeus/search.ts';
import { STOPS, topicOf } from '../src/features/fast-tracks/irenaeus/study.ts';
import { SUBTITLES } from '../src/features/fast-tracks/irenaeus/subtitles.ts';
import { BOOKS, RAW_BOOKS } from './irenaeus-books.ts';

/** The books asked for, in order. */
let asked: number[] = [];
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

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IrenaeusPage />
    </QueryClientProvider>,
  );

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
      press(`Book ${['I', 'II', 'III', 'IV', 'V'][book.n - 1]}`);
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
    press('Book II');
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
    await arrived('1-0-1');
    expect(screen.getAllByRole('heading', { level: 2, name: /^Book I\b/ })).toHaveLength(32);
    expect(document.querySelectorAll('.ir-stop[aria-current]')).toHaveLength(0);
    expect(pressedBooks()).toEqual([]);
    const release = held(5);
    press('Book V');
    const preface = chapterHeading(/^Book V Preface$/);
    expect(document.activeElement).toBe(preface);
    release();
    await arrived('5-36-3');
    expect(document.activeElement).toBe(preface);
    expect(screen.getByRole('button', { name: 'Book V' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    press('Go chapter by chapter');
    expect(stop(2).getAttribute('aria-current')).toBe('step');
    expect(asked).toEqual([1, 5]);
    // The last book chosen is the one that opens.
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
