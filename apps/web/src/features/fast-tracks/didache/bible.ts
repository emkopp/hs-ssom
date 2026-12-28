// Bible references: how one is written, where it leads at either Bible site, and which of the
// two the reader chose, which is kept on their device only.
import { CHAPTERS, type BibleRef } from './text.ts';

export type BibleSite = 'gateway' | 'youversion';

/** What a link needs: a reference of a note has this much, and the study layer's can too. */
export type Passage = Pick<BibleRef, 'b' | 'c' | 'v' | 'e'>;

/** The books that both sites have. Tobit and Sirach are not among them. */
const USFM: Readonly<Record<string, string>> = {
  Exodus: 'EXO',
  Leviticus: 'LEV',
  Deuteronomy: 'DEU',
  Psalm: 'PSA',
  Proverbs: 'PRO',
  Isaiah: 'ISA',
  Jeremiah: 'JER',
  Daniel: 'DAN',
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
  Hebrews: 'HEB',
  James: 'JAS',
  '1 Peter': '1PE',
  '1 John': '1JN',
  Revelation: 'REV',
};

/** For example "Matthew 5–7" or "Acts 15:20, 29". */
export const labelOf = ({ b, c, v, e }: Passage) =>
  `${b} ${c}${e ? `–${e}` : v ? `:${v.replace(/-/g, '–')}` : ''}`;

export function bibleUrl({ b, c, v, e }: Passage, site: BibleSite): string {
  const code = USFM[b];
  if (site === 'youversion' && code) {
    // YouVersion opens one run of verses, so the first is used.
    const first = v.split(',')[0];
    return `https://www.bible.com/bible/1/${code}.${c}${first ? `.${first}` : ''}.KJV`;
  }
  const passage = `${b} ${c}${e ? `-${e}` : v ? `:${v.replace(/\s/g, '')}` : ''}`;
  const searched = encodeURIComponent(passage).replace(/%20/g, '+');
  return `https://www.biblegateway.com/passage/?search=${searched}&version=${code ? 'KJV' : 'NRSVUE'}`;
}

/** Without repeats of the same passage. */
function unique<T extends Passage>(refs: readonly T[]): T[] {
  return [...new Map(refs.map((ref) => [labelOf(ref), ref])).values()];
}

/** The references that the notes of one verse give. */
export function verseRefs(c: number, v: number): BibleRef[] {
  const chapter = CHAPTERS[c - 1];
  const marks = chapter?.verses[v - 1]?.marks ?? [];
  return unique(
    marks
      .flatMap(([, note]) => chapter?.notes[note] ?? [])
      .filter((part): part is BibleRef => typeof part !== 'string'),
  );
}

/** The references of all the verses of a chapter. */
export const chapterRefs = (c: number): BibleRef[] =>
  unique((CHAPTERS[c - 1]?.verses ?? []).flatMap((verse) => verseRefs(c, verse.n)));

export const BIBLE_SITE_KEY = 'fast-tracks.bible-site';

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
