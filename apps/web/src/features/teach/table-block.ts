// A table in the editor: one block that stands between lines, with a real field in each cell
// (docs/specs/010-teach-and-weeks/research.md R7). Quill sees one thing that is there or not, so
// nothing typed, deleted, or pasted around it can scramble its words, and what happens in a
// cell stays there.
import type { BlockEmbed as BlockEmbedType } from 'quill/blots/block.js';
import Quill, { Delta } from 'quill/core';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { TextNode } from '@hs-ssom/shared';
import { TextReader } from '../courses/text-reader.tsx';
import {
  addColumn,
  addRow,
  deleteColumn,
  deleteRow,
  mayAddColumn,
  mayAddRow,
  mayDeleteColumn,
  mayDeleteRow,
  withWords,
  type Cell,
  type Grid,
  type TableValue,
} from './tables.ts';
import { TABLE } from './text.ts';

const BlockEmbed = Quill.import('blots/block/embed') as typeof BlockEmbedType;

/** What each table on the page holds now. */
const values = new WeakMap<Node, TableValue>();

function make<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className = '',
  ...children: (Node | string)[]
) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

const quillOf = (block: HTMLElement) => Quill.find(block.closest('.ql-container')!) as Quill;
const placeOf = (block: HTMLElement) =>
  quillOf(block).getIndex(Quill.find(block) as BlockEmbedType);

const fieldAt = (block: HTMLElement, { row, column }: Cell) =>
  block.querySelectorAll('tr')[row]?.querySelectorAll('textarea')[column];

/** Puts another table in this one's place, as one step to undo, and gives the new element. */
function replace(block: HTMLElement, grid: Grid): HTMLElement {
  const quill = quillOf(block);
  const place = placeOf(block);
  quill.history.cutoff();
  quill.updateContents(
    new Delta()
      .retain(place)
      .delete(1)
      .insert({ [TABLE]: grid }),
    'user',
  );
  quill.history.cutoff();
  return quill.getLine(place)[0]!.domNode as HTMLElement;
}

function deleteTable(block: HTMLElement) {
  const quill = quillOf(block);
  const place = placeOf(block);
  quill.history.cutoff();
  quill.deleteText(place, 1, 'user');
  quill.history.cutoff();
  quill.root.focus();
  quill.setSelection(place, 0, 'user');
}

/** One of the table's buttons, marked rather than disabled when it cannot be used, as Action. */
function tool(words: string, press: () => void) {
  const button = make('button', 'button-quiet', words);
  button.type = 'button';
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') !== 'true') press();
  });
  return button;
}

function drawGrid(block: HTMLElement, start: Grid) {
  const now = () => values.get(block) as Grid;
  /** The cell that the buttons act on: the last one that was used. */
  let at: Cell = { row: start.rows.length - 1, column: start.rows[0]!.length - 1 };

  const buttons = {
    addRow: tool('Add row', () => {
      const next = replace(block, addRow(now(), at.row));
      fieldAt(next, { row: at.row + 1, column: 0 })?.focus();
    }),
    addColumn: tool('Add column', () => {
      const next = replace(block, addColumn(now(), at.column));
      fieldAt(next, { row: 0, column: at.column + 1 })?.focus();
    }),
    deleteRow: tool('Delete row', () => {
      const last = now().rows.length - 2;
      const next = replace(block, deleteRow(now(), at.row));
      fieldAt(next, { ...at, row: Math.min(at.row, last) })?.focus();
    }),
    deleteColumn: tool('Delete column', () => {
      const last = now().rows[0]!.length - 2;
      const next = replace(block, deleteColumn(now(), at.column));
      fieldAt(next, { ...at, column: Math.min(at.column, last) })?.focus();
    }),
    deleteTable: tool('Delete table', () => deleteTable(block)),
  };

  const table = make('table');
  start.rows.forEach((row, r) => {
    const line = table.insertRow();
    row.forEach((words, c) => {
      const field = make('textarea');
      field.rows = 1;
      field.value = words;
      field.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`);
      // The style file draws these words behind the field, so that the cell grows with them.
      const sizer = make('div', 'table-cell', field);
      sizer.dataset.words = words;
      field.addEventListener('focus', () => {
        at = { row: r, column: c };
        table.querySelector('[data-used]')?.removeAttribute('data-used');
        field.closest('td, th')?.setAttribute('data-used', '');
        showWhatMayBeDone();
      });
      field.addEventListener('input', () => {
        sizer.dataset.words = field.value;
        values.set(block, withWords(now(), { row: r, column: c }, field.value));
        // Has Quill read what it holds again. It finds the change, and neither draws the
        // table again nor moves the cursor.
        quillOf(block).emitter.emit(Quill.events.SCROLL_UPDATE, 'user', []);
      });
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') buttons.addRow.focus();
      });
      line.append(make(start.header && r === 0 ? 'th' : 'td', '', sizer));
    });
  });

  function showWhatMayBeDone() {
    const grid = now();
    const mark = (button: HTMLButtonElement, may: boolean, name?: string) => {
      button.setAttribute('aria-disabled', String(!may));
      if (name) button.setAttribute('aria-label', name);
    };
    mark(buttons.addRow, mayAddRow(grid));
    mark(buttons.addColumn, mayAddColumn(grid));
    // Names the row and column, which someone who cannot see the marked cell needs to know.
    mark(buttons.deleteRow, mayDeleteRow(grid, at.row), `Delete row ${at.row + 1}`);
    mark(buttons.deleteColumn, mayDeleteColumn(grid), `Delete column ${at.column + 1}`);
  }
  showWhatMayBeDone();

  const tools = make(
    'div',
    'table-tools',
    ...Object.values(buttons),
    make('span', 'muted', 'Press Escape in a cell to reach these buttons.'),
  );
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Table');
  tools.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') fieldAt(block, at)?.focus();
  });
  block.replaceChildren(make('div', 'table-scroll', table), tools);
}

/** A table that a grid cannot hold: shown as readers see it, to keep or delete. */
function drawKept(block: HTMLElement, node: TextNode) {
  const shown = make('div');
  createRoot(shown).render(createElement(TextReader, { body: { type: 'doc', content: [node] } }));
  const tools = make(
    'div',
    'table-tools',
    make('span', 'muted', 'This table can be kept or deleted, but not edited here.'),
    tool('Delete table', () => deleteTable(block)),
  );
  block.replaceChildren(shown, tools);
}

/** What Quill listens for on the whole text. In a block these belong to the block alone. */
export const KEPT_INSIDE = [
  'beforeinput',
  'compositionend',
  'compositionstart',
  'copy',
  'cut',
  'dragstart',
  'drop',
  'keydown',
  'mousedown',
  'paste',
];

export class TableBlock extends BlockEmbed {
  static override blotName = TABLE;
  static override tagName = 'DIV';
  static override className = 'table-block';

  static override create(value: TableValue) {
    const block = super.create(value) as HTMLElement;
    block.setAttribute('contenteditable', 'false');
    for (const name of KEPT_INSIDE) block.addEventListener(name, (e) => e.stopPropagation());
    values.set(block, value);
    if ('kept' in value) drawKept(block, value.kept);
    else drawGrid(block, value);
    return block;
  }

  static override value(block: HTMLElement) {
    return values.get(block);
  }

  /** For copying: a plain table, which pasting turns into one of these again. */
  html() {
    const value = values.get(this.domNode)!;
    if ('kept' in value) return this.domNode.querySelector('table')?.outerHTML ?? '';
    const table = make('table');
    for (const row of value.rows) {
      const line = table.insertRow();
      for (const words of row) {
        const cell = line.insertCell();
        words.split('\n').forEach((one, place) => {
          if (place > 0) cell.append(make('br'));
          cell.append(one);
        });
      }
    }
    return table.outerHTML;
  }

  /** A table is never centered or put in a box with the lines around it. */
  override format() {}

  /** Having this makes Quill leave the inside alone. It is meant for changes sent by others. */
  updateContent() {}
}

/**
 * Keeps the cursor in a cell, or the keyboard on a video's button, while someone is there. Quill counts a cell as a part of its text,
 * and would otherwise put the cursor back beside the table when it tidies up, as it does after
 * a format was chosen and nothing typed. What is typed next would then be lost.
 */
export function keepCursorInBlocks({ selection }: Quill) {
  const move = selection.setNativeRange.bind(selection);
  selection.setNativeRange = (...place) => {
    if (!document.activeElement?.closest('.table-block, .media-block')) move(...place);
  };
}

/** Puts the keyboard in a table, from before it or from after it. */
export function enterTable(block: HTMLElement, from: 'before' | 'after') {
  const fields = [...block.querySelectorAll('textarea')];
  (fields.at(from === 'before' ? 0 : -1) ?? block.querySelector('button'))?.focus();
}
