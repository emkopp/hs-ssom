// Written texts: adding, reading, and editing them
// (specs/005-course-management/contracts/pages-and-text.md, and for the editor
// specs/007-courses-cleanup/contracts/pages.md).
import { textBodySchema, type Ability, type Course, type TextBody } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import Quill from 'quill/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { fromEditorOps, hasTable, toEditorOps } from '../src/features/courses/text.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const ITEM = '019a0000-0000-4000-8000-0000000000b1';
const COURSE = `/courses/${CLASS}/${YEAR}`;
const ITEM_PAGE = `${COURSE}/items/${ITEM}`;
const API = `/api/courses/${CLASS}/${YEAR}`;

const paragraph = (...content: object[]) => ({ type: 'paragraph', content });
const words = (text: string, marks?: object[]) => ({
  type: 'text',
  text,
  ...(marks ? { marks } : {}),
});
const doc = (...content: object[]): TextBody => ({ type: 'doc', content }) as TextBody;

let abilities: Ability[];
let course: Course;
let stored: { title: string; body: TextBody; version: number; mayEdit: boolean };
let requests: { method: string; path: string; key: string | null; body: unknown }[];
let textReply: ((method: string) => Response | undefined) | undefined;

beforeAll(async () => {
  // jsdom does not lay anything out, which the editor asks about when it scrolls.
  const none = { length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] };
  const box = { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0 };
  Range.prototype.getClientRects = () => none as unknown as DOMRectList;
  window.scrollTo = () => undefined;
  Range.prototype.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
  document.elementFromPoint = () => null;
  // The editor loads on first use. Loading it here keeps a busy computer from making the first
  // test wait for it.
  await import('../src/features/courses/text-editor.tsx');
}, 30_000);

beforeEach(() => {
  abilities = ['notes.own', 'courses.view'];
  course = {
    className: '2026-27',
    yearName: 'First year',
    mayEdit: true,
    version: 4,
    sections: [
      {
        id: SECTION,
        title: 'Weeks 1 and 2',
        items: [{ id: ITEM, kind: 'text', title: 'Reading notes' }],
      },
    ],
  };
  stored = {
    title: 'Reading notes',
    body: doc(
      { type: 'heading', attrs: { level: 2 }, content: [words('First topic')] },
      paragraph(
        words('Some '),
        words('strong', [{ type: 'bold' }]),
        words(' and '),
        words('a link', [{ type: 'link', attrs: { href: 'https://example.com/page' } }]),
      ),
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [paragraph(words('Listed'))] }],
      },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [{ type: 'tableCell', content: [paragraph(words('In a cell'))] }],
          },
        ],
      },
    ),
    version: 3,
    mayEdit: true,
  };
  requests = [];
  textReply = undefined;
  signedIn();
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      const method = init?.method ?? 'GET';
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined;
      requests.push({
        method,
        path: url.pathname,
        key: new Headers(init?.headers).get('idempotency-key'),
        body,
      });
      if (url.pathname.includes('/texts/') || url.pathname.endsWith('/texts')) {
        const early = textReply?.(method);
        if (early) return early;
        if (method === 'POST') return json({ id: ITEM, version: 1 }, 201);
        if (method === 'PUT') return json({ version: stored.version + 1 });
        return json({ ...stored, mayEdit: course.mayEdit });
      }
      if (method === 'PUT') {
        const change = body as { version: number; sections: Course['sections'] };
        const held = course.sections.flatMap((one) => one.items);
        course = {
          ...course,
          version: change.version + 1,
          sections: change.sections.map((one) => ({
            ...one,
            items: one.items.map((item) => ({
              ...held.find((was) => was.id === item.id)!,
              title: item.title,
            })),
          })),
        };
        return json(course);
      }
      return json(course);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(address: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [address] }), {
    navigate: vi.fn(),
  });
  render(
    <App
      router={router}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    />,
  );
}

const button = (name: string) => screen.findByRole('button', { name });
const editor = () => screen.findByRole('textbox', { name: 'Text' });
const sent = (method: string) => requests.filter((one) => one.method === method);
const lastBody = (method: string) => sent(method).at(-1)?.body as Record<string, unknown>;

/** What a browser gives the page when something is pasted into it. */
function paste(target: HTMLElement, html: string, plain = '') {
  fireEvent.paste(target, {
    clipboardData: { getData: (type: string) => (type === 'text/html' ? html : plain) },
  });
}

describe('reading a text', () => {
  it('shows what was written, in its formats', async () => {
    stored.mayEdit = false;
    course.mayEdit = false;
    open(ITEM_PAGE);
    expect(await screen.findByRole('heading', { name: 'Reading notes', level: 1 })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'First topic', level: 2 })).toBeDefined();
    expect(screen.getByText('strong').tagName).toBe('STRONG');
    const link = screen.getByRole('link', { name: 'a link' });
    expect(link.getAttribute('href')).toBe('https://example.com/page');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(screen.getByRole('listitem')).toBeDefined();
    expect(screen.getByRole('cell', { name: 'In a cell' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows what looks like HTML as words, and does not show a refused text', async () => {
    stored.body = doc(paragraph(words('<img src=x onerror=alert(1)> <script>x</script>')));
    open(ITEM_PAGE);
    expect(await screen.findByText(/<img src=x onerror=alert\(1\)>/)).toBeDefined();
    expect(document.querySelector('.text-body img, .text-body script')).toBeNull();
    cleanup();

    // A body that the rules refuse, as if it had reached the page some other way.
    stored.body = doc(paragraph(words('x', [{ type: 'link', attrs: { href: 'javascript:x' } }])));
    open(ITEM_PAGE);
    expect(await screen.findByText('The text could not be loaded.')).toBeDefined();
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('says when the text cannot be loaded', async () => {
    textReply = () =>
      json({ error: { code: 'not_found', message: 'No.' }, correlationId: 'r' }, 404);
    open(ITEM_PAGE);
    expect(await screen.findByText(/The text could not be loaded\./)).toBeDefined();
  });

  it('is shown in the course as a link', async () => {
    course.mayEdit = false;
    open(COURSE);
    const link = await screen.findByRole('link', { name: 'Reading notes' });
    expect(link.getAttribute('href')).toBe(ITEM_PAGE);
    expect(screen.queryByRole('button', { name: 'Add text' })).toBeNull();
  });
});

describe('writing a text', () => {
  it('adds one to a section, made safe on the way in', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: ' Week one ' } });
    paste(
      await editor(),
      '<h1>Big</h1><p style="color:red" class="x">Hello <b>world</b> <u>under</u></p>' +
        '<img src="https://example.com/a.png"><script>alert(1)</script>' +
        '<a href="javascript:alert(1)">bad</a> <a href="https://example.com/ok">good</a>',
    );
    await screen.findByText('world');
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('POST')).toHaveLength(1));

    const post = sent('POST')[0]!;
    expect(post.path).toBe(`${API}/sections/${SECTION}/texts`);
    expect(post.key).toBeTruthy();
    const saved = JSON.stringify(post.body);
    expect(post.body).toMatchObject({ title: 'Week one' });
    for (const gone of [
      'image',
      'script',
      'javascript',
      'color',
      'style',
      'underline',
      '"class"',
    ]) {
      expect(saved).not.toContain(gone);
    }
    expect(saved).toContain('"bold"');
    expect(saved).toContain('https://example.com/ok');
    expect(saved).toContain('Hello ');
    // Shown again from the course afterwards.
    expect(await screen.findByRole('link', { name: 'Reading notes' })).toBeDefined();
  });

  it('has one toolbar with these six buttons, by name', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    await editor();
    const toolbar = screen.getByRole('toolbar', { name: 'Formatting' });
    expect(
      within(toolbar)
        .getAllByRole('button')
        .map((one) => one.getAttribute('aria-label')),
    ).toEqual(['Heading', 'Bold', 'Italic', 'Bulleted list', 'Numbered list', 'Link']);
    expect(screen.queryByRole('button', { name: 'Table' })).toBeNull();
  });

  it.each([
    ['Heading', 'h2'],
    ['Bulleted list', 'li[data-list="bullet"]'],
    ['Numbered list', 'li[data-list="ordered"]'],
  ])('turns a line into "%s", and back', async (name, selector) => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    const box = await editor();
    fireEvent.click(await button(name));
    await vi.waitFor(() => expect(box.querySelector(selector)).not.toBeNull());
    expect((await button(name)).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(await button(name));
    await vi.waitFor(() => expect(box.querySelector(selector)).toBeNull());
  });

  it.each([
    ['Bold', 'bold'],
    ['Italic', 'italic'],
  ])('writes in %s', async (name, mark) => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Week one' } });
    const box = await editor();
    paste(box, '<p>words</p>', 'words');
    const quill = Quill.find(box.parentElement!) as Quill;
    quill.setSelection(0, 5);
    fireEvent.click(await button(name));
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('POST')).toHaveLength(1));
    expect(lastBody('POST').body).toEqual(doc(paragraph(words('words', [{ type: mark }]))));
  });

  it('adds a link to the selected words, and takes it away again', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    const box = await editor();
    paste(box, '<p>words</p>', 'words');
    const quill = Quill.find(box.parentElement!) as Quill;
    quill.setSelection(0, 5);
    fireEvent.click(await button('Link'));
    fireEvent.change(await screen.findByLabelText('Link address'), {
      target: { value: 'example.com/page' },
    });
    fireEvent.keyDown(screen.getByLabelText('Link address'), { key: 'Enter' });
    await vi.waitFor(() =>
      expect(box.querySelector('a')?.getAttribute('href')).toBe('https://example.com/page'),
    );
    expect(screen.queryByLabelText('Link address')).toBeNull();

    quill.setSelection(2, 0);
    fireEvent.click(await button('Link'));
    await vi.waitFor(() => expect(box.querySelector('a')).toBeNull());
  });

  // As Google Docs copies: everything inside a "bold" tag that is not bold, and the real
  // formats as styles.
  it('keeps bold and italic that were pasted as styles', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Week one' } });
    paste(
      await editor(),
      '<b style="font-weight:normal"><p><span style="font-weight:400">plain </span>' +
        '<span style="font-weight:700">heavy</span><span style="font-weight:400"> then </span>' +
        '<span style="color:red;font-style:italic">slanted</span></p></b>',
    );
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('POST')).toHaveLength(1));
    expect(lastBody('POST').body).toEqual(
      doc(
        paragraph(
          words('plain '),
          words('heavy', [{ type: 'bold' }]),
          words(' then '),
          words('slanted', [{ type: 'italic' }]),
        ),
      ),
    );
  });

  it('keeps the words of a pasted table, and no table', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    const box = await editor();
    paste(box, '<table><tr><td>one</td><td>two</td></tr></table>');
    await vi.waitFor(() => expect(box.textContent).toContain('two'));
    expect(box.textContent).toContain('one');
    expect(box.querySelector('table')).toBeNull();
  });

  it('refuses a link address that is not a web or mail address', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    const box = await editor();
    paste(box, '<p>words</p>', 'words');
    await screen.findByText('words');
    fireEvent.click(await button('Link'));
    fireEvent.change(await screen.findByLabelText('Link address'), {
      target: { value: 'javascript:alert(1)' },
    });
    fireEvent.keyDown(screen.getByLabelText('Link address'), { key: 'Enter' });
    expect(box.querySelector('a')).toBeNull();
  });

  it('adds no styles that the security rules would block', async () => {
    // The policy blocks a style attribute written in markup, which is what setAttribute does.
    // Setting a style through the element's own properties is allowed, and is how the editor
    // places things.
    const written: string[] = [];
    const setAttribute = Element.prototype.setAttribute;
    vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (
      this: Element,
      name: string,
      value: string,
    ) {
      if (name.toLowerCase() === 'style') written.push(value);
      setAttribute.call(this, name, value);
    });
    const styles = document.querySelectorAll('style').length;
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    const box = await editor();
    paste(box, '<p style="color:red">x</p><table><tr><td style="width:9px">y</td></tr></table>');
    await screen.findByText('y');
    expect(document.querySelectorAll('style')).toHaveLength(styles);
    expect(written).toEqual([]);
    vi.restoreAllMocks();
  });

  it('does not send it again when the first try is repeated', async () => {
    textReply = (method) =>
      method === 'POST'
        ? json({ error: { code: 'internal_error', message: 'No.' }, correlationId: 'r' }, 500)
        : undefined;
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Week one' } });
    paste(await editor(), '<p>words</p>', 'words');
    await screen.findByText('words');
    fireEvent.click(await button('Save text'));
    expect(await screen.findByText(/The change was not saved\. Try again\./)).toBeDefined();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('POST')).toHaveLength(2));
    expect(sent('POST')[1]!.key).toBe(sent('POST')[0]!.key);
  });

  it('is not offered in a section that holds 20 items', async () => {
    course.sections[0]!.items = Array.from({ length: 20 }, (_, n) => ({
      id: `019a0000-0000-4000-8000-${String(n + 100).padStart(12, '0')}`,
      kind: 'text' as const,
      title: `Text ${n}`,
    }));
    open(COURSE);
    expect(await screen.findByText('A section can hold at most 20 items.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add text' })).toBeNull();
  });
});

describe('items in a section', () => {
  it('can be renamed, moved, and deleted by an editor', async () => {
    course.sections[0]!.items.push({
      id: '019a0000-0000-4000-8000-0000000000b9',
      kind: 'text',
      title: 'Second notes',
    });
    open(COURSE);
    fireEvent.click(await button('Rename Reading notes'));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Start here' } });
    fireEvent.click(await button('Save'));
    await screen.findByRole('link', { name: 'Start here' });
    const titles = () =>
      (lastBody('PUT') as { sections: { items: { title: string }[] }[] }).sections[0]!.items.map(
        (one) => one.title,
      );
    expect(titles()).toEqual(['Start here', 'Second notes']);
    // Items are sent by ID and title only.
    expect(
      Object.keys((lastBody('PUT') as { sections: { items: object[] }[] }).sections[0]!.items[0]!),
    ).toEqual(['id', 'title']);

    fireEvent.click(await button('Move down Start here'));
    await vi.waitFor(() => expect(titles()).toEqual(['Second notes', 'Start here']));

    await vi.waitFor(async () =>
      expect((await button('Delete Start here')).hasAttribute('disabled')).toBe(false),
    );
    fireEvent.click(await button('Delete Start here'));
    await vi.waitFor(() => expect(titles()).toEqual(['Second notes']));
    expect(confirm).toHaveBeenCalledWith('Delete this item? This cannot be undone.');
  });

  it('are not changed by a student', async () => {
    course.mayEdit = false;
    open(COURSE);
    await screen.findByRole('link', { name: 'Reading notes' });
    expect(screen.queryByRole('button', { name: /Rename Reading notes/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Delete Reading notes/ })).toBeNull();
  });
});

describe('a text with a table', () => {
  const warning =
    'This text has a table, which the editor cannot keep. If you save, the table is removed and its words stay. Edit anyway?';

  it('is edited only after a warning, and saving keeps its words', async () => {
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    expect(confirm).toHaveBeenCalledExactlyOnceWith(warning);
    const box = await editor();
    expect(within(box).getByText('In a cell')).toBeDefined();
    expect(box.querySelector('table')).toBeNull();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    const saved = JSON.stringify(lastBody('PUT').body);
    expect(saved).toContain('In a cell');
    expect(saved).not.toContain('table');
  });

  it('is left alone when the answer is no', async () => {
    vi.mocked(confirm).mockReturnValue(false);
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('cell', { name: 'In a cell' })).toBeDefined();
    expect(sent('PUT')).toHaveLength(0);
  });

  it('is the only kind that is warned about', async () => {
    stored.body = doc(paragraph(words('Plain')));
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    await editor();
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('between the stored text and the editor', () => {
  const item = (...content: object[]) => ({ type: 'listItem', content });
  const bullets = (...content: object[]) => ({ type: 'bulletList', content });
  const numbers = (...content: object[]) => ({ type: 'orderedList', content });
  const line = (text: string) => paragraph(words(text));
  const heading = (level: number) => ({
    type: 'heading',
    attrs: { level },
    content: [words(`Level ${level}`)],
  });
  const link = { type: 'link', attrs: { href: 'https://example.com/' } };

  it.each<[string, TextBody]>([
    ['nothing written', doc({ type: 'paragraph' })],
    ['paragraphs, with an empty line', doc(line('One'), { type: 'paragraph' }, line('Two'))],
    ['headings', doc(heading(2), heading(3), heading(4))],
    [
      'bold, italic, and links, alone and together',
      doc(
        paragraph(
          words('a', [{ type: 'bold' }]),
          words('b', [{ type: 'italic' }]),
          words('c', [link]),
          words('d', [link, { type: 'bold' }, { type: 'italic' }]),
        ),
      ),
    ],
    [
      'lists of both kinds',
      doc(bullets(item(line('a')), item(line('b'))), numbers(item(line('c')))),
    ],
    [
      'lists inside lists',
      doc(
        bullets(
          item(line('a'), numbers(item(line('b'), bullets(item(line('c')))))),
          item(line('d')),
        ),
      ),
    ],
    ['two paragraphs in one list item', doc(bullets(item(line('a'), line('b'))))],
    [
      'a new line inside a paragraph',
      doc(paragraph(words('a'), { type: 'hardBreak' }, words('b'))),
    ],
    ['a list followed by words', doc(numbers(item(line('a'))), line('b'))],
  ])('keeps %s', (_what, body) => {
    const back = fromEditorOps(toEditorOps(body));
    expect(back).toEqual(body);
    expect(textBodySchema.safeParse(back).success).toBe(true);
  });

  it('turns a table into its words, line by line', () => {
    const cell = (text: string) => ({ type: 'tableCell', content: [line(text)] });
    const body = doc({
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell('a'), cell('b')] },
        { type: 'tableRow', content: [cell('c')] },
      ],
    });
    expect(hasTable(body)).toBe(true);
    expect(fromEditorOps(toEditorOps(body))).toEqual(doc(line('a'), line('b'), line('c')));
    expect(hasTable(doc(line('a')))).toBe(false);
  });

  it('leaves out what a stored text may not hold', () => {
    const back = fromEditorOps([
      { insert: 'a\tb', attributes: { link: 'about:blank', color: 'red' } },
      { insert: { image: 'https://example.com/a.png' } },
      { insert: '\n', attributes: { header: 1 } },
      { insert: 'deep' },
      { insert: '\n', attributes: { list: 'unchecked', indent: 8 } },
    ]);
    expect(back).toEqual(
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [words('a b')] },
        bullets(item(line('deep'))),
      ),
    );
    expect(textBodySchema.safeParse(back).success).toBe(true);
  });

  it('stays within the allowed depth however far a list is nested', () => {
    const ops = Array.from({ length: 12 }, (_, indent) => [
      { insert: 'a' },
      { insert: '\n', attributes: { list: 'bullet', indent } },
    ]).flat();
    expect(textBodySchema.safeParse(fromEditorOps(ops)).success).toBe(true);
  });
});

describe('editing a text', () => {
  it('saves an unchanged text exactly as it was, through the editor', async () => {
    const item = (...content: object[]) => ({ type: 'listItem', content });
    stored.body = doc(
      { type: 'heading', attrs: { level: 3 }, content: [words('Topic')] },
      paragraph(words('a'), { type: 'hardBreak' }, words('b', [{ type: 'italic' }])),
      { type: 'paragraph' },
      {
        type: 'orderedList',
        content: [
          item(paragraph(words('one')), paragraph(words('more')), {
            type: 'bulletList',
            content: [item(paragraph(words('inner', [{ type: 'bold' }])))],
          }),
          item(paragraph(words('two'))),
        ],
      },
    );
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    await editor();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(lastBody('PUT').body).toEqual(stored.body);
  });

  it('changes the words and saves from the version that was read', async () => {
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    const box = await editor();
    expect(within(box).getByText('First topic')).toBeDefined();
    paste(box, '<p>Added words</p>', 'Added words');
    await within(box).findByText(/Added words/);
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    const put = sent('PUT')[0]!;
    expect(put.path).toBe(`${API}/texts/${ITEM}`);
    expect(put.key).toBeTruthy();
    expect(put.body).toMatchObject({ version: 3 });
    expect(JSON.stringify(put.body)).toContain('Added words');
    expect(Object.keys(put.body as object).sort()).toEqual(['body', 'version']);
    // Back to reading, showing the saved words.
    await vi.waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
  });

  it('keeps the writing when someone else saved first', async () => {
    textReply = (method) =>
      method === 'PUT'
        ? json({ error: { code: 'conflict', message: 'No.' }, correlationId: 'r' }, 409)
        : undefined;
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    const box = await editor();
    paste(box, '<p>My writing</p>', 'My writing');
    await within(box).findByText(/My writing/);
    fireEvent.click(await button('Save text'));
    expect(
      await screen.findByText(
        'Someone else changed this text. Your writing is still here: copy it before reloading.',
      ),
    ).toBeDefined();
    expect(within(await editor()).getByText(/My writing/)).toBeDefined();
  });

  it('says when it is too long', async () => {
    textReply = (method) =>
      method === 'PUT'
        ? json({ error: { code: 'payload_too_large', message: 'No.' }, correlationId: 'r' }, 413)
        : undefined;
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    await editor();
    fireEvent.click(await button('Save text'));
    expect(await screen.findByText('This text is too long.')).toBeDefined();
  });

  it('can be cancelled without saving', async () => {
    open(ITEM_PAGE);
    fireEvent.click(await button('Edit'));
    paste(await editor(), '<p>Dropped</p>', 'Dropped');
    fireEvent.click(await button('Cancel'));
    await vi.waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(sent('PUT')).toHaveLength(0);
    expect(screen.queryByText(/Dropped/)).toBeNull();
  });
});
