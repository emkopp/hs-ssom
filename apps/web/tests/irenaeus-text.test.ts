// The text of the Irenaeus fast track arrived whole and unchanged
// (specs/017-irenaeus FR-005 to FR-007, FR-015; data-model.md "Checks").
import { describe, expect, it } from 'vitest';
import { STOPS, STUDY, PARTS } from '../src/features/fast-tracks/irenaeus/study.ts';
import { BOOKS } from './irenaeus-books.ts';

const EXPECTED = [
  [32, 153, 36_611, 210, 121, '6267750210e779c494e52efde4b4db29ea5981ddbe8980b06fb0979d446242fd'],
  [36, 176, 47_036, 228, 94, 'a58b03fd1496a69d958d3882e6d8d24e566c350b2498b5f64160f2cb9958d615'],
  [26, 125, 39_666, 132, 352, '70a9125eaae075862d764b19cf103e5689970904d28bce64c79f1225ddad3393'],
  [42, 181, 54_584, 154, 497, 'b9149d50f01ac84ac6293ae850fcd67a4d4cec155dc2303f99e3f89ad247639a'],
  [37, 109, 36_338, 62, 286, '5b52b2a86b71fcce79afcbd5d5c31ea806220fed26d2b2276ea3649fbf3e0678'],
] as const;

async function sha256(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((one) => one.toString(16).padStart(2, '0')).join('');
}

const passages = (book: (typeof BOOKS)[number]) => book.chapters.flatMap((chapter) => chapter.s);
const sum = (numbers: number[]) => numbers.reduce((total, one) => total + one, 0);
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const chapterAt = (b: number, c: number) => BOOKS[b - 1]!.chapters.find((one) => one.n === c);
const passageAt = (b: number, c: number, s: number) =>
  chapterAt(b, c)?.s.find((one) => one.n === s);

describe('the five books', () => {
  it.each(EXPECTED.map((row, index) => [index + 1, ...row] as const))(
    'Book %i arrived whole',
    async (n, chapters, count, wordCount, notes, refs, checksum) => {
      const book = BOOKS[n - 1]!;
      expect(book.n).toBe(n);
      expect(book.chapters).toHaveLength(chapters);
      expect(passages(book)).toHaveLength(count);
      expect(sum(passages(book).map((one) => words(one.text)))).toBe(wordCount);
      expect(Object.keys(book.notes)).toHaveLength(notes);
      expect(Object.keys(book.refs)).toHaveLength(refs);
      expect(await sha256(book)).toBe(checksum);
    },
  );

  it('has the totals', () => {
    expect(BOOKS).toHaveLength(5);
    const chapters = BOOKS.flatMap((book) => book.chapters);
    expect(chapters.filter((one) => one.n === 0)).toHaveLength(5);
    expect(chapters.filter((one) => one.n > 0)).toHaveLength(168);
    expect(sum(BOOKS.map((book) => passages(book).length))).toBe(744);
    expect(sum(BOOKS.flatMap((book) => passages(book).map((one) => words(one.text))))).toBe(
      214_235,
    );
    expect(sum(BOOKS.map((book) => Object.keys(book.notes).length))).toBe(786);
    const marks = BOOKS.flatMap((book) => passages(book).flatMap((one) => one.marks));
    expect(marks.filter(([, kind]) => kind === 'n')).toHaveLength(787);
    const refs = BOOKS.flatMap((book) => Object.values(book.refs));
    expect(refs).toHaveLength(1350);
    const links = refs.map((parts) => parts.filter((part) => typeof part !== 'string').length);
    expect(sum(links)).toBe(1408);
    expect(links.filter((count) => count === 0)).toHaveLength(21);
  });

  it('numbers no passage twice within a chapter', () => {
    for (const chapter of BOOKS.flatMap((book) => book.chapters)) {
      expect(new Set(chapter.s.map((one) => one.n)).size).toBe(chapter.s.length);
    }
  });

  it('has a note for every marker, and a marker for every note but one', () => {
    const unmarked: string[] = [];
    for (const book of BOOKS) {
      const marked = { n: new Set<number>(), b: new Set<number>() };
      for (const passage of passages(book)) {
        for (const [at, kind, number] of passage.marks) {
          expect(at).toBeLessThanOrEqual(passage.text.length);
          expect((kind === 'n' ? book.notes : book.refs)[number]).toBeDefined();
          marked[kind].add(number);
        }
      }
      for (const [kind, all] of [
        ['n', book.notes],
        ['b', book.refs],
      ] as const) {
        for (const number of Object.keys(all).map(Number)) {
          if (!marked[kind].has(number)) unmarked.push(`${book.n} ${kind} ${number}`);
        }
      }
    }
    expect(unmarked).toEqual(['2 n 4']);
  });
});

describe('the study data', () => {
  it('arrived unchanged, without any file field', async () => {
    expect(await sha256(STUDY)).toBe(
      '11b79103fa33b1d8690478898ffd32780a63c400b11a7961c8487dae54445028',
    );
    expect(STUDY.topics).toHaveLength(15);
    expect(JSON.stringify(STUDY)).not.toContain('"file"');
  });

  it('has every key phrase in the passage it names', () => {
    for (const topic of STUDY.topics) {
      for (const { at, t } of topic.say) expect(passageAt(...at)?.text).toContain(t);
    }
  });

  it('names only passages that exist', () => {
    for (const topic of STUDY.topics) {
      for (const at of topic.where) expect(passageAt(...at), at.join('.')).toBeDefined();
    }
    for (const stop of STOPS) expect(passageAt(...stop.at), stop.topic).toBeDefined();
  });

  it('has nine stops in order, each with a topic, and a part for each book', () => {
    expect(STOPS.map((one) => one.topic)).toEqual([
      'mosaic',
      'one-faith',
      'one-god',
      'apostles',
      'christ',
      'law',
      'glory',
      'resurrection',
      'new-creation',
    ]);
    for (const stop of STOPS) {
      expect(STUDY.topics.some((topic) => topic.id === stop.topic)).toBe(true);
    }
    expect(PARTS.map((part) => STOPS[part.from]!.at[0])).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('the folder', () => {
  const sources = import.meta.glob<string>('../src/features/fast-tracks/irenaeus/**/*', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('names no file, folder, or address of a person', () => {
    expect(Object.keys(sources).length).toBe(20);
    for (const [name, source] of Object.entries(sources)) {
      // Web addresses are not places on a computer, and this repository's own spec documents
      // are public.
      const text = source
        .replace(/https?:\/\/[^\s'"`]+/g, '')
        .replace(/(specs\/[\w-]+\/)?(spec|plan|data-model)\.md/g, '');
      expect(text, name).not.toMatch(/\.md\b|extra-reading|\bfile:\s/);
      expect(text, name).not.toMatch(/\b[A-Za-z]:[\\/]|\/(Users|home)\/|[\w-]+\/[\w-]+\/[\w-]+\//);
      expect(text, name).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    }
  });
});
