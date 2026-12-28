// Bible references: how one is written, where it leads at either Bible site, and which of the
// two the reader chose, which is kept on their device only.
import type { BibleRef, Book, Chapter } from './books.ts';

export type BibleSite = 'gateway' | 'youversion';

/** What a link needs. */
export type Reference = Pick<BibleRef, 'b' | 'c' | 'v'>;

/** YouVersion's codes. A book without one opens at Bible Gateway. */
const USFM: Readonly<Record<string, string>> = {
  Genesis: 'GEN',
  Exodus: 'EXO',
  Leviticus: 'LEV',
  Numbers: 'NUM',
  Deuteronomy: 'DEU',
  Joshua: 'JOS',
  Judges: 'JDG',
  Ruth: 'RUT',
  '1 Samuel': '1SA',
  '2 Samuel': '2SA',
  '1 Kings': '1KI',
  '2 Kings': '2KI',
  '1 Chronicles': '1CH',
  '2 Chronicles': '2CH',
  Ezra: 'EZR',
  Nehemiah: 'NEH',
  Job: 'JOB',
  Psalm: 'PSA',
  Proverbs: 'PRO',
  Ecclesiastes: 'ECC',
  'Song of Songs': 'SNG',
  Isaiah: 'ISA',
  Jeremiah: 'JER',
  Lamentations: 'LAM',
  Ezekiel: 'EZK',
  Daniel: 'DAN',
  Hosea: 'HOS',
  Joel: 'JOL',
  Amos: 'AMO',
  Jonah: 'JON',
  Micah: 'MIC',
  Nahum: 'NAM',
  Habakkuk: 'HAB',
  Zephaniah: 'ZEP',
  Haggai: 'HAG',
  Zechariah: 'ZEC',
  Malachi: 'MAL',
  Matthew: 'MAT',
  Mark: 'MRK',
  Luke: 'LUK',
  John: 'JHN',
  Acts: 'ACT',
  Romans: 'ROM',
  '1 Corinthians': '1CO',
  '2 Corinthians': '2CO',
  Galatians: 'GAL',
  Ephesians: 'EPH',
  Philippians: 'PHP',
  Colossians: 'COL',
  '1 Thessalonians': '1TH',
  '2 Thessalonians': '2TH',
  '1 Timothy': '1TI',
  '2 Timothy': '2TI',
  Titus: 'TIT',
  Hebrews: 'HEB',
  James: 'JAS',
  '1 Peter': '1PE',
  '2 Peter': '2PE',
  '1 John': '1JN',
  '2 John': '2JN',
  '3 John': '3JN',
  Jude: 'JUD',
  Revelation: 'REV',
};

/** For example "Genesis 3" or "1 Timothy 2:5". */
export const labelOf = ({ b, c, v }: Reference) =>
  `${b} ${c}${v ? `:${v.replace(/-/g, '–')}` : ''}`;

export function bibleUrl({ b, c, v }: Reference, site: BibleSite): string {
  const code = USFM[b];
  if (site === 'youversion' && code) {
    // YouVersion opens one run of verses, so the first is used.
    const first = v.split(',')[0];
    return `https://www.bible.com/bible/1/${code}.${c}${first ? `.${first}` : ''}.KJV`;
  }
  const searched = encodeURIComponent(`${b} ${c}${v ? `:${v}` : ''}`).replace(/%20/g, '+');
  return `https://www.biblegateway.com/passage/?search=${searched}&version=KJV`;
}

/** The references of a chapter's Bible notes, in order, without repeats. */
export function chapterRefs(book: Book, chapter: Chapter): BibleRef[] {
  const found = new Map<string, BibleRef>();
  for (const passage of chapter.s) {
    for (const [, kind, number] of passage.marks) {
      if (kind !== 'b') continue;
      for (const part of book.refs[number] ?? []) {
        if (typeof part !== 'string' && !found.has(labelOf(part))) found.set(labelOf(part), part);
      }
    }
  }
  return [...found.values()];
}

/** This fast track's own choice. */
export const BIBLE_SITE_KEY = 'fast-tracks.irenaeus.bible-site';

/** Kept while the page is open, for a browser that stores nothing. */
let chosen: BibleSite | undefined;

/** Anything else that is stored, or no storage, means Bible Gateway. */
export function readBibleSite(): BibleSite {
  if (chosen) return chosen;
  try {
    return localStorage.getItem(BIBLE_SITE_KEY) === 'youversion' ? 'youversion' : 'gateway';
  } catch {
    return 'gateway';
  }
}

export function saveBibleSite(site: BibleSite) {
  chosen = site;
  try {
    localStorage.setItem(BIBLE_SITE_KEY, site);
  } catch {
    // Storage is off: the choice lasts until the page is closed.
  }
}
