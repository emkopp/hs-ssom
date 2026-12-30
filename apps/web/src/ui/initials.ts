// The letters that stand for a person where there is no picture (docs/specs/
// 023-account-and-navigation FR-002). Made from the name only, never from an address.

/** Splits text into the characters that people see as one. */
const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

const first = (word: string) => [...characters.segment(word)][0]!.segment.toLocaleUpperCase();

/** The first character of the first and of the last word, one for one word, or "". */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').split(/\s+/u).filter(Boolean);
  if (words.length === 0) return '';
  return words.length === 1 ? first(words[0]!) : first(words[0]!) + first(words.at(-1)!);
}
