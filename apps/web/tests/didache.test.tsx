// The Didache page (specs/016-fast-tracks FR-010, FR-013, FR-014; contracts/pages.md "The
// Didache page"). The browser tests cover the pointer, the keyboard, and narrow screens.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DidachePage from '../src/features/fast-tracks/didache/didache-page.tsx';
import { CHAPTER_NAMES } from '../src/features/fast-tracks/didache/study.ts';
import { CHAPTERS } from '../src/features/fast-tracks/didache/text.ts';

afterEach(() => {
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
