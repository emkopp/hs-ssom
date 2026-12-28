// Turning a stored text into what the editor holds, and back
// (docs/specs/007-courses-cleanup/data-model.md "Conversion between stored text and the editor" and
// docs/specs/010-teach-and-weeks/data-model.md "Between the stored body and the editor").
//
// The editor, Quill, holds a flat list: runs of characters, where each "\n" ends a line and
// says what kind of line it was, and blocks that stand between lines. A stored text is a tree.
// Going back to the tree keeps only what a stored text may hold, so that whatever was pasted,
// the result passes the API's check or is left out.
import {
  BOX_KINDS,
  MAX_PICTURES,
  TEXT_BODY_MAX_BYTES,
  isLinkAddress,
  isPicture,
  isVideo,
  type TextAttrs,
  type TextBody,
  type TextMark,
  type TextNode,
} from '@hs-ssom/shared';
import { storable, storedTable, tableOf, type TableValue } from './tables.ts';

/** The editor's name for a table. Not "table", for which Quill has rules of its own. */
export const TABLE = 'tableblock';

/** One run of the editor's list. */
export interface EditorOp {
  insert?: string | Record<string, unknown> | undefined;
  attributes?: Record<string, unknown> | undefined;
}

/** A new line inside one list item or paragraph. "paragraph" remembers that the stored text
    had two paragraphs there, so that saving puts them back. */
export type SoftBreak = 'line' | 'paragraph';

/** How far a list may be nested. More would be deeper than a stored text allows. */
export const MAX_INDENT = 7;

const isList = (node: TextNode) => node.type === 'bulletList' || node.type === 'orderedList';
const isLine = (node: TextNode) => node.type === 'paragraph' || node.type === 'heading';
/** What stands between lines in the editor. */
const isBlock = (node: TextNode) => node.type === 'rule' || isMedia(node.type) || hasTable(node);
/** These have the same name and values in the editor as stored. */
const isMedia = (type: string) => type === 'picture' || type === 'video';

export const hasTable = (node: TextBody | TextNode): boolean =>
  node.type === 'table' || (node.content ?? []).some(hasTable);

/** The marks that are only there or not, in the order they are stored. */
const PLAIN_MARKS = ['bold', 'italic', 'underline', 'highlight'] as const;

function attributesOf(marks: TextMark[] = []) {
  const attributes: Record<string, unknown> = {};
  for (const mark of marks) {
    attributes[mark.type] = mark.type === 'link' ? mark.attrs?.href : true;
  }
  return marks.length > 0 ? attributes : undefined;
}

/** A stored text as the editor's list. */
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

  function list(node: TextNode, depth: number, box: object) {
    const kind = node.type === 'orderedList' ? 'ordered' : 'bullet';
    const indent = Math.min(depth, MAX_INDENT);
    for (const item of node.content ?? []) {
      const children = item.content ?? [];
      children.filter(isLine).forEach((line, index) => {
        if (index > 0) softBreak('paragraph');
        words(line);
      });
      end({ list: kind, ...(indent > 0 ? { indent } : {}), ...box });
      children.filter(isList).forEach((child) => list(child, depth + 1, box));
    }
  }

  function lines(nodes: TextNode[], box: object) {
    for (const node of nodes) {
      if (isList(node)) {
        list(node, 0, box);
        continue;
      }
      words(node);
      const { level, align } = node.attrs ?? {};
      const attributes = {
        ...(node.type === 'heading' ? { header: level ?? 2 } : {}),
        ...(align ? { align } : {}),
        ...box,
      };
      end(Object.keys(attributes).length > 0 ? attributes : undefined);
    }
  }

  let before: TextNode | undefined;
  for (const node of body.content) {
    // A line before and after each block, where the cursor can go.
    if (isBlock(node) && (!before || isBlock(before))) end();
    if (node.type === 'rule') ops.push({ insert: { rule: true } });
    else if (isMedia(node.type)) ops.push({ insert: { [node.type]: node.attrs } });
    else if (isBlock(node)) ops.push({ insert: { [TABLE]: tableOf(node) } });
    else if (node.type === 'box') lines(node.content ?? [], { box: node.attrs?.kind });
    else lines([node], {});
    before = node;
  }
  if (before && isBlock(before)) end();
  return ops;
}

function marksOf(attributes: Record<string, unknown> = {}): TextMark[] {
  const marks: TextMark[] = [];
  const href = attributes.link;
  if (typeof href === 'string' && isLinkAddress(href)) {
    marks.push({ type: 'link', attrs: { href } });
  }
  for (const type of PLAIN_MARKS) if (attributes[type]) marks.push({ type });
  return marks;
}

function addWords(to: TextNode[], raw: string, marks: TextMark[]) {
  const text = storable(raw);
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

/** The editor's lines, and the blocks between them. */
function linesOf(ops: EditorOp[]): (Line | { block: TextNode })[] {
  const lines: (Line | { block: TextNode })[] = [];
  const pictures = new Set<string>();
  function blockOf(insert: Record<string, unknown>): TextNode | undefined {
    const { rule, picture, video, [TABLE]: table } = insert;
    if (rule) return { type: 'rule' };
    if (table) return storedTable(table as TableValue);
    if (isVideo(video)) return { type: 'video', attrs: video };
    // A text may show a picture once.
    if (isPicture(picture) && !pictures.has(picture.id) && pictures.size < MAX_PICTURES) {
      pictures.add(picture.id);
      return { type: 'picture', attrs: picture };
    }
    // Anything else the editor might hold is left out.
    return undefined;
  }
  let parts: TextNode[][] = [[]];
  const finish = (attributes: Record<string, unknown>) => {
    lines.push({ parts, attributes });
    parts = [[]];
  };
  const finishWords = () => {
    if (parts.some((part) => part.length > 0)) finish({});
  };
  for (const { insert, attributes } of ops) {
    if (typeof insert === 'string') {
      insert.split('\n').forEach((piece, index) => {
        if (index > 0) finish(attributes ?? {});
        addWords(parts.at(-1)!, piece, marksOf(attributes));
      });
    } else if (insert?.softbreak === 'paragraph') {
      parts.push([]);
    } else if (insert?.softbreak) {
      parts.at(-1)!.push({ type: 'hardBreak' });
    } else if (insert) {
      const block = blockOf(insert);
      if (block) {
        finishWords();
        lines.push({ block });
      }
    }
  }
  finishWords();
  return lines;
}

const withContent = (node: TextNode, content: TextNode[]): TextNode =>
  content.length > 0 ? { ...node, content } : node;

const isEmptyLine = (node: TextNode | undefined) =>
  node?.type === 'paragraph' && !node.content && !node.attrs;

/** Takes out the lines that are there only so that the cursor can go beside a block. */
function withoutCursorLines(blocks: TextNode[]): TextNode[] {
  return blocks.filter((node, place) => {
    const beside = [blocks[place - 1], blocks[place + 1]].filter((one) => one !== undefined);
    return !(isEmptyLine(node) && beside.length > 0 && beside.every(isBlock));
  });
}

/** The editor's list as a stored text. Anything not allowed is left out. */
export function fromEditorOps(ops: EditorOp[]): TextBody {
  const blocks: TextNode[] = [];
  /** Where lines go: the text itself, or the box that the last line was in. */
  let into = blocks;
  let inBox: unknown;
  /** The lists still open, one for each level of nesting. */
  let open: TextNode[] = [];

  for (const line of linesOf(ops)) {
    const kind = 'block' in line ? undefined : line.attributes.box;
    const box = BOX_KINDS.find((known) => known === kind);
    if (box !== inBox) {
      open = [];
      inBox = box;
      into = blocks;
      if (box) {
        into = [];
        blocks.push({ type: 'box', attrs: { kind: box }, content: into });
      }
    }
    if ('block' in line) {
      open = [];
      blocks.push(line.block);
      continue;
    }
    const { parts, attributes } = line;
    if (attributes.list) {
      const type = attributes.list === 'ordered' ? 'orderedList' : 'bulletList';
      const asked = typeof attributes.indent === 'number' ? attributes.indent : 0;
      // A list can only be one level deeper than the one it is in.
      const level = Math.max(0, Math.min(asked, open.length, MAX_INDENT));
      open = open.slice(0, level + 1);
      let list = open[level];
      if (list?.type !== type) {
        list = { type, content: [] };
        if (level === 0) into.push(list);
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
    const attrs: TextAttrs = {
      ...(typeof asked === 'number' ? { level: asked >= 2 && asked <= 4 ? asked : 2 } : {}),
      ...(attributes.align === 'center' ? { align: 'center' } : {}),
    };
    const type = attrs.level ? 'heading' : 'paragraph';
    const node = Object.keys(attrs).length > 0 ? { type, attrs } : { type };
    for (const part of parts) into.push(withContent(node, part));
  }
  const content = withoutCursorLines(blocks);
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
}

export const tooLong = (body: TextBody) => JSON.stringify(body).length > TEXT_BODY_MAX_BYTES;
