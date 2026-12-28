// Tables between their stored form, the editor, and what is pasted
// (docs/specs/010-teach-and-weeks/research.md R7). In the editor a table is a grid of plain words,
// with a field for each cell. One that holds more than that, saved by an earlier editor, is
// kept exactly as it is stored.
import type { TextNode } from '@hs-ssom/shared';

/** The most that the editor makes. An older table may be larger, and is kept so. */
export const MAX_ROWS = 20;
export const MAX_COLUMNS = 8;

export interface Grid {
  /** Words of each cell, where "\n" is a line break. Never changed in place. */
  rows: readonly (readonly string[])[];
  /** Whether the first row is headings. */
  header: boolean;
}
/** What the editor holds for a table: a grid, or a stored node it cannot show as one. */
export type TableValue = Grid | { kept: TextNode };

const blank = (columns: number) => Array.from({ length: columns }, () => '');
export const newGrid = (): Grid => ({ rows: [blank(3), blank(3), blank(3)], header: true });

/** A cell's words, or nothing if it holds anything more than words and line breaks. */
function wordsOf(cell: TextNode): string | undefined {
  if ((cell.attrs?.colspan ?? 1) > 1 || (cell.attrs?.rowspan ?? 1) > 1) return undefined;
  const lines: string[] = [];
  for (const line of cell.content ?? []) {
    if (line.type !== 'paragraph' || line.attrs) return undefined;
    let words = '';
    for (const piece of line.content ?? []) {
      if (piece.marks?.length) return undefined;
      words += piece.type === 'hardBreak' ? '\n' : (piece.text ?? '');
    }
    lines.push(words);
  }
  return lines.join('\n');
}

export function tableOf(node: TextNode): TableValue {
  const kept = { kept: node };
  if (node.type !== 'table') return kept;
  const stored = (node.content ?? []).map((row) => row.content ?? []);
  const isHeading = (cell: TextNode) => cell.type === 'tableHeader';
  const header = stored[0]?.every(isHeading) ?? false;
  const rows: string[][] = [];
  for (const [place, cells] of stored.entries()) {
    const words = cells.map(wordsOf).filter((one) => one !== undefined);
    // Headings anywhere else, or rows of different lengths, would not survive as a grid.
    if (words.length !== stored[0]!.length || words.length !== cells.length) return kept;
    if (!(header && place === 0) && cells.some(isHeading)) return kept;
    rows.push(words);
  }
  return { rows, header };
}

/** Control characters and halves of a character, which cannot be stored, become spaces. */
export const storable = (words: string) => words.replace(/[\p{Cc}\p{Surrogate}]/gu, ' ');

function paragraphOf(words: string): TextNode {
  const content: TextNode[] = [];
  words.split(/\r?\n/).forEach((line, place) => {
    if (place > 0) content.push({ type: 'hardBreak' });
    if (line) content.push({ type: 'text', text: storable(line) });
  });
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

export function storedTable(value: TableValue): TextNode {
  if ('kept' in value) return value.kept;
  const content = value.rows.map((row, place) => ({
    type: 'tableRow',
    content: row.map((words) => ({
      type: value.header && place === 0 ? 'tableHeader' : 'tableCell',
      content: [paragraphOf(words)],
    })),
  }));
  return { type: 'table', content };
}

// Changes of a grid. Each makes a new one.

export interface Cell {
  row: number;
  column: number;
}

export const withWords = ({ rows, header }: Grid, at: Cell, words: string): Grid => ({
  header,
  rows: rows.map((row, r) =>
    r === at.row ? row.map((was, c) => (c === at.column ? words : was)) : row,
  ),
});

export const mayAddRow = ({ rows }: Grid) => rows.length < MAX_ROWS;
export const mayAddColumn = ({ rows }: Grid) => rows[0]!.length < MAX_COLUMNS;
/** The headings and one more row stay. */
export const mayDeleteRow = ({ rows, header }: Grid, row: number) =>
  header ? row > 0 && rows.length > 2 : rows.length > 1;
export const mayDeleteColumn = ({ rows }: Grid) => rows[0]!.length > 1;

export const addRow = ({ rows, header }: Grid, after: number): Grid => ({
  header,
  rows: rows.toSpliced(after + 1, 0, blank(rows[0]!.length)),
});
export const addColumn = ({ rows, header }: Grid, after: number): Grid => ({
  header,
  rows: rows.map((row) => row.toSpliced(after + 1, 0, '')),
});
export const deleteRow = ({ rows, header }: Grid, row: number): Grid => ({
  header,
  rows: rows.toSpliced(row, 1),
});
export const deleteColumn = ({ rows, header }: Grid, column: number): Grid => ({
  header,
  rows: rows.map((row) => row.toSpliced(column, 1)),
});

const NOT_WORDS = 'script, style, template, title, noscript';
const OWN_LINE = 'p, div, li, h1, h2, h3, h4, h5, h6, tr, blockquote, pre';

/** The words a page shows in an element, with line breaks between its paragraphs. */
function shownWords(element: Element): string {
  let words = '';
  const startLine = () => {
    if (words && !words.endsWith('\n')) words += '\n';
  };
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      words += (child.textContent ?? '').replace(/\s+/g, ' ');
    } else if (child instanceof Element && !child.matches(NOT_WORDS)) {
      const ownLine = child.matches(OWN_LINE);
      if (ownLine) startLine();
      words += child.matches('br') ? '\n' : shownWords(child);
      if (ownLine) startLine();
    }
  }
  return words;
}

/**
 * A pasted table as a grid, where a joined cell becomes one with its words and empty ones.
 * Nothing when it is larger than the editor makes, so that its words are pasted as lines and
 * none are lost.
 */
export function gridOf(table: HTMLTableElement): Grid | undefined {
  const rows: string[][] = Array.from(table.rows, () => []);
  for (const [r, row] of [...table.rows].entries()) {
    let c = 0;
    for (const cell of row.cells) {
      // Skips places that a cell of a row above reaches into.
      while (rows[r]![c] !== undefined) c += 1;
      const height = Math.min(Math.max(1, cell.rowSpan), rows.length - r);
      const width = Math.min(cell.colSpan, MAX_COLUMNS + 1);
      for (let down = 0; down < height; down += 1) {
        for (let along = 0; along < width; along += 1) rows[r + down]![c + along] = '';
      }
      rows[r]![c] = shownWords(cell)
        .replace(/ *\n */g, '\n')
        .trim();
    }
  }
  const columns = Math.max(0, ...rows.map((row) => row.length));
  if (columns === 0 || columns > MAX_COLUMNS || rows.length > MAX_ROWS) return undefined;
  return { header: true, rows: rows.map((row) => blank(columns).map((_, c) => row[c] ?? '')) };
}
