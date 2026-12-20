// What a written text may hold (specs/005-course-management/data-model.md "Text body").
// Anything else is refused, so that nothing unknown can be saved, shown, or run.
import { MAX_TEXT_DEPTH, TEXT_BODY_MAX_BYTES, textBodySchema } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

type Json = Record<string, unknown>;
const text = (value: string, marks?: Json[]): Json => ({
  type: 'text',
  text: value,
  ...(marks ? { marks } : {}),
});
const paragraph = (...content: Json[]): Json => ({ type: 'paragraph', content });
const doc = (...content: Json[]): Json => ({ type: 'doc', content });
const accepts = (body: unknown) => textBodySchema.safeParse(body).success;

const cell = (type: string, attrs?: Json): Json => ({
  type,
  ...(attrs ? { attrs } : {}),
  content: [paragraph(text('x'))],
});

describe('a text that is allowed', () => {
  it('holds every format', () => {
    expect(
      accepts(
        doc(
          { type: 'heading', attrs: { level: 2 }, content: [text('Title')] },
          paragraph(
            text('plain '),
            text('bold', [{ type: 'bold' }]),
            text(' both', [{ type: 'bold' }, { type: 'italic' }]),
            { type: 'hardBreak' },
            text('link', [{ type: 'link', attrs: { href: 'https://example.com/a?b=c' } }]),
            text('mail', [{ type: 'link', attrs: { href: 'mailto:someone@example.com' } }]),
          ),
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  paragraph(text('one')),
                  {
                    type: 'orderedList',
                    content: [{ type: 'listItem', content: [paragraph(text('two'))] }],
                  },
                ],
              },
            ],
          },
          {
            type: 'orderedList',
            content: [{ type: 'listItem', content: [paragraph(text('one'))] }],
          },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [cell('tableHeader', { colspan: 2, rowspan: 1 }), cell('tableCell')],
              },
            ],
          },
        ),
      ),
    ).toBe(true);
  });

  it('holds underline, highlight, centered lines, boxes, and dividing lines', () => {
    const list = { type: 'listItem', content: [paragraph(text('bring a pen'))] };
    expect(
      accepts(
        doc(
          { type: 'heading', attrs: { level: 3, align: 'center' }, content: [text('Title')] },
          { type: 'paragraph', attrs: { align: 'center' }, content: [text('centered')] },
          paragraph(text('both', [{ type: 'underline' }, { type: 'highlight' }])),
          { type: 'rule' },
          ...['quote', 'scripture', 'key', 'todo'].map((kind) => ({
            type: 'box',
            attrs: { kind },
            content: [
              { type: 'heading', attrs: { level: 4 }, content: [text('In a box')] },
              paragraph(text('words')),
              { type: 'bulletList', content: [list] },
              { type: 'orderedList', content: [list] },
            ],
          })),
        ),
      ),
    ).toBe(true);
  });

  it('may be an empty paragraph, and may say what looks like HTML', () => {
    expect(accepts(doc({ type: 'paragraph' }))).toBe(true);
    // Text is never shown as HTML, so this is only words.
    expect(accepts(doc(paragraph(text('<script>alert(1)</script> <img src=x onerror=y>'))))).toBe(
      true,
    );
  });
});

describe('a text that is refused', () => {
  const link = (href: string) => doc(paragraph(text('x', [{ type: 'link', attrs: { href } }])));

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    'file:///etc/passwd',
    'ftp://example.com',
    '//example.com',
    '/relative',
    '',
    `https://example.com/${'a'.repeat(2100)}`,
  ])('with the link address %j', (href) => {
    expect(accepts(link(href))).toBe(false);
  });

  it.each<[string, Json]>([
    ['an image', { type: 'image', attrs: { src: 'x' } }],
    ['a script', { type: 'script', content: [text('x')] }],
    ['a code block', { type: 'codeBlock', content: [text('x')] }],
    ['a frame', { type: 'iframe' }],
    ['a block quote', { type: 'blockquote', content: [paragraph(text('x'))] }],
    ['a rule', { type: 'horizontalRule' }],
    ['a heading of level 1', { type: 'heading', attrs: { level: 1 }, content: [text('x')] }],
    ['a heading of level 5', { type: 'heading', attrs: { level: 5 }, content: [text('x')] }],
    ['a heading with a text level', { type: 'heading', attrs: { level: '2' } }],
    ['a heading with no level', { type: 'heading', content: [text('x')] }],
    ['a node with a style', { type: 'paragraph', attrs: { style: 'color:red' } }],
    ['a node with a class', { type: 'paragraph', attrs: { class: 'x' } }],
    ['a node with an event', { type: 'paragraph', onclick: 'x()' }],
    ['a node with no type', { content: [] }],
    ['a node whose type is not text', { type: 5 }],
    ['an empty text', paragraph(text(''))],
    ['a text with a control character', paragraph(text('a\u0000b'))],
    ['a text with a lone surrogate', paragraph(text('a\ud800b'))],
    ['a text with content', paragraph({ type: 'text', text: 'x', content: [] })],
    ['an unknown mark', paragraph(text('x', [{ type: 'strike' }]))],
    ['a style mark', paragraph(text('x', [{ type: 'textStyle', attrs: { color: 'red' } }]))],
    ['code', paragraph(text('x', [{ type: 'code' }]))],
    ['a mark twice', paragraph(text('x', [{ type: 'bold' }, { type: 'bold' }]))],
    [
      'a link with a target',
      paragraph(
        text('x', [{ type: 'link', attrs: { href: 'https://example.com', target: '_blank' } }]),
      ),
    ],
    ['a link with no address', paragraph(text('x', [{ type: 'link' }]))],
    ['bold with attributes', paragraph(text('x', [{ type: 'bold', attrs: { x: 1 } }]))],
  ])('with %s', (_what, node) => {
    expect(accepts(doc(node))).toBe(false);
  });

  const box = (attrs: unknown, ...content: Json[]) => ({ type: 'box', attrs, content }) as Json;

  it.each<[string, Json]>([
    [
      'a mark that says how',
      paragraph(text('x', [{ type: 'highlight', attrs: { color: 'red' } }])),
    ],
    ['an underline that says how', paragraph(text('x', [{ type: 'underline', style: 'wavy' }]))],
    ['a line aligned right', { type: 'paragraph', attrs: { align: 'right' } }],
    ['a line aligned to nothing', { type: 'paragraph', attrs: {} }],
    ['a list that is aligned', { type: 'bulletList', attrs: { align: 'center' }, content: [] }],
    ['a level on a paragraph', { type: 'paragraph', attrs: { level: 2 } }],
    ['a box of an unknown kind', box({ kind: 'danger' }, paragraph(text('x')))],
    ['a box whose kind is a class', box({ kind: 'key x' }, paragraph(text('x')))],
    ['a box whose kind is a list', box({ kind: ['key'] }, paragraph(text('x')))],
    ['a box named after part of every object', box({ kind: 'constructor' }, paragraph(text('x')))],
    ['a box of no kind', { type: 'box', content: [paragraph(text('x'))] }],
    ['a box with a style', box({ kind: 'key', style: 'x' }, paragraph(text('x')))],
    ['an empty box', box({ kind: 'key' })],
    ['words straight in a box', box({ kind: 'key' }, text('x'))],
    ['a box in a box', box({ kind: 'key' }, box({ kind: 'todo' }, paragraph(text('x'))))],
    ['a dividing line in a box', box({ kind: 'key' }, { type: 'rule' })],
    [
      'a table in a box',
      box(
        { kind: 'key' },
        { type: 'table', content: [{ type: 'tableRow', content: [cell('tableCell')] }] },
      ),
    ],
    ['a dividing line with content', { type: 'rule', content: [] }],
    ['a dividing line with attributes', { type: 'rule', attrs: { width: 9 } }],
    [
      'a dividing line in a list',
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'rule' }] }] },
    ],
  ])('with %s', (_what, node) => {
    expect(accepts(doc(node))).toBe(false);
  });

  it.each<[string, Json]>([
    ['a table cell spanning 0 columns', { colspan: 0 }],
    ['a table cell spanning 21 columns', { colspan: 21 }],
    ['a table cell with a text span', { rowspan: '2' }],
    ['a table cell with a width', { colwidth: [100] }],
    ['a table cell with another attribute', { style: 'x' }],
  ])('with %s', (_what, attrs) => {
    const table = {
      type: 'table',
      content: [{ type: 'tableRow', content: [cell('tableCell', attrs)] }],
    };
    expect(accepts(doc(table))).toBe(false);
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['null', null],
    ['text', 'hello'],
    ['HTML', '<p>hello</p>'],
    ['a list', [paragraph(text('x'))]],
    ['a document that is not one', { type: 'paragraph', content: [] }],
    ['a document with no content', { type: 'doc' }],
    ['a document with no blocks', doc()],
    ['content that is not a list', { type: 'doc', content: 'x' }],
    ['a document with another key', { type: 'doc', content: [{ type: 'paragraph' }], extra: 1 }],
    ['a document with attributes', { type: 'doc', attrs: {}, content: [{ type: 'paragraph' }] }],
  ])('when it is %s', (_what, body) => {
    expect(accepts(body)).toBe(false);
  });

  it('with a block where only text may go', () => {
    expect(accepts(doc({ type: 'paragraph', content: [paragraph(text('x'))] }))).toBe(false);
    expect(accepts(doc({ type: 'bulletList', content: [paragraph(text('x'))] }))).toBe(false);
    expect(accepts(doc({ type: 'listItem', content: [paragraph(text('x'))] }))).toBe(false);
  });

  it('with keys that could change what an object is', () => {
    const body = JSON.parse(
      '{"type":"doc","content":[{"type":"paragraph","__proto__":{"x":1}}]}',
    ) as unknown;
    expect(accepts(body)).toBe(false);
  });

  it('nested deeper than the limit', () => {
    let node: Json = paragraph(text('x'));
    for (let level = 0; level < MAX_TEXT_DEPTH; level += 1) {
      node = { type: 'bulletList', content: [{ type: 'listItem', content: [node] }] };
    }
    expect(accepts(doc(node))).toBe(false);
    let fits: Json = paragraph(text('x'));
    for (let level = 0; level < 5; level += 1) {
      fits = { type: 'bulletList', content: [{ type: 'listItem', content: [fits] }] };
    }
    expect(accepts(doc(fits))).toBe(true);
  });

  it('larger than the limit', () => {
    const paragraphs = Array.from({ length: 200 }, () => paragraph(text('x'.repeat(1000))));
    expect(JSON.stringify(doc(...paragraphs)).length).toBeGreaterThan(TEXT_BODY_MAX_BYTES);
    expect(accepts(doc(...paragraphs))).toBe(false);
  });
});
