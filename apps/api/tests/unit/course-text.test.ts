// What a written text may hold (docs/specs/005-course-management/data-model.md "Text body").
// Anything else is refused, so that nothing unknown can be saved, shown, or run.
import {
  MAX_PICTURES,
  MAX_TEXT_DEPTH,
  TEXT_BODY_MAX_BYTES,
  picturesIn,
  textBodySchema,
  videoOf,
  videoPage,
  videoPlayer,
  type TextBody,
} from '@hs-ssom/shared';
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

// docs/specs/010-teach-and-weeks/data-model.md "Text and syllabus body".
describe('pictures and videos in a text', () => {
  const pictureId = (n: number) => `019a0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const pictureAttrs = { id: pictureId(1), alt: 'Morning light', width: 1600, height: 900 };
  const videoAttrs = { id: 'a1B2c3D4e-_', title: 'Watch before class', start: 90 };
  const picture = (over: Json = {}) => ({ type: 'picture', attrs: { ...pictureAttrs, ...over } });
  const video = (over: Json = {}) => ({ type: 'video', attrs: { ...videoAttrs, ...over } });
  const without = (attrs: Json, name: string) =>
    Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== name));

  it('are allowed, and the pictures are found in order', () => {
    const body = doc(
      picture(),
      paragraph(text('words')),
      video(),
      video({ start: 0 }),
      picture({ id: pictureId(2), alt: '', width: 1, height: 1 }),
    );
    expect(accepts(body)).toBe(true);
    expect(picturesIn(body as unknown as TextBody).map(({ id }) => id)).toEqual([
      pictureId(1),
      pictureId(2),
    ]);
  });

  it.each<[string, Json]>([
    ['an ID that is an address', picture({ id: 'https://example.com/a.jpg' })],
    ['an ID that is a path', picture({ id: '../../files/secret' })],
    ['a description that is too long', picture({ alt: 'x'.repeat(251) })],
    ['a description with a control character', picture({ alt: 'a\u0000b' })],
    ['no width', picture({ width: 0 })],
    ['a size over the limit', picture({ height: 1601 })],
    ['a size in words', picture({ width: '100' })],
    ['part of a pixel', picture({ width: 1.5 })],
    ['an address', picture({ src: 'https://example.com/a.jpg' })],
    ['an event', picture({ onerror: 'x()' })],
    ['content', { ...picture(), content: [] }],
    ['no attributes', { type: 'picture' }],
    ...Object.keys(pictureAttrs).map((name): [string, Json] => [
      `no "${name}"`,
      { type: 'picture', attrs: without(pictureAttrs, name) },
    ]),
  ])('refuses a picture with %s', (_what, node) => {
    expect(accepts(doc(node))).toBe(false);
  });

  it.each<[string, Json]>([
    ['an address as its ID', video({ id: 'https://youtu.be/a1B2c3D4e-_' })],
    ['an ID that is too short', video({ id: 'a1B2c3D4e-' })],
    ['an ID that is too long', video({ id: 'a1B2c3D4e-_x' })],
    ['an ID that goes somewhere else', video({ id: '../a?b=c&d/' })],
    ['an ID with a new line', video({ id: 'a1B2c3D4e-_\n' })],
    ['an empty title', video({ title: ' ' })],
    ['a title that is too long', video({ title: 'x'.repeat(101) })],
    ['a start below 0', video({ start: -1 })],
    ['a start after a day', video({ start: 86_401 })],
    ['a start in words', video({ start: '90' })],
    ['an address', video({ src: 'https://example.com' })],
    ['content', { ...video(), content: [] }],
    ['no attributes', { type: 'video' }],
    ...Object.keys(videoAttrs).map((name): [string, Json] => [
      `no "${name}"`,
      { type: 'video', attrs: without(videoAttrs, name) },
    ]),
  ])('refuses a video with %s', (_what, node) => {
    expect(accepts(doc(node))).toBe(false);
  });

  it.each(['picture', 'video'])('refuses a %s inside anything else', (kind) => {
    const node = kind === 'picture' ? picture() : video();
    expect(accepts(doc({ type: 'box', attrs: { kind: 'key' }, content: [node] }))).toBe(false);
    expect(accepts(doc(paragraph(node)))).toBe(false);
    const item = { type: 'listItem', content: [node] };
    expect(accepts(doc({ type: 'bulletList', content: [item] }))).toBe(false);
    const inCell = { type: 'tableCell', content: [node] };
    const table = { type: 'table', content: [{ type: 'tableRow', content: [inCell] }] };
    expect(accepts(doc(table))).toBe(false);
  });

  it('refuses the same picture twice, and more pictures than the limit', () => {
    const many = (count: number) =>
      doc(...Array.from({ length: count }, (_, n) => picture({ id: pictureId(n + 1) })));
    expect(accepts(many(MAX_PICTURES))).toBe(true);
    expect(accepts(many(MAX_PICTURES + 1))).toBe(false);
    expect(accepts(doc(picture(), picture()))).toBe(false);
    // A video may be shown twice.
    expect(accepts(doc(video(), video()))).toBe(true);
  });
});

describe('the address of a YouTube video', () => {
  const id = 'a1B2c3D4e-_';

  it.each<[string, number]>([
    [`https://www.youtube.com/watch?v=${id}`, 0],
    [`http://youtube.com/watch?v=${id}`, 0],
    [`youtube.com/watch?v=${id}`, 0],
    [`  https://m.youtube.com/watch?v=${id}  `, 0],
    [`https://music.youtube.com/watch?v=${id}&feature=share`, 0],
    [`HTTPS://WWW.YouTube.com/watch?v=${id}`, 0],
    [`https://www.youtube.com/watch?list=PL123&v=${id}&index=2`, 0],
    [`https://www.youtube.com/watch?v=${id}&t=90s`, 90],
    [`https://www.youtube.com/watch?v=${id}&t=1h2m3s`, 3723],
    [`https://youtu.be/${id}`, 0],
    [`https://youtu.be/${id}?si=abc&t=90`, 90],
    [`https://youtu.be/${id}?t=1m30s`, 90],
    [`https://www.youtube.com/shorts/${id}`, 0],
    [`https://www.youtube.com/live/${id}?si=abc`, 0],
    [`https://www.youtube.com/embed/${id}?start=45`, 45],
    [`https://www.youtube-nocookie.com/embed/${id}`, 0],
    // A time that makes no sense is left out.
    [`https://youtu.be/${id}?t=soon`, 0],
    [`https://youtu.be/${id}?t=99999`, 0],
  ])('is understood: %s', (address, start) => {
    expect(videoOf(address)).toEqual({ id, start });
  });

  it.each([
    '',
    id,
    'https://www.youtube.com/',
    'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?v=short',
    `https://www.youtube.com/watch?v=${id}x`,
    'https://www.youtube.com/playlist?list=PL1234567890',
    'https://www.youtube.com/@someone',
    'https://www.youtube.com/channel/UC123456789',
    `https://vimeo.com/${id}`,
    `https://youtube.com.example.com/watch?v=${id}`,
    `https://notyoutube.com/watch?v=${id}`,
    `https://youtube.com@example.com/watch?v=${id}`,
    `https://example.com/?x=https://youtu.be/${id}`,
    `https://youtube.com:8443/watch?v=${id}`,
    `javascript:alert("youtu.be/${id}")`,
    `ftp://youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}/more`,
    `<iframe src="https://www.youtube.com/embed/${id}"></iframe>`,
  ])('is refused: %j', (address) => {
    expect(videoOf(address)).toBeUndefined();
  });

  it('is made again from the ID and the start alone', () => {
    expect(videoPage(id, 0)).toBe(`https://www.youtube.com/watch?v=${id}`);
    expect(videoOf(videoPage(id, 90))).toEqual({ id, start: 90 });
    expect(videoPlayer(id, 0)).toBe(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`);
    expect(videoOf(videoPlayer(id, 90))).toEqual({ id, start: 90 });
  });
});
