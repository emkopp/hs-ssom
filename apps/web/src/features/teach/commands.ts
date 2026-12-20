// What the toolbar and the keyboard do to the text. Each puts the keyboard back in the text,
// where it was, so that writing goes on.
import type { PictureAttrs, VideoAttrs } from '@hs-ssom/shared';
import type { BlockEmbed as BlockEmbedType } from 'quill/blots/block.js';
import Quill, { Delta } from 'quill/core';
import LinkFormat from 'quill/formats/link.js';
import { enterTable } from './table-block.ts';
import { newGrid } from './tables.ts';
import { MAX_INDENT, TABLE } from './text.ts';

const BlockEmbed = Quill.import('blots/block/embed') as typeof BlockEmbedType;
type Line = ReturnType<Quill['getLine']>[0];

const WORD_FORMATS = ['bold', 'italic', 'underline', 'highlight', 'link'];
const LINE_FORMATS = ['header', 'list', 'indent', 'align', 'box'];
const none = (names: string[]) => Object.fromEntries(names.map((name) => [name, false]));

/** Formats the selected words, or what is typed next. */
export const formatWords = (quill: Quill, name: string, value: unknown) =>
  quill.format(name, value, 'user');

/** Formats every line that the selection touches. */
export function formatLines(quill: Quill, formats: Record<string, unknown>) {
  const { index, length } = quill.getSelection(true);
  quill.formatLine(index, length, formats, 'user');
}

function removeLink(quill: Quill) {
  const { index, length } = quill.getSelection(true);
  if (length > 0) {
    quill.format('link', false, 'user');
    return;
  }
  // With only a cursor in a link, the whole link goes.
  const [link, offset] = quill.scroll.descendant(LinkFormat, index);
  if (link) quill.formatText(index - offset, link.length(), 'link', false, 'user');
}

/** Takes away the link at the cursor, or asks for the address of a new one. */
export function toggleLink(quill: Quill, ask: () => void) {
  if (quill.getFormat(quill.getSelection(true)).link) removeLink(quill);
  else ask();
}

const formatsOf = (line: Line) =>
  ((line as { formats?: () => unknown } | null)?.formats?.() ?? {}) as {
    list?: string;
    indent?: number;
  };

/**
 * Moves list items in (1) or out (-1), no further than one step inside the item above, which
 * is as far as it is saved. Says whether anything moved.
 */
export function moveItems(quill: Quill, by: 1 | -1): boolean {
  const { index, length } = quill.getSelection(true);
  let moved = false;
  for (const line of quill.getLines(index, Math.max(1, length))) {
    const { list, indent = 0 } = formatsOf(line);
    if (!list) continue;
    const place = quill.getIndex(line);
    const above = formatsOf(place > 0 ? quill.getLine(place - 1)[0] : null);
    const deepest = above.list ? Math.min((above.indent ?? 0) + 1, MAX_INDENT) : 0;
    const next = Math.max(0, Math.min(indent + by, deepest));
    if (next === indent) continue;
    quill.formatLine(place, 1, 'indent', next, 'user');
    moved = true;
  }
  return moved;
}

/** Takes the formats off the selection, or off the whole line when nothing is selected. */
export function clearFormats(quill: Quill) {
  let { index, length } = quill.getSelection(true);
  const [line] = quill.getLine(index);
  if (length === 0 && line) {
    index = quill.getIndex(line);
    length = line.length();
  }
  // Not Quill's own "removeFormat", which would take tables and dividing lines away too.
  quill.formatText(index, length, none(WORD_FORMATS), 'user');
  quill.formatLine(index, length, none(LINE_FORMATS), 'user');
}

/** Puts a block after the line with the cursor, or in its place if it is empty. */
function insertBlock(quill: Quill, block: Record<string, unknown>): number {
  const range = quill.getSelection(true);
  const [line] = quill.getLine(range.index + range.length);
  let place = line ? quill.getIndex(line) : 0;
  const isEmpty = line?.length() === 1 && !(line instanceof BlockEmbed);
  if (line && !isEmpty) place += line.length();
  quill.history.cutoff();
  quill.updateContents(new Delta().retain(place).insert(block), 'user');
  quill.history.cutoff();
  // A line may have been put before it, for the cursor.
  return quill.getLine(place)[0] instanceof BlockEmbed ? place : place + 1;
}

/** Adds a block that nothing is typed in, and goes to the line after it. */
const addAndGoOn = (quill: Quill, block: Record<string, unknown>) =>
  quill.setSelection(insertBlock(quill, block) + 1, 0, 'user');

export const addRule = (quill: Quill) => addAndGoOn(quill, { rule: true });
export const addPicture = (quill: Quill, picture: PictureAttrs) => addAndGoOn(quill, { picture });
export const addVideo = (quill: Quill, video: VideoAttrs) => addAndGoOn(quill, { video });

export function addTable(quill: Quill) {
  const place = insertBlock(quill, { [TABLE]: newGrid() });
  enterTable(quill.getLine(place)[0]!.domNode as HTMLElement, 'before');
}

/** Puts back a line where the cursor can go, on each side of a block that has lost one. */
export function keepLinesAround(quill: Quill) {
  // Undoing goes back to a text that had them.
  if (quill.history.ignoreChange) return;
  let place = 0;
  let needsLine = true;
  for (const line of quill.getLines()) {
    const isBlock = line instanceof BlockEmbed;
    // Adding one is a change too, so this runs again for any other block.
    if (isBlock && needsLine) return void quill.insertText(place, '\n', 'user');
    needsLine = isBlock;
    place += line.length();
  }
  if (needsLine && place > 0) quill.insertText(place, '\n', 'user');
}

/**
 * For a key that would go into, or delete, the block before or after the cursor. A table is
 * entered, so that one key cannot delete all its words. Gives whether the key is still to do
 * what it usually does.
 */
export function meetBlock(quill: Quill, side: 'before' | 'after', deleting: boolean): boolean {
  const index = quill.getSelection()?.index;
  if (index === undefined) return true;
  const [line, offset] = quill.getLine(index);
  const atEdge = offset === (side === 'before' ? 0 : (line?.length() ?? 0) - 1);
  const at = side === 'before' ? index - 1 : index + 1;
  const block = atEdge && at >= 0 ? quill.getLine(at)[0] : null;
  if (!(block instanceof BlockEmbed)) return true;
  if (block.statics.blotName === TABLE) {
    enterTable(block.domNode, side === 'before' ? 'after' : 'before');
  } else if (deleting) {
    quill.deleteText(at, 1, 'user');
  } else {
    // Past it, to the line on its other side.
    quill.setSelection(side === 'before' ? at - 1 : at + 1, 0, 'user');
  }
  return false;
}
