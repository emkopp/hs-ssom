// Turning what the editor holds into what is stored (specs/005-course-management/data-model.md
// "Text body"). The editor's own document carries extra attributes, such as the target of a
// link or the width of a table column. This keeps only what a stored text may hold, so that
// whatever was pasted, the result passes the API's check or is left out.
import {
  TEXT_BODY_MAX_BYTES,
  isLinkAddress,
  type TextBody,
  type TextMark,
  type TextNode,
} from '@hs-ssom/shared';

export const EMPTY_TEXT: TextBody = { type: 'doc', content: [{ type: 'paragraph' }] };

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null;
const span = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 20 ? value : 1;

function cleanMarks(marks: unknown): TextMark[] | undefined {
  if (!Array.isArray(marks)) return undefined;
  const kept: TextMark[] = [];
  for (const mark of marks as unknown[]) {
    if (!isObject(mark)) continue;
    if (mark.type === 'bold' || mark.type === 'italic') {
      if (!kept.some((one) => one.type === mark.type)) kept.push({ type: mark.type });
    } else if (mark.type === 'link' && isObject(mark.attrs)) {
      const href = mark.attrs.href;
      if (
        typeof href === 'string' &&
        isLinkAddress(href) &&
        !kept.some((one) => one.type === 'link')
      ) {
        kept.push({ type: 'link', attrs: { href } });
      }
    }
  }
  return kept.length > 0 ? kept : undefined;
}

function cleanNode(node: unknown): TextNode | undefined {
  if (!isObject(node) || typeof node.type !== 'string') return undefined;
  const { type } = node;
  if (type === 'text') {
    // Control characters and halves of a character become spaces.
    const text =
      typeof node.text === 'string' ? node.text.replace(/[\p{Cc}\p{Surrogate}]/gu, ' ') : '';
    if (text.length === 0) return undefined;
    const marks = cleanMarks(node.marks);
    return { type, text, ...(marks ? { marks } : {}) };
  }
  if (type === 'hardBreak') return { type };

  const content = Array.isArray(node.content)
    ? (node.content as unknown[]).flatMap((child) => cleanNode(child) ?? [])
    : [];
  const attrs = isObject(node.attrs) ? node.attrs : {};
  switch (type) {
    case 'heading': {
      const level = attrs.level;
      return {
        type,
        attrs: { level: typeof level === 'number' && level >= 2 && level <= 4 ? level : 2 },
        ...(content.length > 0 ? { content } : {}),
      };
    }
    case 'paragraph':
      return { type, ...(content.length > 0 ? { content } : {}) };
    case 'tableCell':
    case 'tableHeader': {
      const colspan = span(attrs.colspan);
      const rowspan = span(attrs.rowspan);
      return {
        type,
        ...(colspan > 1 || rowspan > 1 ? { attrs: { colspan, rowspan } } : {}),
        content: content.length > 0 ? content : [{ type: 'paragraph' }],
      };
    }
    case 'listItem':
      return { type, content: content.length > 0 ? content : [{ type: 'paragraph' }] };
    case 'bulletList':
    case 'orderedList':
    case 'table':
    case 'tableRow':
      return content.length > 0 ? { type, content } : undefined;
    default:
      return undefined;
  }
}

/** The editor's document as a stored text. Anything not allowed is left out. */
export function storable(document: unknown): TextBody {
  const content =
    isObject(document) && Array.isArray(document.content)
      ? (document.content as unknown[]).flatMap((child) => cleanNode(child) ?? [])
      : [];
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
}

export const tooLong = (body: TextBody) => JSON.stringify(body).length > TEXT_BODY_MAX_BYTES;
