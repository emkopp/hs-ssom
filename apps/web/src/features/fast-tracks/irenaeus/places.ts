// The chapters and prefaces of the five books as places in one line: the stop and the topic at a
// place, the places before and after it, and the words that lead there
// (docs/specs/018-irenaeus-chapters/plan.md D1).
import { ROMAN } from './passage.ts';
import { ASIDES, CARE, STOPS, topicOf, type Topic } from './study.ts';
import { SUBTITLES } from './subtitles.ts';

/** A chapter of a book. The preface is chapter 0. */
export interface Place {
  b: number;
  c: number;
}

/** How many entries the row of the chapter bar shows. */
export const ROW = 6;

/** How many entries a book has: its chapters and its preface. */
export const entriesIn = (b: number) => SUBTITLES[b - 1]!.length;

const isAt = (at: readonly number[], { b, c }: Place) => at[0] === b && at[1] === c;

/** The stop of a place, counted from 0, or -1. */
export const stopAt = (place: Place) => STOPS.findIndex(({ at }) => isAt(at, place));

/** The topic that stands beside a place, if it has one. */
export function topicAt(place: Place): Topic | undefined {
  const id = STOPS[stopAt(place)]?.topic ?? ASIDES.find(({ at }) => isAt(at, place))?.topic;
  return id === undefined ? undefined : topicOf(id);
}

/** The "Read with care" box of a place that has no topic, if it has one. */
export const careAt = (place: Place) =>
  CARE.at.some((at) => isAt(at, place)) ? CARE.text : undefined;

export function before({ b, c }: Place): Place | undefined {
  if (c > 0) return { b, c: c - 1 };
  return b > 1 ? { b: b - 1, c: entriesIn(b - 1) - 1 } : undefined;
}

export function after({ b, c }: Place): Place | undefined {
  if (c < entriesIn(b) - 1) return { b, c: c + 1 };
  return b < SUBTITLES.length ? { b: b + 1, c: 0 } : undefined;
}

/** For example "Book I, chapter 8", or "Book I, preface". */
export const placeName = ({ b, c }: Place) => `Book ${ROMAN[b]}, ${c ? `chapter ${c}` : 'preface'}`;

/** The words of Back, from one place to the one before it. */
export function backWords(from: Place, to: Place) {
  if (to.b !== from.b) return `Back to ${placeName(to)}`;
  return to.c ? `Back to chapter ${to.c}` : 'Back to the preface';
}

/** The words of On, from one place to the one after it. */
export const onWords = (from: Place, to: Place) =>
  `On to ${to.b !== from.b ? placeName(to) : `chapter ${to.c}`}`;

/** The first entry of the row: two before the place, or as near as the ends of its book allow. */
export const rowStart = ({ b, c }: Place) => Math.max(0, Math.min(c - 2, entriesIn(b) - ROW));
