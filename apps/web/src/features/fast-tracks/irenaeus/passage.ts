// Cuts a passage into what is shown: plain, bold, and marked text, and the places of its note
// markers. Also how a passage is cited.
import type { Mark, Passage } from './books.ts';
import type { Range } from './search.ts';
import { STUDY } from './study.ts';

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'] as const;

/** For example "III.18.7", or "III.pref.1". */
export const citation = (b: number, c: number, s: number) => `${ROMAN[b]}.${c || 'pref'}.${s}`;

/** Where the key phrases of the topics stand in a passage. */
export function boldRanges(b: number, c: number, passage: Passage): Range[] {
  return STUDY.topics.flatMap((topic) =>
    topic.say.flatMap(({ at, t }) => {
      if (at[0] !== b || at[1] !== c || at[2] !== passage.n) return [];
      const from = passage.text.indexOf(t);
      return from < 0 ? [] : [[from, from + t.length] as const];
    }),
  );
}

export type Part =
  | { kind: 'text'; text: string; bold: boolean; hit: boolean }
  | { kind: 'note'; mark: Mark[1]; number: number };

interface Cut {
  marks?: readonly Mark[];
  bold?: readonly Range[];
  hits?: readonly Range[];
  /** The stretch to show. */
  from?: number;
  to?: number;
}

export function cut(text: string, options: Cut = {}): Part[] {
  const { marks = [], bold = [], hits = [], from = 0, to = text.length } = options;
  const end = Math.min(to, text.length);
  const within = (all: readonly Range[], at: number) => all.some(([a, z]) => at >= a && at < z);
  const inside = marks.filter(([at]) => at >= from && at <= end);
  const edges = new Set([from, end, ...inside.map(([at]) => at)]);
  for (const [a, z] of [...bold, ...hits]) {
    for (const edge of [a, z]) if (edge > from && edge < end) edges.add(edge);
  }
  const sorted = [...edges].sort((a, b) => a - b);
  const parts: Part[] = [];
  sorted.forEach((at, index) => {
    for (const [place, mark, number] of inside) {
      if (place === at) parts.push({ kind: 'note', mark, number });
    }
    const next = sorted[index + 1];
    if (next === undefined) return;
    parts.push({
      kind: 'text',
      text: text.slice(at, next),
      bold: within(bold, at),
      hit: within(hits, at),
    });
  });
  return parts;
}
