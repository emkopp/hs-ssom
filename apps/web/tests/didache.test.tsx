// The Didache page (docs/specs/016-fast-tracks FR-010, FR-013, FR-014; contracts/pages.md "The
// Didache page"). The browser tests cover the pointer, the keyboard, and narrow screens.
import { cleanup, fireEvent, render as renderBare, screen, within } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chapterRefs } from '../src/features/fast-tracks/didache/bible.ts';
import DidachePage from '../src/features/fast-tracks/didache/didache-page.tsx';
import { CHAPTER_NAMES, PARTS } from '../src/features/fast-tracks/didache/study.ts';
import { CHAPTERS } from '../src/features/fast-tracks/didache/text.ts';
import { ProgressProvider } from '../src/features/fast-tracks/progress/context.tsx';

/** Who reads, as the route would know it from the sign-in. */
let account = 'user-1';
let supportView = false;

/** The page, with the reader's progress around it, as the route has it. */
const render = (page: ReactElement) =>
  renderBare(page, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ProgressProvider account={account} track="didache" support={supportView}>
        {children}
      </ProgressProvider>
    ),
  });

afterEach(() => {
  account = 'user-1';
  supportView = false;
  vi.restoreAllMocks();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const stop = (c: number) =>
  screen.getByRole('button', { name: `Chapter ${c}: ${CHAPTER_NAMES[c - 1]}` });
const chapterHeading = (c: number) =>
  screen.getByRole('heading', { level: 2, name: `Chapter ${c} ${CHAPTER_NAMES[c - 1]}` });
const chaptersShown = () =>
  screen.queryAllByRole('heading', { level: 2, name: /^Chapter \d+ / }).length;
const part = (name: RegExp) =>
  within(screen.getByRole('navigation', { name: 'Parts of the Didache' })).getByRole('button', {
    name,
  });
const pressedParts = () =>
  within(screen.getByRole('navigation', { name: 'Parts of the Didache' }))
    .getAllByRole('button', { pressed: true })
    .map((button) => button.firstChild?.textContent);
const presentStops = () =>
  [...document.querySelectorAll('.stop[aria-current]')].map((one) =>
    one.getAttribute('aria-label'),
  );
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (query: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search the whole text' }), {
    target: { value: query },
  });

describe('the road and the chapters', () => {
  it('starts at the first stop, with sixteen numbered stops and four parts', () => {
    render(<DidachePage />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'The Didache: The Teaching of the Twelve Apostles',
    );
    expect(document.querySelectorAll('.stop')).toHaveLength(16);
    expect(stop(5).getAttribute('class')).toContain('dead');
    expect(chaptersShown()).toBe(1);
    expect(chapterHeading(1)).toBeTruthy();
    expect(presentStops()).toEqual([stop(1).getAttribute('aria-label')]);
    expect(pressedParts()).toEqual(['How to live']);
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
    // Nothing takes the focus on arrival.
    expect(document.activeElement).toBe(document.body);
  });

  it('says first what the Didache is, and goes from there to the road', () => {
    render(<DidachePage />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'What is the Didache, and when?' }),
    ).toBeTruthy();
    press('Begin the walk');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 2, name: 'There are two ways' }),
    );
  });

  it('moves to a stop on a click, marks where it is, and focuses its heading', () => {
    render(<DidachePage />);
    fireEvent.click(stop(9));
    expect(chapterHeading(9)).toBe(document.activeElement);
    expect(presentStops()).toEqual([stop(9).getAttribute('aria-label')]);
    expect(pressedParts()).toEqual(['How to worship']);
  });

  it.each(['Enter', ' '])('moves to a stop with the %j key', (key) => {
    render(<DidachePage />);
    fireEvent.keyDown(stop(12), { key });
    expect(chapterHeading(12)).toBe(document.activeElement);
  });

  it('ignores other keys on a stop', () => {
    render(<DidachePage />);
    fireEvent.keyDown(stop(12), { key: 'a' });
    expect(chapterHeading(1)).toBeTruthy();
  });

  it('opens a part at its first chapter', () => {
    render(<DidachePage />);
    fireEvent.click(part(/^How to be a church/));
    expect(chapterHeading(11)).toBe(document.activeElement);
    fireEvent.click(part(/^How it ends/));
    expect(chapterHeading(16)).toBe(document.activeElement);
    expect(pressedParts()).toEqual(['How it ends']);
    expect(screen.queryByRole('button', { name: /^On to/ })).toBeNull();
  });

  it('goes Back and On, naming where they lead', () => {
    render(<DidachePage />);
    press(`On to 2: ${CHAPTER_NAMES[1]}`);
    expect(chapterHeading(2)).toBe(document.activeElement);
    press(`On to 3: ${CHAPTER_NAMES[2]}`);
    press('Back to 2');
    expect(chapterHeading(2)).toBe(document.activeElement);
  });

  it('shows chapter 5, the way of death, in the dark', () => {
    render(<DidachePage />);
    expect(document.querySelector('.dark')).toBeNull();
    fireEvent.click(stop(5));
    expect(document.querySelector('.dark')?.contains(chapterHeading(5))).toBe(true);
  });

  it('heads the list of Scripture only in a chapter that has some', () => {
    // Chapter 5 has notes, and none of them gives a Bible reference.
    const notes = Object.values(CHAPTERS[4]!.notes).flat();
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((one) => typeof one === 'string')).toBe(true);
    render(<DidachePage />);
    press('Read it all');
    const headed = CHAPTERS.filter(({ n }) =>
      within(document.getElementById(`ch-${n}`)!).queryByRole('heading', {
        name: 'Scripture in this chapter',
      }),
    ).map(({ n }) => n);
    expect(headed).toEqual(CHAPTERS.filter(({ n }) => chapterRefs(n).length > 0).map(({ n }) => n));
    expect(headed).not.toContain(5);
  });

  it('puts all 16 chapters on one page with "Read it all", marking no stop or part', () => {
    render(<DidachePage />);
    press('Read it all');
    expect(chaptersShown()).toBe(16);
    expect(presentStops()).toEqual([]);
    expect(screen.queryByRole('button', { pressed: true })).toBeNull();
    // No topic notes there.
    expect(screen.queryByRole('heading', { name: 'From class study' })).toBeNull();
    expect(document.querySelector('.side')).toBeNull();
    press('Go stop by stop');
    expect(chaptersShown()).toBe(1);
  });

  it('returns to the stop by stop view when a stop or a part is chosen', () => {
    render(<DidachePage />);
    press('Read it all');
    fireEvent.click(stop(7));
    expect(chaptersShown()).toBe(1);
    expect(chapterHeading(7)).toBe(document.activeElement);
    press('Read it all');
    fireEvent.click(part(/^How to live/));
    expect(chaptersShown()).toBe(1);
  });
});

describe('the chapter bar', () => {
  const bar = () => screen.getByRole('navigation', { name: /^Chapters in/ });
  const entries = () => [...bar().querySelectorAll<HTMLButtonElement>('.dd-entry')];
  const entry = (c: number) =>
    entries().find((one) => one.textContent === `Chapter ${c} ${CHAPTER_NAMES[c - 1]}`)!;
  const box = () => bar().querySelector<HTMLButtonElement>('.dd-box')!;
  const presentEntries = () => [...bar().querySelectorAll('.dd-entry[aria-current="true"]')];
  const isOpen = () => box().getAttribute('aria-expanded') === 'true';

  it('lists the chosen part’s chapters with their names, below the parts', () => {
    render(<DidachePage />);
    for (const { name, from, to } of PARTS) {
      fireEvent.click(part(new RegExp(`^${name}`)));
      expect(within(bar()).getByText(`Chapters in “${name}”`)).toBeTruthy();
      expect(entries().map((one) => one.textContent)).toEqual(
        CHAPTER_NAMES.slice(from - 1, to).map((words, i) => `Chapter ${from + i} ${words}`),
      );
      expect(presentEntries()).toEqual([entry(from)]);
    }
    const parts = screen.getByRole('navigation', { name: 'Parts of the Didache' });
    expect(parts.nextElementSibling).toBe(bar());
    // Every chapter is a stop with the same number, so nothing says "Stop"; and no part is too
    // long for the row, so there are no arrows and no "All chapters" button.
    expect(bar().textContent).not.toContain('Stop');
    expect(within(bar()).queryByRole('button', { name: /^(Earlier|Later|All) / })).toBeNull();
    expect(bar().querySelector('h1, h2, h3')).toBeNull();
  });

  it('opens a chapter, and follows the road, Back, On, and a search result', () => {
    render(<DidachePage />);
    fireEvent.click(entry(4));
    expect(document.activeElement).toBe(chapterHeading(4));
    expect(presentEntries()).toEqual([entry(4)]);
    expect(presentStops()).toEqual([stop(4).getAttribute('aria-label')]);
    press(`On to 5: ${CHAPTER_NAMES[4]}`);
    expect(presentEntries()).toEqual([entry(5)]);
    press('Back to 4');
    expect(presentEntries()).toEqual([entry(4)]);
    fireEvent.click(stop(13));
    expect(presentEntries()).toEqual([entry(13)]);
    type('trumpet');
    fireEvent.click(document.querySelector('.found button')!);
    expect(presentEntries()).toEqual([entry(16)]);
  });

  it('is not there in "Read it all"', () => {
    render(<DidachePage />);
    press('Read it all');
    expect(screen.queryByRole('navigation', { name: /^Chapters in/ })).toBeNull();
    press('Go stop by stop');
    expect(presentEntries()).toEqual([entry(1)]);
  });

  // The test's window is 64em wide, so the style file hides the box here, and a hidden button
  // takes no focus: for it, the browser test proves where the focus ends.
  it('has a box with the present chapter, which opens the list at it', () => {
    render(<DidachePage />);
    fireEvent.click(stop(9));
    expect(box().firstElementChild?.textContent).toBe(`Chapter 9 ${CHAPTER_NAMES[8]}`);
    expect(isOpen()).toBe(false);
    const returned = vi.spyOn(box(), 'focus');
    fireEvent.click(box());
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(entry(9));
    fireEvent.click(box());
    expect(isOpen()).toBe(false);
    expect(returned).toHaveBeenCalledTimes(1);
  });

  it('closes the list when a chapter is chosen, the present one too', () => {
    render(<DidachePage />);
    for (const c of [1, 3]) {
      fireEvent.click(box());
      fireEvent.click(entry(c));
      expect(isOpen()).toBe(false);
      expect(document.activeElement).toBe(chapterHeading(c));
    }
  });

  it('closes the list on Escape without closing a note', () => {
    render(<DidachePage />);
    press('Note 2');
    const returned = vi.spyOn(box(), 'focus');
    fireEvent.click(box());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(isOpen()).toBe(false);
    expect(returned).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeTruthy();
    // With the list closed, Escape is the note's again.
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the topic notes', () => {
  it('has the topic, its class study quotations, and "Read with care"', () => {
    render(<DidachePage />);
    fireEvent.click(stop(4));
    expect(screen.getByRole('heading', { level: 3, name: 'Giving' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: 'From class study' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('heading', { name: 'Read with care' }).length).toBeGreaterThan(0);
  });

  it('says on chapter 6, and only there, that there is none', () => {
    render(<DidachePage />);
    for (let c = 1; c <= 16; c += 1) {
      fireEvent.click(stop(c));
      expect(screen.queryByText('There is no topic note on this chapter yet.') !== null).toBe(
        c === 6,
      );
    }
  });

  it('has the key phrases in bold', () => {
    render(<DidachePage />);
    expect(document.querySelector('#v-1-1 strong')?.textContent).toContain('There are two ways');
  });
});

describe('the notes', () => {
  const dialog = () => screen.queryByRole('dialog');

  it('opens every one of the 151 notes, with Riddle’s words', () => {
    render(<DidachePage />);
    press('Read it all');
    let opened = 0;
    for (const chapter of CHAPTERS) {
      const section = document.getElementById(`ch-${chapter.n}`)!;
      for (const [number, parts] of Object.entries(chapter.notes)) {
        fireEvent.click(within(section).getByRole('button', { name: `Note ${number}` }));
        const box = dialog()!;
        expect(box.querySelector('h2')?.textContent).toBe(
          `Riddle’s note ${number} on chapter ${chapter.n}`,
        );
        expect(box.querySelector('p')?.textContent?.replaceAll(' (opens a Bible site)', '')).toBe(
          parts.map((one) => (typeof one === 'string' ? one : one.t)).join(''),
        );
        opened += 1;
      }
    }
    expect(opened).toBe(151);
  }, 60_000);

  it('has a button beside "Riddle’s title" for a note on the chapter as a whole', () => {
    render(<DidachePage />);
    fireEvent.click(stop(2));
    const title = screen.getByText(/^Riddle’s title:/);
    expect(within(title).getByRole('button', { name: 'Note 1' })).toBeTruthy();
    fireEvent.click(stop(7));
    expect(within(screen.getByText(/^Riddle’s title:/)).queryByRole('button')).toBeNull();
  });

  it.each([
    ['Close', () => press('Close')],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ])('moves focus into the box, and back with %s', (_name, close) => {
    render(<DidachePage />);
    const number = screen.getByRole('button', { name: 'Note 2' });
    number.focus();
    fireEvent.click(number);
    expect(document.activeElement?.textContent).toBe('Riddle’s note 2 on chapter 1');
    close();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(number);
  });

  it('focuses the chapter heading if the number has left the page', () => {
    render(<DidachePage />);
    press('Note 2');
    fireEvent.click(stop(3));
    press('Close');
    expect(document.activeElement).toBe(chapterHeading(3));
  });
});

describe('search', () => {
  it('lists the verses with the matches marked, and announces how many', () => {
    render(<DidachePage />);
    type('life death');
    const count = screen.getByRole('status').textContent!;
    expect(count).toMatch(/^\d+ verses found$/);
    const results = [...document.querySelectorAll('.found button')];
    expect(results).toHaveLength(Number.parseInt(count, 10));
    expect(results[0]?.querySelector('b')?.textContent).toBe('1.1');
    expect(results[0]?.querySelector('mark')?.textContent).toBe('life');
    // Marked in the text too, and no note buttons in the results.
    expect(document.querySelector('#v-1-1 mark')).toBeTruthy();
    expect(document.querySelector('.found .fn')).toBeNull();
  });

  it('leads from a result to its verse, lit up and focused', () => {
    render(<DidachePage />);
    type('pray for your enemies');
    fireEvent.click(document.querySelector('.found button')!);
    expect(chapterHeading(1)).toBeTruthy();
    expect(document.activeElement?.id).toBe('v-1-3');
    expect(document.activeElement?.classList.contains('flash')).toBe(true);
  });

  it('leaves "Read it all" for the chapter of the result', () => {
    render(<DidachePage />);
    press('Read it all');
    type('trumpet');
    fireEvent.click(document.querySelector('.found button')!);
    expect(chaptersShown()).toBe(1);
    expect(chapterHeading(16)).toBeTruthy();
  });

  it('says when nothing is found, and leaves the text and the stop as they are', () => {
    render(<DidachePage />);
    fireEvent.click(stop(3));
    type('zebra');
    expect(screen.getByRole('status').textContent).toBe('No verse has all of those words.');
    expect(document.querySelector('.found')).toBeNull();
    expect(chapterHeading(3)).toBeTruthy();
    type('');
    expect(screen.getByRole('status').textContent).toBe('');
  });
});

describe('Bible links and the words around the text', () => {
  const links = () => [...document.querySelectorAll<HTMLAnchorElement>('a.bible')];
  const hosts = () => new Set(links().map((link) => new URL(link.href).host));
  const choose = (value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: 'Open Bible links in' }), {
      target: { value },
    });

  it('opens a new tab, says so, and follows the chosen site', () => {
    render(<DidachePage />);
    for (const link of links()) {
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener');
      expect(link.textContent).toContain('(opens a Bible site)');
    }
    expect(hosts()).toEqual(new Set(['www.biblegateway.com']));
    choose('youversion');
    // Tobit is among the first chapter's references, and stays at Bible Gateway.
    expect(hosts()).toEqual(new Set(['www.bible.com', 'www.biblegateway.com']));
    expect(
      links()
        .filter((link) => link.host === 'www.biblegateway.com')
        .every((link) => /^(Tobit|Sirach) /.test(link.textContent!)),
    ).toBe(true);
    expect(localStorage.getItem('fast-tracks.bible-site')).toBe('youversion');
  });

  it('says what the text is, who translated it, and that it is not Scripture', () => {
    render(<DidachePage />);
    const about = screen.getByRole('heading', { name: 'About this text' }).parentElement!;
    expect(about.textContent).toContain('It is an early Christian writing, not Scripture.');
    expect(about.textContent).toContain('English by M. B. Riddle');
    expect(screen.getByRole('heading', { name: 'About the links' })).toBeTruthy();
  });
});

/* Reading progress (docs/specs/020-reading-progress) */

const KEYS = 'fast-tracks.progress.user-1.didache.';
const HOW_TO_BEGIN = 'Check off each chapter when you have read it.';
const IN_BROWSER = 'Your progress is kept only in this browser. The school does not see it.';
const NOWHERE =
  'This browser is not keeping your progress. Your checks will be gone when you close this ' +
  'page or load it again.';
const IN_SUPPORT = 'You are viewing the site as someone else. Checks you make here are not kept.';

const control = (c: number) =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: `I have read chapter ${c}` });
const check = (c: number) => fireEvent.click(control(c));
const mainCount = () => document.querySelector('.ft-main')!.textContent;
const beside = () => document.querySelector('.ft-row-count')?.textContent;
const spoken = () => document.querySelector('[aria-live="polite"]')!.textContent;
const marks = (where: string) => document.querySelectorAll(where).length;
const partCounts = () =>
  within(screen.getByRole('navigation', { name: 'Parts of the Didache' }))
    .getAllByRole('button')
    .map((button) => button.querySelector('.ft-part-count')?.textContent ?? '');
const readStop = (c: number) =>
  screen.getByRole('button', { name: `Chapter ${c}: ${CHAPTER_NAMES[c - 1]}, read` });
const chapterBar = () => screen.getByRole('navigation', { name: /^Chapters in/ });
const barEntry = (c: number) =>
  chapterBar().querySelectorAll('.dd-entry')[
    c - PARTS.find(({ from, to }) => c >= from && c <= to)!.from
  ]!;
const offer = () => screen.queryByRole('button', { name: /^Continue at/ });
const kept = (rest: string) =>
  JSON.parse(localStorage.getItem(KEYS + rest) ?? 'null') as {
    read?: boolean;
    section?: string;
  } | null;
/** A check kept from an earlier visit. */
const keep = (...chapters: number[]) =>
  chapters.forEach((c) =>
    localStorage.setItem(`${KEYS}read.${c}`, '{"v":1,"read":true,"at":"2026-12-28T15:00:00.000Z"}'),
  );
const keepLast = (section: string) =>
  localStorage.setItem(
    `${KEYS}last`,
    JSON.stringify({ v: 1, section, at: '2026-12-28T15:00:00.000Z' }),
  );

describe('checking off a chapter', () => {
  const chapters = CHAPTERS.map(({ n }) => n);

  it.each(chapters)('shows chapter %i as read in every place, and undoes it', (c) => {
    render(<DidachePage />);
    fireEvent.click(stop(c));
    const part = PARTS.findIndex(({ from, to }) => c >= from && c <= to);
    const size = PARTS[part]!.to - PARTS[part]!.from + 1;
    const name = CHAPTER_NAMES[c - 1]!;
    const box = () => chapterBar().querySelector('.dd-box')!;

    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(control(c).checked).toBe(false);
    expect(marks('.didache .ft-mark, .ft-stop-marks circle')).toBe(0);

    check(c);
    expect(control(c).checked).toBe(true);
    // The heading, in words.
    expect(
      screen.getByRole('heading', { level: 2, name: `Chapter ${c} Read ${name}` }),
    ).toBeTruthy();
    // The entry in the chapter bar, and the phone's box.
    expect(barEntry(c).textContent).toBe(`Chapter ${c} ${name}, read`);
    expect(marks('.dd-entries .ft-mark')).toBe(1);
    expect(box().textContent).toContain(`${name}, read`);
    expect(box().querySelector('.ft-mark')).toBeTruthy();
    // The stop in the picture.
    expect(readStop(c)).toBeTruthy();
    expect(marks('.ft-stop-marks circle')).toBe(1);
    // The counts.
    expect(partCounts()[part]).toBe(size === 1 ? 'All read' : `1 of ${size} read`);
    expect(partCounts().filter(Boolean)).toHaveLength(1);
    expect(mainCount()).toBe('1 of 16 chapters read');
    expect(beside()).toBe('1 of 16 chapters read');

    check(c);
    expect(control(c).checked).toBe(false);
    expect(chapterHeading(c)).toBeTruthy();
    expect(stop(c)).toBeTruthy();
    expect(barEntry(c).textContent).toBe(`Chapter ${c} ${name}`);
    expect(box().textContent).not.toContain(', read');
    expect(marks('.didache .ft-mark, .ft-stop-marks circle')).toBe(0);
    expect(partCounts().filter(Boolean)).toEqual([]);
    expect(mainCount()).toBe('0 of 16 chapters read');
    expect(kept(`read.${c}`)?.read).toBe(false);
  });

  it('counts a part and the whole from none to all, with no celebration', () => {
    render(<DidachePage />);
    expect(mainCount()).toBe('0 of 16 chapters read');
    expect(screen.getByText(HOW_TO_BEGIN)).toBeTruthy();
    expect(partCounts()).toEqual(['', '', '', '']);
    press('Read it all');
    check(1);
    check(7);
    expect(mainCount()).toBe('2 of 16 chapters read');
    expect(screen.queryByText(HOW_TO_BEGIN)).toBeNull();
    expect(partCounts()).toEqual(['1 of 6 read', '1 of 4 read', '', '']);
    for (const c of chapters.filter((n) => n !== 1 && n !== 7)) check(c);
    expect(mainCount()).toBe('All 16 chapters read');
    expect(partCounts()).toEqual(['All read', 'All read', 'All read', 'All read']);
    expect(marks('.ft-main .ft-mark')).toBe(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    // One undo ends it.
    check(16);
    expect(mainCount()).toBe('15 of 16 chapters read');
    expect(marks('.ft-main .ft-mark')).toBe(0);
  });

  it('leaves the focus and the chapter where they are', () => {
    render(<DidachePage />);
    fireEvent.click(stop(8));
    control(8).focus();
    check(8);
    expect(document.activeElement).toBe(control(8));
    expect(screen.getByRole('button', { name: `On to 9: ${CHAPTER_NAMES[8]}` })).toBeTruthy();
    expect(presentStops()).toEqual([readStop(8).getAttribute('aria-label')]);
  });

  it('speaks the new count after a check or undo, and not on moving', () => {
    render(<DidachePage />);
    // One element for the whole page, and not a "status", which is the search's.
    expect(marks('[aria-live]')).toBe(1);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(spoken()).toBe('');
    check(1);
    expect(spoken()).toBe('1 of 16 chapters read');
    check(1);
    expect(spoken()).toBe('0 of 16 chapters read');
    check(1);
    press(`On to 2: ${CHAPTER_NAMES[1]}`);
    expect(spoken()).toBe('');
    press('Read it all');
    expect(spoken()).toBe('');
    check(3);
    expect(spoken()).toBe('2 of 16 chapters read');
    expect(beside()).toBeUndefined();
    expect(marks('[aria-live]')).toBe(1);
  });

  it('marks nothing by reading everything', () => {
    render(<DidachePage />);
    for (let c = 2; c <= 16; c += 1) press(`On to ${c}: ${CHAPTER_NAMES[c - 1]}`);
    press('Read it all');
    expect(screen.getAllByRole('checkbox')).toHaveLength(16);
    expect(screen.queryAllByRole('checkbox', { checked: true })).toEqual([]);
    expect(mainCount()).toBe('0 of 16 chapters read');
    expect(Object.keys(localStorage)).toEqual([`${KEYS}last`]);
  });

  it('neither shows nor counts a kept chapter that is not there, and keeps it', () => {
    keep(17, 2);
    render(<DidachePage />);
    expect(mainCount()).toBe('1 of 16 chapters read');
    press('Read it all');
    check(3);
    expect(mainCount()).toBe('2 of 16 chapters read');
    expect(kept('read.17')?.read).toBe(true);
  });
});

describe('the last chapter and the offer to continue', () => {
  it.each([
    ['a chapter bar entry', () => fireEvent.click(barEntry(4)), '4'],
    ['a stop', () => fireEvent.click(stop(9)), '9'],
    ['a part', () => fireEvent.click(part(/^How to be a church/)), '11'],
    [
      'a part in "Read it all"',
      () => {
        press('Read it all');
        fireEvent.click(part(/^How it ends/));
      },
      '16',
    ],
    ['On', () => press(`On to 2: ${CHAPTER_NAMES[1]}`), '2'],
    [
      'Back',
      () => {
        press(`On to 2: ${CHAPTER_NAMES[1]}`);
        press('Back to 1');
      },
      '1',
    ],
    [
      'a search result',
      () => {
        type('trumpet');
        fireEvent.click(document.querySelector('.found button')!);
      },
      '16',
    ],
  ])('is set by %s', (_name, choose, section) => {
    render(<DidachePage />);
    choose();
    expect(kept('last')?.section).toBe(section);
  });

  it('is not set by arriving, by "Read it all" and leaving it, or by a check', () => {
    render(<DidachePage />);
    check(1);
    press('Read it all');
    check(5);
    press('Go stop by stop');
    press('Begin the walk');
    expect(kept('last')).toBeNull();
  });

  it('is offered on return, and choosing the offer is like choosing the chapter', () => {
    keep(1, 2, 3, 4);
    keepLast('9');
    render(<DidachePage />);
    const found = offer()!;
    expect(found.textContent).toBe('Continue at chapter 9');
    expect(found.className).toBe('button-primary');
    expect(found.parentElement!.querySelector('p')!.textContent).toBe(
      'The Thanksgiving. 4 of 16 chapters read.',
    );
    // Under "Start here", directly after its first paragraph.
    expect(document.querySelector('.dd-lead')!.nextElementSibling).toBe(found.parentElement);
    // The page opens as today: it does not go there by itself.
    expect(document.querySelector('.ch')!.id).toBe('ch-1-title');
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(found);
    expect(document.activeElement).toBe(chapterHeading(9));
    expect(presentStops()).toEqual([stop(9).getAttribute('aria-label')]);
    expect(offer()).toBeNull();
  });

  it('is offered for the chapter already open too', () => {
    keepLast('1');
    render(<DidachePage />);
    fireEvent.click(offer()!);
    expect(document.activeElement).toBe(chapterHeading(1));
    expect(kept('last')?.section).toBe('1');
  });

  it('stays through "Read it all", until a chapter is chosen', () => {
    keepLast('9');
    render(<DidachePage />);
    press('Read it all');
    press('Go stop by stop');
    expect(offer()).toBeTruthy();
    fireEvent.click(stop(2));
    expect(offer()).toBeNull();
  });

  it.each(['17', '0', 'III.11', '09'])('is not made for "%s", which is no chapter', (section) => {
    keepLast(section);
    render(<DidachePage />);
    expect(offer()).toBeNull();
  });

  it('is not made on a first visit', () => {
    render(<DidachePage />);
    expect(offer()).toBeNull();
  });
});

describe('where the progress is kept', () => {
  it('is said under the count, before the first check', () => {
    render(<DidachePage />);
    expect(screen.getByText(IN_BROWSER)).toBeTruthy();
    expect(screen.queryByText(NOWHERE)).toBeNull();
    const counts = document.querySelector('.ft-counts')!;
    expect(counts.previousElementSibling).toBe(document.querySelector('.scene'));
    expect(counts.nextElementSibling?.nextElementSibling).toBe(
      screen.getByRole('navigation', { name: 'Parts of the Didache' }),
    );
  });

  it('is said when the browser keeps nothing, and every chapter opens', () => {
    account = 'blocked-reader';
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    render(<DidachePage />);
    expect(screen.getByText(NOWHERE)).toBeTruthy();
    for (let c = 1; c <= 16; c += 1) {
      fireEvent.click(stop(c));
      expect(chapterHeading(c)).toBeTruthy();
    }
    check(16);
    expect(mainCount()).toBe('1 of 16 chapters read');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is said in a support view, which shows nothing that is kept', () => {
    keep(1, 2);
    keepLast('9');
    supportView = true;
    render(<DidachePage />);
    expect(screen.getByText(IN_SUPPORT)).toBeTruthy();
    expect(mainCount()).toBe('0 of 16 chapters read');
    expect(offer()).toBeNull();
    check(1);
    expect(mainCount()).toBe('1 of 16 chapters read');
  });

  it('is explained at the end of the page, beside the other two parts', () => {
    render(<DidachePage />);
    const about = screen.getByRole('heading', { level: 2, name: 'Your progress' }).parentElement!;
    expect(about.querySelector('p')!.textContent).toBe(
      'The green checks show the chapters you said you have read. They are kept in this browser, ' +
        'on this device only, so they do not show on your other devices. Each person who signs ' +
        'in here sees only their own. Clearing this browser’s data removes them, and some ' +
        'browsers remove them if you do not visit for a while. On an iPhone, the app on your home ' +
        'screen and Safari each keep their own.',
    );
    expect(about.parentElement!.children).toHaveLength(3);
  });

  it('stores nothing but the progress and the choice of Bible site', () => {
    render(<DidachePage />);
    fireEvent.click(stop(3));
    check(3);
    type('trumpet');
    press('Read it all');
    fireEvent.click(screen.getAllByRole('button', { name: 'Note 1' })[0]!);
    fireEvent.change(screen.getByRole('combobox', { name: 'Open Bible links in' }), {
      target: { value: 'youversion' },
    });
    expect(Object.keys(localStorage).sort()).toEqual([
      'fast-tracks.bible-site',
      `${KEYS}last`,
      `${KEYS}read.3`,
    ]);
  });
});
