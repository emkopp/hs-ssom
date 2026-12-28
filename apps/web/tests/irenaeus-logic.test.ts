// The plain parts of the Irenaeus page: loading a book, search, cutting a passage, and Bible
// links (docs/specs/017-irenaeus/plan.md D1 to D3; contracts/page.md).
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bibleUrl,
  BIBLE_SITE_KEY,
  chapterRefs,
  labelOf,
  readBibleSite,
  saveBibleSite,
} from '../src/features/fast-tracks/irenaeus/bible.ts';
import { addressOf, ADDRESSES, readAddress } from '../src/features/fast-tracks/irenaeus/address.ts';
import { bookQuery, fetchBook } from '../src/features/fast-tracks/irenaeus/books.ts';
import { boldRanges, citation, cut } from '../src/features/fast-tracks/irenaeus/passage.ts';
import {
  after,
  backWords,
  before,
  onWords,
  placeName,
  rowStart,
  stopAt,
  topicAt,
  type Place,
} from '../src/features/fast-tracks/irenaeus/places.ts';
import { ranges, search, terms } from '../src/features/fast-tracks/irenaeus/search.ts';
import { BOOKS, RAW_BOOKS } from './irenaeus-books.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const reply = (body: string, status = 200) => Promise.resolve(new Response(body, { status }));
const stubFetch = (...replies: (() => Promise<Response>)[]) => {
  const stub = vi.fn<typeof fetch>(() => replies.shift()!());
  vi.stubGlobal('fetch', stub);
  return stub;
};

describe('loading a book', () => {
  it.each([
    ['a refused answer', () => reply(RAW_BOOKS[0]!, 403)],
    ['an answer that is not JSON', () => reply('<!doctype html>')],
    ['another book', () => reply(RAW_BOOKS[1]!)],
    ['JSON that is no book', () => reply('{"n":1}')],
    ['no answer', () => Promise.reject(new TypeError('not fetched'))],
  ])('fails on %s', async (_name, answer) => {
    stubFetch(answer);
    await expect(fetchBook(1)).rejects.toThrow();
  });

  it('asks again after a failure, past what the browser remembers, and then no more', async () => {
    const stub = stubFetch(
      () => reply('', 500),
      () => reply(RAW_BOOKS[0]!),
    );
    const client = new QueryClient();
    const observer = new QueryObserver(client, { ...bookQuery(1), enabled: false });
    const stop = observer.subscribe(() => undefined);
    expect((await observer.refetch()).isError).toBe(true);
    expect((await observer.refetch()).data?.n).toBe(1);
    stop();
    expect(stub.mock.calls.map(([, init]) => init)).toEqual([{}, { cache: 'reload' }]);

    const again = new QueryObserver(client, bookQuery(1));
    again.subscribe(() => undefined)();
    expect(again.getCurrentResult().data?.n).toBe(1);
    expect(stub).toHaveBeenCalledTimes(2);
  });
});

describe('search', () => {
  it('searches nothing under 3 letters, not counting quotation marks', () => {
    expect(terms('of')).toEqual([]);
    expect(terms('"a b"')).toHaveLength(1);
    expect(terms('“ab”')).toEqual([]);
    expect(search(BOOKS, 'ox')).toEqual([]);
  });

  it('matches quoted words exactly, and takes a typed apostrophe as the printed one', () => {
    expect(terms("“Summed up” God's")).toEqual(['summed up', 'god’s']);
    const found = search(BOOKS, '"a beautiful image of a king"');
    expect(found.map(({ b, c, passage }) => citation(b, c, passage.n))).toEqual(['I.8.1']);
  });

  it('matches from the start of a word only', () => {
    expect(ranges('The churches of a church', ['church'])).toHaveLength(2);
    expect(ranges('church', ['urch'])).toEqual([]);
  });

  it('finds passages with every word, in all five books, in order', () => {
    const found = search(BOOKS, 'church apostles');
    expect(new Set(found.map((one) => one.b)).size).toBe(5);
    expect(found.every((one) => /apostles/i.test(one.passage.text))).toBe(true);
    expect([...found].sort((x, y) => x.b - y.b || x.c - y.c)).toEqual(found);
  });
});

describe('a passage', () => {
  const marked = (parts: ReturnType<typeof cut>) =>
    parts.map((part) =>
      part.kind === 'note'
        ? `[${part.mark}${part.number}]`
        : `${part.bold ? '*' : ''}${part.hit ? '!' : ''}${part.text}`,
    );

  it('is cut at its marks, and where bold and found text begins and ends', () => {
    const parts = cut('one two three', {
      marks: [
        [5, 'n', 2],
        [13, 'b', 1],
      ],
      bold: [[4, 7]],
      hits: [[4, 5]],
    });
    expect(marked(parts)).toEqual(['one ', '*!t', '[n2]', '*wo', ' three', '[b1]']);
  });

  it('shows a stretch of it, with only the marks inside', () => {
    const parts = cut('one two three', { marks: [[1, 'n', 1]], from: 4, to: 7 });
    expect(marked(parts)).toEqual(['two']);
  });

  it('has its key phrases bold', () => {
    const passage = BOOKS[0]!.chapters.find((one) => one.n === 8)!.s[0]!;
    const [from, to] = boldRanges(1, 8, passage)[0]!;
    expect(passage.text.slice(from, to)).toBe('a beautiful image of a king');
    expect(boldRanges(2, 8, passage)).toEqual([]);
  });

  it('is cited, also in a preface', () => {
    expect(citation(3, 18, 7)).toBe('III.18.7');
    expect(citation(3, 0, 1)).toBe('III.pref.1');
  });
});

describe('Bible links', () => {
  it('writes a reference with and without verses', () => {
    expect(labelOf({ b: 'Genesis', c: 3, v: '' })).toBe('Genesis 3');
    expect(labelOf({ b: 'John', c: 1, v: '1-3' })).toBe('John 1:1–3');
  });

  it('leads to either site, always in the King James Version', () => {
    const ref = { b: '1 Corinthians', c: 15, v: '45-49,53' };
    expect(bibleUrl(ref, 'gateway')).toBe(
      'https://www.biblegateway.com/passage/?search=1+Corinthians+15%3A45-49%2C53&version=KJV',
    );
    expect(bibleUrl(ref, 'youversion')).toBe('https://www.bible.com/bible/1/1CO.15.45-49.KJV');
    expect(bibleUrl({ b: 'Genesis', c: 3, v: '' }, 'youversion')).toBe(
      'https://www.bible.com/bible/1/GEN.3.KJV',
    );
    expect(bibleUrl({ b: 'Corinthians', c: 3, v: '1' }, 'youversion')).toBe(
      'https://www.biblegateway.com/passage/?search=Corinthians+3%3A1&version=KJV',
    );
  });

  it('lists the references of a chapter once each', () => {
    const book = BOOKS[2]!;
    const chapter = book.chapters.find((one) => one.n === 18)!;
    const labels = chapterRefs(book, chapter).map(labelOf);
    expect(labels.length).toBeGreaterThan(0);
    expect(new Set(labels).size).toBe(labels.length);
  });

  // The order matters: a saved choice is also kept while the page is open.
  it('keeps its own choice of site, and manages without storage', () => {
    expect(readBibleSite()).toBe('gateway');
    localStorage.setItem(BIBLE_SITE_KEY, 'nonsense');
    expect(readBibleSite()).toBe('gateway');
    localStorage.setItem('fast-tracks.bible-site', 'youversion');
    expect(readBibleSite()).toBe('gateway');
    localStorage.setItem(BIBLE_SITE_KEY, 'youversion');
    expect(readBibleSite()).toBe('youversion');

    const refuse = () => {
      throw new Error('storage is off');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    expect(readBibleSite()).toBe('gateway');
    saveBibleSite('youversion');
    expect(readBibleSite()).toBe('youversion');
  });
});

describe('the places', () => {
  const at = (b: number, c: number): Place => ({ b, c });
  const every = BOOKS.flatMap((book) => book.chapters.map(({ n }) => at(book.n, n)));

  it('go On through all 173 once, to V.36, and Back the same way', () => {
    const forward = [at(1, 0)];
    for (let next = after(forward[0]!); next; next = after(next)) forward.push(next);
    expect(forward).toHaveLength(173);
    expect(forward).toEqual(every);
    expect(forward.at(-1)).toEqual(at(5, 36));
    const back = [at(5, 36)];
    for (let previous = before(back[0]!); previous; previous = before(previous)) {
      back.push(previous);
    }
    expect(back.reverse()).toEqual(every);
  });

  it.each([
    [at(1, 8), 'Back to chapter 7', 'On to chapter 9'],
    [at(1, 1), 'Back to the preface', 'On to chapter 2'],
    [at(2, 0), 'Back to Book I, chapter 31', 'On to chapter 1'],
    [at(1, 31), 'Back to chapter 30', 'On to Book II, preface'],
    [at(5, 0), 'Back to Book IV, chapter 41', 'On to chapter 1'],
  ])('name where Back and On lead from %j', (from, back, on) => {
    expect(backWords(from, before(from)!)).toBe(back);
    expect(onWords(from, after(from)!)).toBe(on);
  });

  it('are named by book and chapter, and have a stop or a topic only where one belongs', () => {
    expect(placeName(at(1, 8))).toBe('Book I, chapter 8');
    expect(placeName(at(3, 0))).toBe('Book III, preface');
    expect([stopAt(at(1, 8)), stopAt(at(5, 36)), stopAt(at(3, 11))]).toEqual([0, 8, -1]);
    expect(topicAt(at(1, 8))?.id).toBe('mosaic');
    expect(topicAt(at(3, 11))?.id).toBe('four');
    expect(topicAt(at(1, 9))).toBeUndefined();
    expect(every.filter((place) => topicAt(place))).toHaveLength(15);
  });

  it.each([
    [0, 0],
    [1, 0],
    [8, 6],
    [31, 26],
  ])('start the row for I.%i at entry %i', (c, start) => {
    expect(rowStart(at(1, c))).toBe(start);
  });
});

describe('the address of a chapter or a book (contracts/page.md of spec 019)', () => {
  it('has 178 different names, each read back to what it names', () => {
    expect(ADDRESSES).toHaveLength(178);
    expect(new Set(ADDRESSES).size).toBe(178);
    const shown = ADDRESSES.map((name) => readAddress(`#${name}`)!);
    expect(shown.map(addressOf)).toEqual(ADDRESSES);
    expect(shown.filter((one) => one.c !== null)).toHaveLength(173);
    expect(shown.filter((one) => one.c === null).map((one) => one.b)).toEqual([1, 2, 3, 4, 5]);
  });

  // Written out, so that a later change cannot break shared links unseen.
  it.each([
    ['#III.11', { b: 3, c: 11 }],
    ['#I.preface', { b: 1, c: 0 }],
    ['#V.36', { b: 5, c: 36 }],
    ['#IV', { b: 4, c: null }],
  ])('reads %s', (hash, shown) => {
    expect(readAddress(hash)).toEqual(shown);
    expect(`#${addressOf(shown)}`).toBe(hash);
  });

  it.each(['', '#', '#II.99', '#VI.1', '#iii.11', '#III.0', '#III.011', '#III.11 ', '#III.11.1'])(
    'finds nothing in %j',
    (hash) => {
      expect(readAddress(hash)).toBeUndefined();
    },
  );
});
