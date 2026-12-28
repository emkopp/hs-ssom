// Search over the whole text. Every word must be in the verse, from the start of a word;
// "quoted words" must be there exactly as written.
import { CHAPTERS } from './text.ts';

/** A verse, by chapter and number. */
export interface VersePlace {
  c: number;
  v: number;
}

/** A stretch of a text: from, and to (not included). */
export type Range = readonly [from: number, to: number];

/** The words to look for. None when there are fewer than 2 letters in all. */
export function terms(query: string): string[] {
  const typed = query.toLowerCase().replace(/[“”]/g, '"').replace(/'/g, '’');
  const found = [...typed.matchAll(/"([^"]+)"|([^\s"]+)/g)]
    .map((match) => (match[1] ?? match[2] ?? '').trim())
    .filter(Boolean);
  return found.join('').length < 2 ? [] : found;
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

/** Every verse that has all the words, in the order of the text. */
export function search(query: string): VersePlace[] {
  const words = terms(query);
  if (words.length === 0) return [];
  return CHAPTERS.flatMap((chapter) =>
    chapter.verses
      .filter((verse) => words.every((word) => ranges(verse.text, [word]).length > 0))
      .map((verse) => ({ c: chapter.n, v: verse.n })),
  );
}
