// What the page address names, after the "#": a chapter, "III.11"; a preface, "III.preface";
// or a whole book, "III". A browser never sends that part to a server or to another site
// (docs/specs/019-irenaeus-place/plan.md D1, D2). Once released, these names never change.
import { BOOK_NUMBERS } from './books.ts';
import { ROMAN } from './passage.ts';
import { entriesIn } from './places.ts';

export interface Shown {
  b: number;
  /** The chapter, 0 for the preface, or null for the whole book. */
  c: number | null;
}

export const addressOf = ({ b, c }: Shown) =>
  c === null ? ROMAN[b]! : `${ROMAN[b]}.${c || 'preface'}`;

/** Every name there is, built once. What is not among them names nothing. */
const NAMED = new Map(
  BOOK_NUMBERS.flatMap((b): Shown[] => [
    { b, c: null },
    ...Array.from({ length: entriesIn(b) }, (_, c) => ({ b, c })),
  ]).map((shown) => [addressOf(shown), shown]),
);

export const ADDRESSES: readonly string[] = [...NAMED.keys()];

/** What the part of an address from its "#" names, if anything. */
export const readAddress = (hash: string): Shown | undefined => NAMED.get(hash.slice(1));
