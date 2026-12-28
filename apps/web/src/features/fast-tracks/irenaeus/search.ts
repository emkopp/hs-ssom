// Search over the passages of all five books. Every word must be in the passage, from the start
// of a word; "quoted words" must be there exactly as written.
import type { Book, Passage } from './books.ts';

/** A stretch of a text: from, and to (not included). */
export type Range = readonly [from: number, to: number];

export interface Found {
  b: number;
  c: number;
  passage: Passage;
}

/** The words to look for. None when there are fewer than 3 letters in all. */
export function terms(query: string): string[] {
  const typed = query.toLowerCase().replace(/[“”]/g, '"').replace(/'/g, '’');
  const found = [...typed.matchAll(/"([^"]+)"|([^\s"]+)/g)]
    .map((match) => (match[1] ?? match[2] ?? '').trim())
    .filter(Boolean);
  return found.join('').length < 3 ? [] : found;
}

/** Where the words stand in a text, at the start of a word. */
export function ranges(text: string, words: readonly string[]): Range[] {
  const low = text.toLowerCase();
  const found: Range[] = [];
  for (const word of words) {
    for (let at = low.indexOf(word); at >= 0; at = low.indexOf(word, at + word.length)) {
      if (at === 0 || !/[a-z]/.test(low.charAt(at - 1))) found.push([at, at + word.length]);
    }
  }
  return found;
}

/** Every passage that has all the words, in the order of the books. */
export function search(books: readonly Book[], query: string): Found[] {
  const words = terms(query);
  if (words.length === 0) return [];
  return books.flatMap((book) =>
    book.chapters.flatMap((chapter) =>
      chapter.s
        .filter((passage) => words.every((word) => ranges(passage.text, [word]).length > 0))
        .map((passage) => ({ b: book.n, c: chapter.n, passage })),
    ),
  );
}
