// Written texts: adding, reading, and editing them
// (specs/005-course-management/contracts/pages-and-text.md).
import type { Ability, Course, TextBody } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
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

  it('formats with the toolbar', async () => {
    open(COURSE);
    const section = within(await screen.findByRole('region', { name: 'Weeks 1 and 2' }));
    fireEvent.click(section.getByRole('button', { name: 'Add text' }));
    const box = await editor();
    fireEvent.click(await button('Heading'));
    await vi.waitFor(() => expect(box.querySelector('h2')).not.toBeNull());
    fireEvent.click(await button('Heading'));
    fireEvent.click(await button('Bulleted list'));
    await vi.waitFor(() => expect(box.querySelector('ul li')).not.toBeNull());
    fireEvent.click(await button('Bulleted list'));
    fireEvent.click(await button('Numbered list'));
    await vi.waitFor(() => expect(box.querySelector('ol li')).not.toBeNull());
    fireEvent.click(await button('Numbered list'));

    fireEvent.click(await button('Table'));
    await vi.waitFor(() => expect(box.querySelector('table')).not.toBeNull());
    const rows = () => box.querySelectorAll('tr').length;
    const columns = () => box.querySelectorAll('tr:first-child > *').length;
    const [before, wide] = [rows(), columns()];
    fireEvent.click(await button('Add row'));
    await vi.waitFor(() => expect(rows()).toBe(before + 1));
    fireEvent.click(await button('Add column'));
    await vi.waitFor(() => expect(columns()).toBe(wide + 1));
    fireEvent.click(await button('Delete table'));
    await vi.waitFor(() => expect(box.querySelector('table')).toBeNull());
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
    // sizes a table.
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

describe('editing a text', () => {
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
