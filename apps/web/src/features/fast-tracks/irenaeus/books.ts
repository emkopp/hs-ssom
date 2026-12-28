// The five books: their shapes, their addresses, and how each is loaded. Each is a file of its
// own, fetched only when it is needed (docs/specs/017-irenaeus/plan.md D1 to D3).
import address1 from './books/book-1.json?url';
import address2 from './books/book-2.json?url';
import address3 from './books/book-3.json?url';
import address4 from './books/book-4.json?url';
import address5 from './books/book-5.json?url';

/** The place of a marker in a passage's text: "n" is an edition note, "b" a Bible note. */
export type Mark = readonly [at: number, kind: 'n' | 'b', number: number];

export interface Passage {
  n: number;
  text: string;
  marks: readonly Mark[];
}

export interface Chapter {
  /** 0 is the Preface. */
  n: number;
  /** The edition's heading. */
  title: string;
  s: readonly Passage[];
}

export interface BibleRef {
  /** The words shown. */
  t: string;
  b: string;
  c: number;
  /** The verses, or empty. */
  v: string;
}

/** Notes and references are numbered within a book. */
export interface Book {
  n: number;
  chapters: readonly Chapter[];
  notes: Readonly<Record<string, string>>;
  refs: Readonly<Record<string, readonly (string | BibleRef)[]>>;
}

export const BOOK_ADDRESSES: readonly string[] = [address1, address2, address3, address4, address5];

export const BOOK_NUMBERS = [1, 2, 3, 4, 5] as const;

const isBook = (body: unknown, n: number): body is Book => {
  const book = body as Partial<Book> | null;
  return book?.n === n && Array.isArray(book.chapters) && !!book.notes && !!book.refs;
};

/** Anything but the book that was asked for is a failure. */
export async function fetchBook(n: number, again = false): Promise<Book> {
  // A new try must not be answered from what the browser remembers.
  const response = await fetch(BOOK_ADDRESSES[n - 1]!, again ? { cache: 'reload' } : {});
  if (!response.ok) throw new Error(`Book ${n} was refused: ${response.status}`);
  const body: unknown = await response.json();
  if (!isBook(body, n)) throw new Error(`The answer is not book ${n}`);
  return body;
}

/** One query for each book, so that a book that has arrived is not asked for again. */
export const bookQuery = (n: number) => ({
  queryKey: ['irenaeus-book', n] as const,
  queryFn: ({ client }: { client: { getQueryState: (key: readonly unknown[]) => unknown } }) => {
    const state = client.getQueryState(['irenaeus-book', n]) as
      { errorUpdateCount: number } | undefined;
    return fetchBook(n, (state?.errorUpdateCount ?? 0) > 0);
  },
  staleTime: Infinity,
  gcTime: Infinity,
  retry: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  // A file of this site: a browser that says it is offline may still have it.
  networkMode: 'always' as const,
});
