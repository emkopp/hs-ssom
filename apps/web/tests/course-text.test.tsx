// Written texts: adding, reading, and editing them
// (docs/specs/005-course-management/contracts/pages-and-text.md, and for the editor
// docs/specs/010-teach-and-weeks/contracts/pages.md). They are read in Courses and written in Teach.
import { textBodySchema, type Ability, type Course, type TextBody } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import Quill from 'quill/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { fromEditorOps, toEditorOps } from '../src/features/teach/text.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const ITEM = '019a0000-0000-4000-8000-0000000000b1';
const COURSE = `/courses/${CLASS}/${YEAR}`;
const ITEM_PAGE = `${COURSE}/items/${ITEM}`;
const TEACH = `/teach/${CLASS}/${YEAR}/weeks/${SECTION}`;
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
/** Links to the pictures of the text, as the service gives them. */
let pictures: Record<string, string>;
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
  await import('../src/features/teach/text-editor.tsx');
}, 30_000);

beforeEach(() => {
  abilities = ['notes.own', 'courses.view', 'courses.teach'];
  course = {
    className: '2026-27',
    yearName: 'First year',
    mayEdit: true,
    version: 4,
    thisWeek: SECTION,
    syllabusOpen: false,
    sections: [
      {
        id: SECTION,
        title: 'Weeks 1 and 2',
        topic: '',
        date: null,
        open: true,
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
  pictures = {};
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
        return json({ ...stored, mayEdit: course.mayEdit, pictures });
      }
      if (url.pathname.includes('/sections/')) {
        const early = textReply?.(method);
        if (early) return early;
        const { version, body } = stored;
        return json({
          section: course.sections[0],
          texts: { [ITEM]: { version, body } },
          pictures,
        });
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
    expect(screen.getByText('Listed').closest('li')).not.toBeNull();
    expect(screen.getByRole('cell', { name: 'In a cell' })).toBeDefined();
    // A wide table scrolls by itself, so the keyboard must be able to go there.
    expect(screen.getByRole('group', { name: 'Table' }).tabIndex).toBe(0);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows underline, highlight, centered lines, boxes, and dividing lines', async () => {
    const box = (kind: string) => ({
      type: 'box',
      attrs: { kind },
      content: [paragraph(words(`In ${kind}`))],
    });
    stored.body = doc(
      paragraph(words('under', [{ type: 'underline' }]), words('lit', [{ type: 'highlight' }])),
      { ...paragraph(words('Middle')), attrs: { align: 'center' } },
      { type: 'rule' },
      box('quote'),
      box('scripture'),
      box('key'),
      box('todo'),
    );
    open(ITEM_PAGE);
    expect((await screen.findByText('under')).tagName).toBe('U');
    expect(screen.getByText('lit').tagName).toBe('MARK');
    expect(screen.getByText('Middle').className).toBe('centered');
    expect(screen.getByRole('separator')).toBeDefined();
    expect(screen.getByText('In quote').closest('blockquote')?.textContent).toBe('In quote');
    const shown = (kind: string) => screen.getByText(`In ${kind}`).parentElement?.textContent;
    expect(shown('scripture')).toBe('ScriptureIn scripture');
    expect(shown('key')).toBe('Key pointIn key');
    expect(shown('todo')).toBe('To doIn todo');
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

  it('is shown in full in its week, with nothing to change, also to a teacher', async () => {
    open(COURSE);
    const text = within(await screen.findByRole('region', { name: 'Reading notes' }));
    expect(text.getByText('strong').tagName).toBe('STRONG');
    expect(screen.queryByRole('button', { name: /Edit|Add|Rename|Delete/ })).toBeNull();
  });
});

describe('writing a text', () => {
  it('adds one to a week, made safe on the way in', async () => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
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
    for (const gone of ['image', 'script', 'javascript', 'color', 'style', 'alert', '"class"']) {
      expect(saved).not.toContain(gone);
    }
    expect(saved).toContain('"bold"');
    expect(saved).toContain('"underline"');
    expect(saved).toContain('https://example.com/ok');
    expect(saved).toContain('Hello ');
    // Shown again from the course afterwards.
    expect(await screen.findByRole('heading', { name: 'Reading notes' })).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('has one toolbar with these controls, by name', async () => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
    await editor();
    const toolbar = screen.getByRole('toolbar', { name: 'Formatting' });
    const controls = [...toolbar.querySelectorAll<HTMLElement>('button, select')];
    expect(controls.map((one) => one.getAttribute('aria-label'))).toEqual([
      'Undo',
      'Redo',
      'Text style',
      'Bold',
      'Italic',
      'Underline',
      'Highlight',
      'Bulleted list',
      'Numbered list',
      'Move out',
      'Move in',
      'Align left',
      'Center',
      'Quote',
      'Add a box',
      'Dividing line',
      'Link',
      'Picture',
      'Table',
      'YouTube video',
      'Clear formatting',
    ]);
    // One stop for the Tab key, whichever control was used last.
    const stops = () => controls.filter((one) => one.tabIndex === 0).map((one) => one.title);
    expect(stops()).toEqual(['Undo']);
    act(() => controls[0]!.focus());
    fireEvent.keyDown(controls[0]!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(controls.at(-1));
    expect(stops()).toEqual(['Clear formatting']);
    // Only what can be on says whether it is.
    expect(controls[0]!.hasAttribute('aria-pressed')).toBe(false);
    expect((await button('Bold')).getAttribute('aria-pressed')).toBe('false');
  });

  it.each([
    ['Bulleted list', 'li[data-list="bullet"]'],
    ['Numbered list', 'li[data-list="ordered"]'],
    ['Center', '.ql-align-center'],
    ['Quote', '.ql-box-quote'],
  ])('turns a line into "%s", and back', async (name, selector) => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
    const box = await editor();
    fireEvent.click(await button(name));
    await vi.waitFor(() => expect(box.querySelector(selector)).not.toBeNull());
    expect((await button(name)).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(await button(name));
    await vi.waitFor(() => expect(box.querySelector(selector)).toBeNull());
  });

  it.each([
    ['Text style', '3', 'h3'],
    ['Add a box', 'key', '.ql-box-key'],
  ])('turns a line into a choice of "%s", and back', async (name, value, selector) => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
    const box = await editor();
    const choice = screen.getByRole('combobox', { name }) as HTMLSelectElement;
    fireEvent.change(choice, { target: { value } });
    await vi.waitFor(() => expect(box.querySelector(selector)).not.toBeNull());
    expect(choice.value).toBe(value);
    fireEvent.change(choice, { target: { value: '' } });
    await vi.waitFor(() => expect(box.querySelector(selector)).toBeNull());
  });

  it.each([
    ['Bold', 'bold'],
    ['Italic', 'italic'],
    ['Underline', 'underline'],
    ['Highlight', 'highlight'],
  ])('writes in %s', async (name, mark) => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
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
    open(TEACH);
    fireEvent.click(await button('Add text'));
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
    open(TEACH);
    fireEvent.click(await button('Add text'));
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

  it('makes a pasted table one that can be filled in', async () => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
    const box = await editor();
    paste(
      box,
      '<table><tr><th colspan="2">Both</th></tr><tr><td>one</td><td><p>two</p><p>three</p></td></tr></table>',
    );
    const cell = (name: string) => within(box).getByRole('textbox', { name });
    await within(box).findByRole('textbox', { name: 'Row 1, column 1' });
    expect(cell('Row 1, column 1')).toHaveProperty('value', 'Both');
    expect(cell('Row 1, column 2')).toHaveProperty('value', '');
    expect(cell('Row 2, column 2')).toHaveProperty('value', 'two\nthree');
  });

  it('keeps the words of a pasted table that is too large, as lines', async () => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
    const box = await editor();
    const row = Array.from({ length: 9 }, (_, n) => `<td>c${n}</td>`).join('');
    paste(box, `<table><tr>${row}</tr></table>`);
    await vi.waitFor(() => expect(box.textContent).toContain('c8'));
    expect(box.textContent).toContain('c0');
    expect(box.querySelector('table')).toBeNull();
  });

  it('refuses a link address that is not a web or mail address', async () => {
    open(TEACH);
    fireEvent.click(await button('Add text'));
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
    open(TEACH);
    fireEvent.click(await button('Add text'));
    const box = await editor();
    paste(box, '<p style="color:red">x</p><table><tr><td style="width:9px">y</td></tr></table>');
    expect(await screen.findByDisplayValue('y')).toBeDefined();
    expect(document.querySelectorAll('style')).toHaveLength(styles);
    expect(written).toEqual([]);
    vi.restoreAllMocks();
  });

  it('does not send it again when the first try is repeated', async () => {
    textReply = (method) =>
      method === 'POST'
        ? json({ error: { code: 'internal_error', message: 'No.' }, correlationId: 'r' }, 500)
        : undefined;
    open(TEACH);
    fireEvent.click(await button('Add text'));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Week one' } });
    paste(await editor(), '<p>words</p>', 'words');
    await screen.findByText('words');
    fireEvent.click(await button('Save text'));
    expect(await screen.findByText(/The change was not saved\. Try again\./)).toBeDefined();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('POST')).toHaveLength(2));
    expect(sent('POST')[1]!.key).toBe(sent('POST')[0]!.key);
  });

  it('is not offered in a week that holds 20 items', async () => {
    course.sections[0]!.items = Array.from({ length: 20 }, (_, n) => ({
      id: `019a0000-0000-4000-8000-${String(n + 100).padStart(12, '0')}`,
      kind: 'text' as const,
      title: `Text ${n}`,
    }));
    open(TEACH);
    expect(await screen.findByText('A week can hold at most 20 items.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add text' })).toBeNull();
  });
});

describe('items in a week', () => {
  it('can be renamed, moved, and deleted by an editor', async () => {
    course.sections[0]!.items.push({
      id: '019a0000-0000-4000-8000-0000000000b9',
      kind: 'text',
      title: 'Second notes',
    });
    open(TEACH);
    fireEvent.click(await button('Rename Reading notes'));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Start here' } });
    fireEvent.click(await button('Save'));
    await screen.findByRole('heading', { name: 'Start here' });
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

    // The button that was used keeps the keyboard, though the item is now last.
    const down = await button('Move down Start here');
    await vi.waitFor(() => expect(down.getAttribute('aria-disabled')).toBe('true'));
    fireEvent.click(down);
    fireEvent.click(await button('Delete Start here'));
    await vi.waitFor(() => expect(titles()).toEqual(['Second notes']));
    expect(confirm).toHaveBeenCalledWith('Delete this item? This cannot be undone.');
  });

  it('are not changed by someone who looks on', async () => {
    course.mayEdit = false;
    open(TEACH);
    await screen.findByRole('heading', { name: 'Reading notes' });
    expect(screen.queryByRole('button', { name: /Rename Reading notes/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Delete Reading notes/ })).toBeNull();
  });
});

describe('a text with a table', () => {
  it('is edited without a warning, and saved exactly as it was', async () => {
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    expect(await screen.findByDisplayValue('In a cell')).toBeDefined();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(lastBody('PUT').body).toEqual(stored.body);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('saves what is typed in a cell that is still in use', async () => {
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    const cell = await screen.findByDisplayValue('In a cell');
    cell.focus();
    fireEvent.input(cell, { target: { value: 'Changed\nhere' } });
    expect(document.activeElement).toBe(cell);
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    const saved = JSON.stringify(lastBody('PUT').body);
    expect(saved).toContain('"Changed"},{"type":"hardBreak"},{"type":"text","text":"here"');
    expect(saved).not.toContain('In a cell');
  });

  it('is kept, or deleted, but not edited when a grid cannot hold it', async () => {
    const joined = {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', attrs: { colspan: 2 }, content: [paragraph(words('Joined'))] },
          ],
        },
      ],
    };
    stored.body = doc(joined, paragraph(words('After')));
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    const box = await editor();
    expect(
      screen.getByText('This table can be kept or deleted, but not edited here.'),
    ).toBeDefined();
    expect(await within(box).findByRole('cell', { name: 'Joined' })).toHaveProperty('colSpan', 2);
    expect(within(box).queryByRole('textbox')).toBeNull();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(lastBody('PUT').body).toEqual(stored.body);

    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    fireEvent.click(await button('Delete table'));
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(2));
    expect(JSON.stringify(lastBody('PUT').body)).not.toContain('table');
  });
});

describe('pictures and videos', () => {
  const idOf = (n: number) => `019a0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const picture = (n: number, alt = `Picture ${n}`) => ({
    type: 'picture',
    attrs: { id: idOf(n), alt, width: 1600, height: 800 },
  });
  const video = {
    type: 'video',
    attrs: { id: 'dQw4w9WgXcQ', title: 'How to listen', start: 65 },
  };
  const linkTo = (n: number) => `https://files.example/${n}`;
  const refusal = (code: string, status: number) => {
    textReply = (method) =>
      method === 'PUT'
        ? json({ error: { code, message: 'No.' }, correlationId: 'r' }, status)
        : undefined;
  };
  const GONE =
    'A picture you added is no longer available. Delete it, add it again, and save. Your writing is still here.';

  it('shows a picture with its description, from the link that came with the text', async () => {
    stored.body = doc(picture(1), picture(2, ''), picture(3));
    pictures = { [idOf(1)]: linkTo(1), [idOf(2)]: linkTo(2), [idOf(3)]: 'http://files.example/3' };
    open(ITEM_PAGE);
    const shown = await screen.findByRole('img', { name: 'Picture 1' });
    expect(shown.getAttribute('src')).toBe(linkTo(1));
    expect([shown.getAttribute('width'), shown.getAttribute('height')]).toEqual(['1600', '800']);
    // Decoration is not read aloud.
    expect(document.querySelector(`img[src="${linkTo(2)}"]`)?.getAttribute('alt')).toBe('');
    // Any other address than storage's is not asked.
    expect(screen.getByAltText('Picture 3').hasAttribute('src')).toBe(false);
  });

  it('asks for a new link once when one has run out', async () => {
    stored.body = doc(picture(1));
    pictures = { [idOf(1)]: linkTo(1) };
    open(ITEM_PAGE);
    const asked = () => sent('GET').filter((one) => one.path.includes('/texts/')).length;
    const shown = await screen.findByAltText('Picture 1');
    const before = asked();
    pictures = { [idOf(1)]: linkTo(2) };
    fireEvent.error(shown);
    await vi.waitFor(() => expect(shown.getAttribute('src')).toBe(linkTo(2)));
    fireEvent.error(shown);
    await act(async () => Promise.resolve());
    expect(asked()).toBe(before + 1);
  });

  it('shows a video as a button, and the player only after it is pressed', async () => {
    stored.body = doc(video);
    open(ITEM_PAGE);
    const play = await button('Play video: How to listen. Playing connects you to YouTube.');
    expect(document.querySelector('iframe')).toBeNull();
    expect(document.body.innerHTML).not.toContain('youtube-nocookie');
    const link = screen.getByRole('link', { name: 'Watch on YouTube' });
    expect(link.getAttribute('href')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=65s');
    fireEvent.click(play);
    const player = screen.getByTitle<HTMLIFrameElement>('How to listen');
    expect(player.src).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
    expect(player.getAttribute('referrerpolicy')).toBe('strict-origin');
    expect(document.activeElement).toBe(player);
  });

  it('are edited and saved exactly as they were', async () => {
    stored.body = doc(
      picture(1),
      paragraph(words('Between')),
      video,
      picture(2, ''),
      paragraph(words('After')),
    );
    pictures = { [idOf(1)]: linkTo(1), [idOf(2)]: linkTo(2) };
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    const box = await editor();
    expect((await within(box).findByAltText('Picture 1')).getAttribute('src')).toBe(linkTo(1));
    expect(within(box).getByRole('button', { name: /^Play video: How to listen/ })).toBeDefined();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(lastBody('PUT').body).toEqual(stored.body);
  });

  it('stop at 10 pictures in a text', async () => {
    const ten = Array.from({ length: 10 }, (_, n) => picture(n + 1));
    stored.body = doc(...ten, paragraph(words('After')));
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    fireEvent.click(await button('Picture'));
    expect(await screen.findByText('A text can hold at most 10 pictures.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add picture' })).toBeNull();

    const body = fromEditorOps([
      ...[...ten, picture(11), picture(1)].map(({ attrs }) => ({ insert: { picture: attrs } })),
      { insert: 'After\n' },
    ]);
    expect(body).toEqual(stored.body);
  });

  it('cannot be anything else than a right picture or video', () => {
    const { attrs } = picture(1);
    const back = fromEditorOps([
      { insert: { picture: { ...attrs, id: '../../secret' } } },
      { insert: { picture: { ...attrs, src: 'https://example.com/a.png' } } },
      { insert: { video: { ...video.attrs, id: '"><script>' } } },
      { insert: 'Left\n' },
    ]);
    expect(back).toEqual(doc(paragraph(words('Left'))));
  });

  it.each([
    ['picture_missing', 400],
    ['not_accepted', 400],
  ])('keep the writing when the service no longer has one (%s)', async (code, status) => {
    stored.body = doc(picture(1), paragraph(words('My writing')));
    refusal(code, status);
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    fireEvent.click(await button('Save text'));
    expect(await screen.findByText(GONE)).toBeDefined();
    expect(within(await editor()).getByText('My writing')).toBeDefined();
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
  const centered = { attrs: { align: 'center' } };
  const inBox = (kind: string, ...content: object[]) => ({ type: 'box', attrs: { kind }, content });
  const rule = { type: 'rule' };
  const cell = (...content: object[]) => ({ type: 'tableCell', content });
  const top = (text: string) => ({ type: 'tableHeader', content: [line(text)] });
  const row = (...content: object[]) => ({ type: 'tableRow', content });
  const table = (...content: object[]) => ({ type: 'table', content });
  const small = table(row(top('a'), top('b')), row(cell(line('c')), cell({ type: 'paragraph' })));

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
    [
      'underline and highlight',
      doc(
        paragraph(
          words('a', [{ type: 'underline' }]),
          words('b', [{ type: 'bold' }, { type: 'highlight' }]),
        ),
      ),
    ],
    [
      'centered lines',
      doc(
        { ...line('a'), ...centered },
        { ...heading(3), attrs: { level: 3, align: 'center' } },
        { type: 'paragraph', ...centered },
      ),
    ],
    [
      'boxes, also next to each other',
      doc(
        inBox('quote', line('a')),
        inBox(
          'scripture',
          heading(3),
          line('b'),
          bullets(item(line('c'), numbers(item(line('d'))))),
        ),
        inBox('key', line('e')),
        line('f'),
        inBox('todo', numbers(item(line('g')))),
      ),
    ],
    ['dividing lines, at the ends and together', doc(rule, line('a'), rule, rule, line('b'), rule)],
    [
      'an empty line beside a dividing line',
      doc(line('a'), { type: 'paragraph' }, rule, line('b')),
    ],
    ['only a dividing line', doc(rule)],
    ['tables, alone and together', doc(small, small)],
    [
      'a table between a list and a box',
      doc(bullets(item(line('a'))), small, inBox('key', line('b'))),
    ],
    ['a table with no headings', doc(table(row(cell(line('a')))))],
    [
      'new lines in a cell',
      doc(table(row(cell(paragraph(words('a'), { type: 'hardBreak' }, words('b')))))),
    ],
    ['a table with a joined cell', doc(table(row({ ...cell(line('a')), attrs: { colspan: 2 } })))],
    ['a table with bold words', doc(table(row(cell(paragraph(words('a', [{ type: 'bold' }]))))))],
    ['a table with a list', doc(table(row(cell(bullets(item(line('a')))))))],
    ['a table with headings at its side', doc(table(row(top('a'), cell(line('b')))))],
    [
      'a table with a short row',
      doc(table(row(cell(line('a')), cell(line('b'))), row(cell(line('c'))))),
    ],
  ])('keeps %s', (_what, body) => {
    const back = fromEditorOps(toEditorOps(body));
    expect(back).toEqual(body);
    expect(textBodySchema.safeParse(back).success).toBe(true);
  });

  it('leaves out what a stored text may not hold', () => {
    const back = fromEditorOps([
      { insert: 'a\tb', attributes: { link: 'about:blank', color: 'red' } },
      { insert: { image: 'https://example.com/a.png' } },
      { insert: '\n', attributes: { header: 1, align: 'right', box: 'loud' } },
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
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    fireEvent.click(await button('Save text'));
    await vi.waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(lastBody('PUT').body).toEqual(stored.body);
  });

  it('changes the words and saves from the version that was read', async () => {
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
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
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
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
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    fireEvent.click(await button('Save text'));
    expect(await screen.findByText('This text is too long.')).toBeDefined();
  });

  it('can be cancelled without saving', async () => {
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    paste(await editor(), '<p>Dropped</p>', 'Dropped');
    fireEvent.click(await button('Cancel'));
    await vi.waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(sent('PUT')).toHaveLength(0);
    expect(screen.queryByText(/Dropped/)).toBeNull();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks before leaving writing that is not saved', async () => {
    const leave = async () =>
      fireEvent.click((await screen.findAllByRole('link', { name: 'Teach' }))[0]!);
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    paste(await editor(), '<p>Kept</p>', 'Kept');
    await screen.findByText(/Kept/);
    vi.mocked(confirm).mockReturnValue(false);
    await leave();
    await vi.waitFor(() =>
      expect(confirm).toHaveBeenCalledExactlyOnceWith(
        'You have writing that is not saved. Leave without saving?',
      ),
    );
    expect(screen.getByText(/Kept/)).toBeDefined();

    vi.mocked(confirm).mockReturnValue(true);
    await leave();
    await vi.waitFor(() => expect(screen.queryByText(/Kept/)).toBeNull());
  });

  it('asks nothing when nothing was changed', async () => {
    open(TEACH);
    fireEvent.click(await button('Edit Reading notes'));
    await editor();
    fireEvent.click((await screen.findAllByRole('link', { name: 'Teach' }))[0]!);
    await vi.waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    expect(confirm).not.toHaveBeenCalled();
  });
});
