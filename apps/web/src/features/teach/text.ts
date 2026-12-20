// Turning a stored text into what the editor holds, and back
// (specs/007-courses-cleanup/data-model.md "Conversion between stored text and the editor").
//
// The editor, Quill, holds a flat list: runs of characters, where each "\n" ends a line and
// says what kind of line it was. A stored text is a tree. Going back to the tree keeps only
// what a stored text may hold, so that whatever was pasted, the result passes the API's check
// or is left out.
import {
  TEXT_BODY_MAX_BYTES,
  isLinkAddress,
  type TextBody,
  type TextMark,
  type TextNode,
} from '@hs-ssom/shared';

export const EMPTY_TEXT: TextBody = { type: 'doc', content: [{ type: 'paragraph' }] };

/** One run of the editor's list. */
export interface EditorOp {
  insert?: string | Record<string, unknown> | undefined;
  attributes?: Record<string, unknown> | undefined;
}

/** A new line inside one list item or paragraph. "paragraph" remembers that the stored text
    had two paragraphs there, so that saving puts them back. */
export type SoftBreak = 'line' | 'paragraph';

/** How far a list may be nested. More would be deeper than a stored text allows. */
const MAX_INDENT = 7;

const isList = (node: TextNode) => node.type === 'bulletList' || node.type === 'orderedList';
const isLine = (node: TextNode) => node.type === 'paragraph' || node.type === 'heading';

export const hasTable = (node: TextBody | TextNode): boolean =>
  node.type === 'table' || (node.content ?? []).some(hasTable);

function attributesOf(marks: TextMark[] = []) {
  const attributes: Record<string, unknown> = {};
  for (const mark of marks) {
    attributes[mark.type] = mark.type === 'link' ? mark.attrs?.href : true;
  }
  return marks.length > 0 ? attributes : undefined;
}

/** A stored text as the editor's list. A table cannot be held: its words become lines. */
export function toEditorOps(body: TextBody): EditorOp[] {
  const ops: EditorOp[] = [];
  const end = (attributes?: Record<string, unknown>) => ops.push({ insert: '\n', attributes });
  const softBreak = (kind: SoftBreak) => ops.push({ insert: { softbreak: kind } });

  function words(node: TextNode) {
    for (const child of node.content ?? []) {
      if (child.type === 'hardBreak') softBreak('line');
      else if (child.text) {
        ops.push({ insert: child.text, attributes: attributesOf(child.marks) });
      }
    }
  }

  function list(node: TextNode, depth: number) {
    const kind = node.type === 'orderedList' ? 'ordered' : 'bullet';
    const indent = Math.min(depth, MAX_INDENT);
    for (const item of node.content ?? []) {
      const children = item.content ?? [];
      children.filter(isLine).forEach((line, index) => {
        if (index > 0) softBreak('paragraph');
        words(line);
      });
      end({ list: kind, ...(indent > 0 ? { indent } : {}) });
      for (const child of children) {
        if (isList(child)) list(child, depth + 1);
        else if (!isLine(child)) plain(child);
      }
    }
  }

  /** Every line inside, as a plain line, in reading order. */
  function plain(node: TextNode) {
    if (isLine(node)) {
      words(node);
      end();
    } else {
      (node.content ?? []).forEach(plain);
    }
  }

  for (const node of body.content) {
    if (node.type === 'heading') {
      words(node);
      end({ header: node.attrs?.level ?? 2 });
    } else if (isList(node)) {
      list(node, 0);
    } else {
      plain(node);
    }
  }
  return ops;
}

function marksOf(attributes: Record<string, unknown> = {}): TextMark[] {
  const marks: TextMark[] = [];
  const href = attributes.link;
  if (typeof href === 'string' && isLinkAddress(href)) {
    marks.push({ type: 'link', attrs: { href } });
  }
  if (attributes.bold) marks.push({ type: 'bold' });
  if (attributes.italic) marks.push({ type: 'italic' });
  return marks;
}

function addWords(to: TextNode[], raw: string, marks: TextMark[]) {
  // Control characters and halves of a character become spaces.
  const text = raw.replace(/[\p{Cc}\p{Surrogate}]/gu, ' ');
  if (!text) return;
  const last = to.at(-1);
  // Neighbors in the same format are one run.
  if (last?.type === 'text' && JSON.stringify(last.marks ?? []) === JSON.stringify(marks)) {
    last.text += text;
  } else {
    to.push({ type: 'text', text, ...(marks.length > 0 ? { marks } : {}) });
  }
}

interface Line {
  /** The line's content, split where one stored paragraph ended and the next began. */
  parts: TextNode[][];
  attributes: Record<string, unknown>;
}

function linesOf(ops: EditorOp[]): Line[] {
  const lines: Line[] = [];
  let parts: TextNode[][] = [[]];
  for (const op of ops) {
    if (typeof op.insert === 'string') {
      op.insert.split('\n').forEach((piece, index) => {
        if (index > 0) {
          lines.push({ parts, attributes: op.attributes ?? {} });
          parts = [[]];
        }
        addWords(parts.at(-1)!, piece, marksOf(op.attributes));
      });
    } else if (op.insert?.softbreak === 'paragraph') {
      parts.push([]);
    } else if (op.insert?.softbreak) {
      parts.at(-1)!.push({ type: 'hardBreak' });
    }
    // Anything else the editor might hold, such as a picture, is left out.
  }
  if (parts.some((part) => part.length > 0)) lines.push({ parts, attributes: {} });
  return lines;
}

const withContent = (node: TextNode, content: TextNode[]): TextNode =>
  content.length > 0 ? { ...node, content } : node;

/** The editor's list as a stored text. Anything not allowed is left out. */
export function fromEditorOps(ops: EditorOp[]): TextBody {
  const blocks: TextNode[] = [];
  /** The lists still open, one for each level of nesting. */
  let open: TextNode[] = [];

  for (const { parts, attributes } of linesOf(ops)) {
    if (attributes.list) {
      const type = attributes.list === 'ordered' ? 'orderedList' : 'bulletList';
      const asked = typeof attributes.indent === 'number' ? attributes.indent : 0;
      // A list can only be one level deeper than the one it is in.
      const level = Math.max(0, Math.min(asked, open.length, MAX_INDENT));
      open = open.slice(0, level + 1);
      let list = open[level];
      if (list?.type !== type) {
        list = { type, content: [] };
        if (level === 0) blocks.push(list);
        else open[level - 1]!.content!.at(-1)!.content!.push(list);
        open[level] = list;
      }
      list.content!.push({
        type: 'listItem',
        content: parts.map((part) => withContent({ type: 'paragraph' }, part)),
      });
      continue;
    }
    open = [];
    const asked = attributes.header;
    for (const part of parts) {
      if (typeof asked === 'number') {
        const level = asked >= 2 && asked <= 4 ? asked : 2;
        blocks.push(withContent({ type: 'heading', attrs: { level } }, part));
      } else {
        blocks.push(withContent({ type: 'paragraph' }, part));
      }
    }
  }
  return { type: 'doc', content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }] };
}

export const tooLong = (body: TextBody) => JSON.stringify(body).length > TEXT_BODY_MAX_BYTES;
