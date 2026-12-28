// Removes what was left of web markup in the text and notes of the five books, and keeps the
// words (spec.md "Clarifications", the owner's approval). Run from the repository:
//   node docs/specs/017-irenaeus/clean-markup.mjs
// It only deletes characters, moves the note markers with the text, and changes nothing when
// run again.
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const BOOKS = new URL(
  '../../apps/web/src/features/fast-tracks/irenaeus/books/',
  import.meta.url,
);

/** [label](address "title"): the label stays. */
const LINK =
  /\[((?:[^[\]]|\[[^[\]]*\])*)\]\((?:[^()\s]|\((?:[^()]|\([^()]*\))*\))*(?: "[^"]*")?\)/g;
/** A reference to a footnote of the web page: nothing stays. */
const CITATION = /\(#cite_note-[^()\s]*\)/g;
/** A backslash that ends a line of the source, with the space before it if one follows too. */
const BACKSLASH = /(?: (?=\\(?:\s|$)))?\\(?=\s|$)/g;

/** The stretches of a text to delete, in order. */
function deletions(text) {
  const found = [];
  for (const match of text.matchAll(LINK)) {
    const label = match.index + 1 + match[1].length;
    found.push([match.index, match.index + 1], [label, match.index + match[0].length]);
  }
  for (const pattern of [CITATION, BACKSLASH]) {
    for (const match of text.matchAll(pattern)) {
      found.push([match.index, match.index + match[0].length]);
    }
  }
  return found.sort((a, b) => a[0] - b[0]);
}

function clean(text, marks = []) {
  const cuts = deletions(text);
  let kept = '';
  let at = 0;
  for (const [from, to] of cuts) {
    kept += text.slice(at, from);
    at = to;
  }
  kept += text.slice(at);
  /** Where a place in the old text is in the new one. */
  const moved = (place) =>
    place - cuts.reduce((n, [from, to]) => n + Math.max(0, Math.min(to, place) - from), 0);
  return [kept, marks.map(([place, ...rest]) => [moved(place), ...rest])];
}

for (let n = 1; n <= 5; n += 1) {
  const file = new URL(`book-${n}.json`, BOOKS);
  const book = JSON.parse(readFileSync(file, 'utf8'));
  for (const chapter of book.chapters) {
    [chapter.title] = clean(chapter.title);
    for (const passage of chapter.s) {
      [passage.text, passage.marks] = clean(passage.text, passage.marks);
    }
  }
  for (const [number, note] of Object.entries(book.notes)) [book.notes[number]] = clean(note);
  for (const parts of Object.values(book.refs)) {
    parts.forEach((part, index) => {
      if (typeof part === 'string') [parts[index]] = clean(part);
      else [part.t] = clean(part.t);
    });
  }
  writeFileSync(file, JSON.stringify(book));
}
