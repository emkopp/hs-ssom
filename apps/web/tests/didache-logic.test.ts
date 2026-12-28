// Search, the cutting of a verse, Bible links, and the kept choice (docs/specs/016-fast-tracks
// FR-010, FR-014; data-model.md AP-2).
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bibleUrl,
  chapterRefs,
  labelOf,
  verseRefs,
} from '../src/features/fast-tracks/didache/bible.ts';
import { ranges, search, terms } from '../src/features/fast-tracks/didache/search.ts';
import { TOPICS } from '../src/features/fast-tracks/didache/study.ts';
import { CHAPTERS } from '../src/features/fast-tracks/didache/text.ts';
import { cutVerse, type VersePart } from '../src/features/fast-tracks/didache/verse.ts';

describe('search words', () => {
  it('splits on spaces, keeps quoted words together, and uses the text’s apostrophe', () => {
    expect(terms('Fast "two  ways"  God\'s')).toEqual(['fast', 'two  ways', 'god’s']);
    expect(terms('“two ways”')).toEqual(['two ways']);
  });

  it.each(['', '   ', 'a', '"a"', '""'])('looks for nothing with %j', (query) => {
    expect(terms(query)).toEqual([]);
    expect(search(query)).toEqual([]);
  });

  it('matches only from the start of a word', () => {
    expect(ranges('Fasting is fast. Breakfast.', ['fast'])).toEqual([
      [0, 4],
      [11, 15],
    ]);
  });
});

describe('search', () => {
  const textOf = ({ c, v }: { c: number; v: number }) =>
    CHAPTERS[c - 1]!.verses[v - 1]!.text.toLowerCase();

  it('lists every verse that has all the words, in the order of the text', () => {
    const found = search('life death');
    expect(found[0]).toEqual({ c: 1, v: 1 });
    expect(found.length).toBeGreaterThan(0);
    for (const place of found) {
      expect(textOf(place)).toMatch(/\blife/);
      expect(textOf(place)).toMatch(/\bdeath/);
    }
    const all = CHAPTERS.flatMap((chapter) =>
      chapter.verses.map((verse) => ({ c: chapter.n, v: verse.n })),
    ).filter((place) => /\blife/.test(textOf(place)) && /\bdeath/.test(textOf(place)));
    expect(found).toEqual(all);
  });

  it('matches quoted words exactly', () => {
    expect(search('"life and death"')).toEqual([]);
    expect(search('life death')).toContainEqual({ c: 1, v: 1 });
    expect(search('"one of life and one of death"')).toEqual([{ c: 1, v: 1 }]);
  });

  it('finds nothing for words that are not there', () => {
    expect(search('zebra')).toEqual([]);
  });
});

/** The verse as the reader sees it, with a sign for each note button. */
const shown = (parts: VersePart[]) =>
  parts.map((part) => (part.kind === 'text' ? part.text : `[${part.note}]`)).join('');

describe('a verse', () => {
  it('keeps every character, with each note number at its place', () => {
    for (const chapter of CHAPTERS) {
      for (const verse of chapter.verses) {
        const parts = cutVerse(chapter.n, verse.n, { query: 'the' });
        const text = parts.map((part) => (part.kind === 'text' ? part.text : '')).join('');
        expect(text).toBe(verse.text);
        let at = 0;
        const places: [number, number][] = [];
        for (const part of parts) {
          if (part.kind === 'note') places.push([at, part.note]);
          else at += part.text.length;
        }
        expect(places).toEqual(verse.marks);
      }
    }
  });

  it('has bold key phrases and marked matches', () => {
    const parts = cutVerse(1, 1, { query: 'life' });
    const marked = parts.filter((part) => part.kind === 'text' && part.hit);
    expect(marked.map((part) => (part.kind === 'text' ? part.text : ''))).toEqual(['life']);
    expect(marked[0]).toMatchObject({ bold: true });
    for (const phrase of TOPICS.flatMap((topic) => topic.say)) {
      const bold = cutVerse(phrase.c, phrase.v)
        .map((part) => (part.kind === 'text' && part.bold ? part.text : ''))
        .join('');
      expect(bold).toContain(phrase.t);
    }
  });

  it('can be without note numbers', () => {
    expect(shown(cutVerse(1, 1))).toContain('[1]');
    expect(cutVerse(1, 1, { notes: false }).some((part) => part.kind === 'note')).toBe(false);
  });
});

describe('a Bible reference', () => {
  const one = { b: 'Matthew', c: 7, v: '13' };
  const several = { b: 'Matthew', c: 6, v: '5, 9-13' };
  const chapters = { b: 'Matthew', c: 5, v: '', e: 7 };
  const tobit = { b: 'Tobit', c: 4, v: '15' };
  const sirach = { b: 'Sirach', c: 2, v: '4' };
  const gateway = (search: string, version: string) =>
    `https://www.biblegateway.com/passage/?search=${search}&version=${version}`;

  it('is written with its verses, or with its range of chapters', () => {
    expect([one, several, chapters, { b: 'Psalm', c: 2, v: '' }].map(labelOf)).toEqual([
      'Matthew 7:13',
      'Matthew 6:5, 9–13',
      'Matthew 5–7',
      'Psalm 2',
    ]);
  });

  it('opens at Bible Gateway', () => {
    expect(bibleUrl(one, 'gateway')).toBe(gateway('Matthew+7%3A13', 'KJV'));
    expect(bibleUrl(several, 'gateway')).toBe(gateway('Matthew+6%3A5%2C9-13', 'KJV'));
    expect(bibleUrl(chapters, 'gateway')).toBe(gateway('Matthew+5-7', 'KJV'));
    expect(bibleUrl({ b: '1 John', c: 4, v: '1' }, 'gateway')).toBe(gateway('1+John+4%3A1', 'KJV'));
  });

  it('opens at YouVersion, with the first run of verses', () => {
    expect(bibleUrl(one, 'youversion')).toBe('https://www.bible.com/bible/1/MAT.7.13.KJV');
    expect(bibleUrl(several, 'youversion')).toBe('https://www.bible.com/bible/1/MAT.6.5.KJV');
    expect(bibleUrl(chapters, 'youversion')).toBe('https://www.bible.com/bible/1/MAT.5.KJV');
  });

  it.each([tobit, sirach])('of $b always opens at Bible Gateway', (ref) => {
    for (const site of ['gateway', 'youversion'] as const) {
      expect(bibleUrl(ref, site)).toBe(gateway(`${ref.b}+${ref.c}%3A${ref.v}`, 'NRSVUE'));
    }
  });

  it('is listed once for a verse and for a chapter', () => {
    expect(verseRefs(1, 1).map(labelOf)).toEqual([
      'Deuteronomy 30:15, 19',
      'Jeremiah 21:8',
      'Matthew 7:13, 14',
    ]);
    const labels = chapterRefs(1).map(labelOf);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.length).toBeGreaterThan(3);
  });
});

describe('the choice of Bible site', () => {
  /** As a new visit: nothing is remembered but what the browser stored. */
  async function fresh() {
    vi.resetModules();
    return import('../src/features/fast-tracks/didache/bible.ts');
  }
  const KEY = 'fast-tracks.bible-site';

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('is Bible Gateway at first', async () => {
    expect((await fresh()).readBibleSite()).toBe('gateway');
  });

  it('is stored, and read at the next visit', async () => {
    (await fresh()).saveBibleSite('youversion');
    expect(localStorage.getItem(KEY)).toBe('youversion');
    expect((await fresh()).readBibleSite()).toBe('youversion');
  });

  it('is Bible Gateway when nonsense is stored', async () => {
    localStorage.setItem(KEY, 'something else');
    expect((await fresh()).readBibleSite()).toBe('gateway');
  });

  it('lasts while the page is open when the browser refuses to store it', async () => {
    const refuse = () => {
      throw new DOMException('refused', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const bible = await fresh();
    expect(bible.readBibleSite()).toBe('gateway');
    bible.saveBibleSite('youversion');
    expect(bible.readBibleSite()).toBe('youversion');
  });
});
