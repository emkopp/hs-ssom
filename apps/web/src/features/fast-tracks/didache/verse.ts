// One verse, cut into what the page shows: stretches that are bold (a key phrase) or marked (a
// search match), and the note numbers that stand between them.
import { ranges, terms } from './search.ts';
import { TOPICS } from './study.ts';
import { CHAPTERS } from './text.ts';

export type VersePart =
  { kind: 'text'; text: string; bold: boolean; hit: boolean } | { kind: 'note'; note: number };

export function cutVerse(
  c: number,
  v: number,
  { query = '', notes = true }: { query?: string; notes?: boolean } = {},
): VersePart[] {
  const verse = CHAPTERS[c - 1]?.verses[v - 1];
  if (!verse) return [];
  const { text } = verse;
  const bold = new Array<boolean>(text.length).fill(false);
  const hit = new Array<boolean>(text.length).fill(false);
  for (const phrase of TOPICS.flatMap((topic) => topic.say)) {
    if (phrase.c !== c || phrase.v !== v) continue;
    const at = text.indexOf(phrase.t);
    if (at >= 0) bold.fill(true, at, at + phrase.t.length);
  }
  for (const [from, to] of ranges(text, terms(query))) hit.fill(true, from, to);

  const marks = notes ? verse.marks : [];
  const cuts = new Set(marks.map(([position]) => position));
  const parts: VersePart[] = [];
  let next = 0;
  for (let at = 0; at <= text.length;) {
    while (next < marks.length && marks[next]![0] === at) {
      parts.push({ kind: 'note', note: marks[next]![1] });
      next += 1;
    }
    if (at === text.length) break;
    let end = at + 1;
    while (end < text.length && bold[end] === bold[at] && hit[end] === hit[at] && !cuts.has(end)) {
      end += 1;
    }
    parts.push({ kind: 'text', text: text.slice(at, end), bold: bold[at]!, hit: hit[at]! });
    at = end;
  }
  return parts;
}
