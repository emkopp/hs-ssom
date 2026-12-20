// What a written text may hold (specs/005-course-management/data-model.md "Text body" and
// specs/010-teach-and-weeks/data-model.md "Text and syllabus body").
//
// A text is stored and sent as the editor's structured document, never as HTML. This file is
// the whole list of what it may contain: any node, mark, or attribute that is not named here
// makes the text invalid, so nothing unknown can be saved, shown, or run. The API checks every
// text with it, and the page checks again before showing one.
import { z } from 'zod';
import { sectionSchema, titleSchema } from './courses.ts';

export const MAX_TEXT_DEPTH = 20;
export const TEXT_BODY_MAX_BYTES = 100 * 1024;
const MAX_LINK_LENGTH = 2000;
const MAX_SPAN = 20;

/** Marks that say nothing more than that they are there. */
const PLAIN_MARKS = ['bold', 'italic', 'underline', 'highlight'] as const;
export const BOX_KINDS = ['quote', 'scripture', 'key', 'todo'] as const;
export type BoxKind = (typeof BOX_KINDS)[number];

export interface TextMark {
  type: (typeof PLAIN_MARKS)[number] | 'link';
  attrs?: { href: string };
}

export interface TextAttrs {
  /** Headings. */
  level?: number;
  /** Paragraphs and headings. Left when absent. */
  align?: 'center';
  /** Boxes. */
  kind?: BoxKind;
  /** Table cells. */
  colspan?: number;
  rowspan?: number;
}

export interface TextNode {
  type: string;
  attrs?: TextAttrs;
  content?: TextNode[];
  text?: string;
  marks?: TextMark[];
}

export interface TextBody {
  type: 'doc';
  content: TextNode[];
}

const BLOCKS = ['paragraph', 'heading', 'bulletList', 'orderedList', 'table'];

/** For each kind of node: what it may hold, and whether it must hold something. */
const CONTAINERS: Record<string, { children: string[]; required: boolean }> = {
  doc: { children: [...BLOCKS, 'box', 'rule'], required: true },
  box: { children: ['paragraph', 'heading', 'bulletList', 'orderedList'], required: true },
  paragraph: { children: ['text', 'hardBreak'], required: false },
  heading: { children: ['text', 'hardBreak'], required: false },
  bulletList: { children: ['listItem'], required: true },
  orderedList: { children: ['listItem'], required: true },
  listItem: { children: BLOCKS, required: true },
  table: { children: ['tableRow'], required: true },
  tableRow: { children: ['tableHeader', 'tableCell'], required: true },
  tableHeader: { children: BLOCKS, required: true },
  tableCell: { children: BLOCKS, required: true },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Only these keys, and no others. An own "__proto__" key counts as another. */
const hasOnly = (value: Record<string, unknown>, allowed: string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));

const whole = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

// A web address with a host, or a mail address. Nothing else, so no script or data address.
const WEB_ADDRESS = /^https?:\/\/[^\s/?#]+(?:[/?#]\S*)?$/i;
const MAIL_ADDRESS = /^mailto:[^\s?]+(?:\?\S*)?$/i;

export function isLinkAddress(href: unknown): boolean {
  if (typeof href !== 'string' || href.length === 0 || href.length > MAX_LINK_LENGTH) return false;
  // No spaces or control characters, which browsers quietly remove inside an address.
  if (/[\s\p{Cc}]/u.test(href)) return false;
  return WEB_ADDRESS.test(href) || MAIL_ADDRESS.test(href);
}

function validMarks(marks: unknown): boolean {
  if (!Array.isArray(marks)) return false;
  const seen = new Set<unknown>();
  for (const mark of marks as unknown[]) {
    if (!isRecord(mark) || seen.has(mark.type)) return false;
    seen.add(mark.type);
    if (PLAIN_MARKS.some((plain) => plain === mark.type)) {
      if (!hasOnly(mark, ['type'])) return false;
    } else if (mark.type === 'link') {
      if (!hasOnly(mark, ['type', 'attrs']) || !isRecord(mark.attrs)) return false;
      if (!hasOnly(mark.attrs, ['href']) || !isLinkAddress(mark.attrs.href)) return false;
    } else {
      return false;
    }
  }
  return true;
}

function validAttrs(type: string, node: Record<string, unknown>): boolean {
  if (type === 'heading' || (type === 'paragraph' && node.attrs !== undefined)) {
    if (!isRecord(node.attrs)) return false;
    const { level, align } = node.attrs;
    if (align !== undefined && align !== 'center') return false;
    return type === 'heading'
      ? hasOnly(node.attrs, ['level', 'align']) && whole(level, 2, 4)
      : hasOnly(node.attrs, ['align']) && align === 'center';
  }
  if (type === 'box') {
    if (!isRecord(node.attrs) || !hasOnly(node.attrs, ['kind'])) return false;
    const { kind } = node.attrs;
    return BOX_KINDS.some((known) => known === kind);
  }
  if (type === 'tableCell' || type === 'tableHeader') {
    if (node.attrs === undefined) return true;
    if (!isRecord(node.attrs) || !hasOnly(node.attrs, ['colspan', 'rowspan'])) return false;
    return [node.attrs.colspan, node.attrs.rowspan].every(
      (span) => span === undefined || whole(span, 1, MAX_SPAN),
    );
  }
  return node.attrs === undefined;
}

function validNode(node: unknown, allowed: string[], depth: number): boolean {
  if (depth > MAX_TEXT_DEPTH || !isRecord(node)) return false;
  const type = node.type;
  if (typeof type !== 'string' || !allowed.includes(type)) return false;

  if (type === 'text') {
    if (!hasOnly(node, ['type', 'text', 'marks'])) return false;
    // Words only: no control characters, and no halves of a character.
    if (typeof node.text !== 'string' || node.text.length === 0) return false;
    if (/[\p{Cc}\p{Surrogate}]/u.test(node.text)) return false;
    return node.marks === undefined || validMarks(node.marks);
  }
  if (type === 'hardBreak' || type === 'rule') return hasOnly(node, ['type']);

  const container = CONTAINERS[type];
  if (!container || !hasOnly(node, ['type', 'attrs', 'content'])) return false;
  if (!validAttrs(type, node)) return false;
  if (node.content === undefined) return !container.required;
  if (!Array.isArray(node.content)) return false;
  const content = node.content as unknown[];
  if (container.required && content.length === 0) return false;
  return content.every((child) => validNode(child, container.children, depth + 1));
}

/** The size in bytes when stored. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

function isTextBody(value: unknown): value is TextBody {
  if (!isRecord(value) || value.type !== 'doc' || !hasOnly(value, ['type', 'content'])) {
    return false;
  }
  if (!validNode(value, ['doc'], 1)) return false;
  return utf8Length(JSON.stringify(value)) <= TEXT_BODY_MAX_BYTES;
}

export const textBodySchema = z.custom<TextBody>(isTextBody, 'This text cannot be saved.');

const versionSchema = z.number().int().min(1);

/** A new text in a section. The title is checked like any other. */
export const addTextSchema = z.strictObject({
  title: titleSchema,
  body: textBodySchema,
});

/** The body only: the title is changed with the course's outline. */
export const saveTextSchema = z.strictObject({ version: versionSchema, body: textBodySchema });

/** What a text holds before anything is written in it. */
export const EMPTY_TEXT: TextBody = { type: 'doc', content: [{ type: 'paragraph' }] };

/** A course has one syllabus. Until it is first saved, it is empty and at version 0. */
export const syllabusSchema = z.strictObject({
  version: z.number().int().min(0),
  body: textBodySchema,
});
export const saveSyllabusSchema = syllabusSchema;

export const textSchema = z.strictObject({
  title: z.string(),
  body: textBodySchema,
  version: versionSchema,
  mayEdit: z.boolean(),
});

export const createdTextSchema = z.strictObject({ id: z.guid(), version: versionSchema });
export const savedTextSchema = z.strictObject({ version: versionSchema });

/** A week with its texts, by item ID, so that a page can show all of it at once. */
export const weekSchema = z.strictObject({
  section: sectionSchema,
  texts: z.record(z.guid(), savedTextSchema.extend({ body: textBodySchema })),
});

export type Week = z.infer<typeof weekSchema>;
export type AddText = z.infer<typeof addTextSchema>;
export type SaveText = z.infer<typeof saveTextSchema>;
export type Text = z.infer<typeof textSchema>;
export type Syllabus = z.infer<typeof syllabusSchema>;
export type SaveSyllabus = z.infer<typeof saveSyllabusSchema>;
