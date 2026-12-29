// The text of the Irenaeus fast track arrived whole and unchanged
// (docs/specs/017-irenaeus FR-005 to FR-007, FR-015; data-model.md "Checks").
import { describe, expect, it } from 'vitest';
import subtitlesDocument from '../../../docs/specs/018-irenaeus-chapters/subtitles.md?raw';
import {
  ASIDES,
  CARE,
  STOPS,
  STUDY,
  PARTS,
  topicOf,
} from '../src/features/fast-tracks/irenaeus/study.ts';
import { SUBTITLES } from '../src/features/fast-tracks/irenaeus/subtitles.ts';
import { BOOKS } from './irenaeus-books.ts';

const EXPECTED = [
  [32, 153, 36_611, 210, 121, '65128fa04cb06508dcfe81fd90a7579aa3e4a8d889100556417f602069e0e68a'],
  [36, 176, 47_036, 228, 94, '20fc9e321060d429e7105288df99c037bb435feac617549c151625284c58689e'],
  [26, 126, 39_664, 132, 352, 'ec4ea1eb85e9c5c2e51e2b0349034c595fae2437f8544dc3468db7bf0c909894'],
  [42, 181, 54_584, 154, 497, '0d630c3d5e92580a4ee4425b656be139f46f285e211192b14a7094d33461c75b'],
  [37, 109, 36_338, 62, 286, '3b86b98efcc96277e8f053eefdebe05b36416534e2579a5ad1e3d171f9705d1c'],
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
    expect(sum(BOOKS.map((book) => passages(book).length))).toBe(745);
    expect(sum(BOOKS.flatMap((book) => passages(book).map((one) => words(one.text))))).toBe(
      214_233,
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

  // The two faults the owner had corrected (docs/specs/017-irenaeus/correct-faults.mjs).
  it('numbers III.22.2 by itself, and III.18.1 once', () => {
    expect(chapterAt(3, 22)!.s.map((one) => one.n)).toEqual([1, 2, 3, 4]);
    expect(passageAt(3, 22, 1)!.text).toMatch(/Jesus Christ our Lord\.”$/);
    expect(passageAt(3, 22, 2)!.text).toMatch(/^Superfluous, too, in that case/);
    expect(passageAt(3, 22, 2)!.marks[0]).toEqual([0, 'n', 111]);
    expect(passageAt(3, 18, 1)!.text).toMatch(/^As it has been clearly demonstrated/);
    expect(passageAt(3, 18, 1)!.marks[0]).toEqual([0, 'n', 89]);
  });

  it('cuts Book V’s Bible note 43 into its two passages', () => {
    const parts = BOOKS[4]!.refs['43']!;
    expect(parts.map((part) => (typeof part === 'string' ? part : part.t)).join('')).toBe(
      '1 Cor. ii. 14, 1 Cor. iii. 1, etc.',
    );
    expect(parts.filter((part) => typeof part !== 'string')).toMatchObject([
      { b: '1 Corinthians', c: 2, v: '14' },
      { b: '1 Corinthians', c: 3, v: '1' },
    ]);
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

describe('web markup', () => {
  const texts = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : value && typeof value === 'object'
        ? Object.values(value).flatMap(texts)
        : [];

  it.each([
    ['a link', /\]\(|\(#/],
    ['a web address', /https?:|www\./],
    ['a footnote of a web page', /cite_?note/i],
    ['a character written as code', /&#?\w+;/],
    ['a backslash', /\\/],
    ['a tag', /<\/?[a-z]/i],
  ])('is not left in the text, the notes, or the study data: %s', (_name, markup) => {
    expect(texts([BOOKS, STUDY]).filter((text) => markup.test(text))).toEqual([]);
  });
});

describe('the study data', () => {
  it('arrived unchanged, without any file field', async () => {
    expect(await sha256(STUDY)).toBe(
      '9dfd26b7b8a66a3c9141ea0ac1022d3736cdf89feacc99041aaa0ff6ace0dc52',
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

describe('the box without a topic', () => {
  it('has the approved words', () => {
    expect(CARE.text).toBe(
      'Irenaeus speaks here of “the Jews” as one guilty people whom God has rejected. Words like ' +
        'these were later used to excuse cruelty to Jewish people. Set them beside Romans 11, ' +
        'where Paul says that God has not cast away his people, and warns Gentile believers not ' +
        'to boast.',
    );
  });

  it('stands at five chapters that have no topic, each of which speaks of the Jews', () => {
    expect(CARE.at).toEqual([
      [3, 21],
      [4, 4],
      [4, 18],
      [4, 28],
      [4, 36],
    ]);
    const noted = [...STOPS, ...ASIDES].map(({ at }) => `${at[0]}.${at[1]}`);
    for (const [b, c] of CARE.at) {
      expect(noted).not.toContain(`${b}.${c}`);
      expect(
        chapterAt(b, c)!
          .s.map((one) => one.text)
          .join(' '),
      ).toContain('Jews');
    }
  });
});

describe('the short subtitles', () => {
  /** For each book, the number and the bold column of its table in the approved document. */
  const approved = subtitlesDocument
    .split(/^## Book [IV]+:.*$/m)
    .slice(1)
    .map((table) =>
      [...table.matchAll(/^\| (Preface|\d+) \|[^|]*\| \*\*(.+?)\*\* \|/gm)].map(
        ([, number, subtitle]) => [number === 'Preface' ? 0 : Number(number), subtitle!] as const,
      ),
    );

  it('are the 173 approved ones, word for word', () => {
    expect(approved.flat()).toHaveLength(173);
    expect(SUBTITLES).toEqual(approved.map((rows) => rows.map(([, subtitle]) => subtitle)));
  });

  it('are one for each chapter and preface, at its number, no two alike in a book', () => {
    expect(SUBTITLES.map((list) => list.length)).toEqual([32, 36, 26, 42, 37]);
    BOOKS.forEach((book, index) => {
      const numbers = book.chapters.map((chapter) => chapter.n);
      expect(numbers).toEqual(SUBTITLES[index]!.map((_, n) => n));
      expect(approved[index]!.map(([n]) => n)).toEqual(numbers);
      expect(new Set(SUBTITLES[index]).size).toBe(numbers.length);
    });
  });
});

describe('the topics without a stop', () => {
  it('are the six of the spec, each beside its one chapter', () => {
    expect(ASIDES).toEqual([
      { topic: 'polycarp', at: [3, 3] },
      { topic: 'four', at: [3, 11] },
      { topic: 'eve-mary', at: [3, 22] },
      { topic: 'spirit', at: [3, 24] },
      { topic: 'adam', at: [4, 39] },
      { topic: 'tree', at: [5, 16] },
    ]);
  });

  it('with the stops, give each of the 15 topics one chapter of its own', () => {
    const all = [...STOPS, ...ASIDES];
    expect(all.map((one) => one.topic).sort()).toEqual(STUDY.topics.map((one) => one.id).sort());
    expect(new Set(all.map(({ at }) => `${at[0]}.${at[1]}`)).size).toBe(15);
  });

  it('stands beside a chapter that holds one of its key phrases', () => {
    for (const { topic, at } of ASIDES) {
      const phrases = topicOf(topic).say.filter(({ at: [b, c] }) => b === at[0] && c === at[1]);
      expect(phrases.length, topic).toBeGreaterThan(0);
      for (const phrase of phrases) {
        expect(passageAt(...phrase.at)?.text).toContain(phrase.t);
      }
    }
  });
});

describe('the folder', () => {
  const sources = import.meta.glob<string>('../src/features/fast-tracks/irenaeus/**/*', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('names no file, folder, or address of a person', () => {
    expect(Object.keys(sources).length).toBe(25);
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
