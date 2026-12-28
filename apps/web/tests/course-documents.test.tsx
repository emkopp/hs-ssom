// Documents: adding, reading a PDF in the page, and downloading
// (docs/specs/005-course-management/contracts/pages-and-text.md).
import { FILE_MAX_BYTES, type Ability, type Course } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { downloads } from '../src/features/courses/downloads.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

// The page that draws the PDF is checked on its own (pdf-viewer.test.tsx).
vi.mock('../src/features/courses/pdf-viewer.tsx', () => ({
  default: ({ url, onFailure }: { url: string; onFailure(): void }) => (
    <div data-testid="pdf" data-url={url}>
      <button type="button" onClick={onFailure}>
        break the viewer
      </button>
    </div>
  ),
}));

const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const PDF_ITEM = '019a0000-0000-4000-8000-0000000000b3';
const WORD_ITEM = '019a0000-0000-4000-8000-0000000000b4';
const UPLOAD = '019a0000-0000-4000-8000-0000000000c1';
const COURSE = `/courses/${CLASS}/${YEAR}`;
const TEACH = `/teach/${CLASS}/${YEAR}`;
const WEEK = `${TEACH}/weeks/${SECTION}`;
const API = `/api/courses/${CLASS}/${YEAR}`;
const STORAGE = 'https://files.example/';

let abilities: Ability[];
let course: Course;
let requests: { method: string; url: string; key: string | null; auth: string | null }[];
let storage: { fields: [string, string][]; file: FormDataEntryValue | null }[];
let reply: (url: URL, method: string) => Response | undefined;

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
        items: [
          { id: PDF_ITEM, kind: 'document', title: 'Lesson plan', fileType: 'pdf', size: 900 },
          { id: WORD_ITEM, kind: 'document', title: 'Reading', fileType: 'docx', size: 700 },
        ],
      },
    ],
  };
  requests = [];
  storage = [];
  reply = () => undefined;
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
      const headers = new Headers(init?.headers);
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      requests.push({
        method,
        url: url.origin === 'https://site.example' ? `${url.pathname}${url.search}` : url.href,
        key: headers.get('idempotency-key'),
        auth: headers.get('authorization'),
      });
      const early = reply(url, method);
      if (early) return early;
      if (url.origin === 'https://files.example') {
        const form = init?.body as FormData;
        storage.push({
          fields: [...form.entries()].filter(([, v]) => typeof v === 'string') as [
            string,
            string,
          ][],
          file: form.get('file'),
        });
        return new Response(null, { status: 204 });
      }
      if (url.pathname.endsWith('/uploads')) {
        return json(
          { uploadId: UPLOAD, url: STORAGE, fields: { key: `pending/${UPLOAD}`, policy: 'p' } },
          201,
        );
      }
      if (url.pathname.endsWith('/documents')) return json({ id: PDF_ITEM, version: 5 }, 201);
      if (url.pathname.endsWith('/link')) {
        return json({ url: `https://files.example/get?as=${url.searchParams.get('as')}` });
      }
      if (url.pathname.includes('/sections/')) {
        return json({ section: course.sections[0], texts: {}, pictures: {} });
      }
      return json(course);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

/** Waits for the page of the week. */
const section = async () => {
  await screen.findByRole('heading', { name: 'Weeks 1 and 2', level: 1 });
  return within(document.body);
};
const chooser = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;
const choose = (file: File) => fireEvent.change(chooser(), { target: { files: [file] } });
const pdf = (name = 'Lesson 1.pdf', content = '%PDF-1.7 pages') =>
  new File([content], name, { type: 'application/pdf' });
const after = (method: string, ending: string) =>
  requests.filter((one) => one.method === method && one.url.split('?')[0]?.endsWith(ending));
const links = (use: string) => after('GET', '/link').filter((one) => one.url.endsWith(`as=${use}`));
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'No.' }, correlationId: 'r1' }, status);

describe('adding a document', () => {
  it('sends the file straight to storage, then adds it, and shows the week again', async () => {
    open(WEEK);
    const where = await section();
    expect(where.getByText('PDF or Word (.docx), up to 10 MB.')).toBeDefined();
    const file = pdf();
    choose(file);

    await waitFor(() => expect(after('POST', '/documents')).toHaveLength(1));
    const [upload] = after('POST', '/uploads');
    expect(upload?.url).toBe(`${API}/sections/${SECTION}/uploads`);
    expect(upload?.auth).toBe('Bearer example-access');

    // Storage gets the form's own fields, then the file last, and never the sign-in token.
    const [toStorage] = requests.filter((one) => one.url.startsWith(STORAGE));
    expect(toStorage?.auth).toBeNull();
    expect(storage).toHaveLength(1);
    expect(storage[0]?.fields).toEqual([
      ['key', `pending/${UPLOAD}`],
      ['policy', 'p'],
    ]);
    expect((storage[0]?.file as File).name).toBe('Lesson 1.pdf');

    // The title starts as the file name, without its ending.
    const added = after('POST', '/documents')[0];
    expect(added?.url).toBe(`${API}/sections/${SECTION}/documents`);
    expect(added?.key).toBeTruthy();
    expect(added?.key).not.toBe(upload?.key);
    // The course is read again to show it.
    await waitFor(() =>
      expect(requests.filter((one) => one.url === `${API}?teaching=true`).length).toBeGreaterThan(
        1,
      ),
    );
  });

  it('starts the title from the file name', async () => {
    const bodies: unknown[] = [];
    const real = fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input, init) => {
        if (String(input).endsWith('/documents')) bodies.push(JSON.parse(String(init?.body)));
        return real(input, init);
      }),
    );
    open(WEEK);
    await section();
    choose(pdf(`${'é'.repeat(150)}.PDF`));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ uploadId: UPLOAD, title: 'é'.repeat(100) });
    choose(pdf('.pdf'));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toEqual({ uploadId: UPLOAD, title: 'Document' });
  });

  it('accepts a Word file', async () => {
    open(WEEK);
    await section();
    choose(new File(['PK'], 'Notes.docx'));
    await waitFor(() => expect(after('POST', '/documents')).toHaveLength(1));
  });

  it('shows that it is uploading', async () => {
    let release!: (response: Response) => void;
    const real = fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input, init) =>
        String(input).startsWith(STORAGE)
          ? new Promise<Response>((resolve) => (release = resolve))
          : real(input, init),
      ),
    );
    open(WEEK);
    const where = await section();
    choose(pdf());
    expect(await where.findByText('Uploading…')).toBeDefined();
    expect(
      (where.getByRole('button', { name: 'Add a document' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    release(new Response(null, { status: 204 }));
    await waitFor(() => expect(where.queryByText('Uploading…')).toBeNull());
  });

  it.each([
    [
      'a text file',
      new File(['hello'], 'notes.txt'),
      'Only PDF and Word (.docx) files can be added.',
    ],
    [
      'an old Word file',
      new File(['x'], 'notes.doc'),
      'Only PDF and Word (.docx) files can be added.',
    ],
    ['an empty file', new File([], 'empty.pdf'), 'The file was not added. Try again.'],
  ])('refuses %s without sending anything', async (_what, file, message) => {
    open(WEEK);
    await section();
    choose(file);
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(after('POST', '/uploads')).toHaveLength(0);
  });

  it('refuses a file over 10 MB without sending anything', async () => {
    open(WEEK);
    await section();
    const big = pdf('big.pdf');
    Object.defineProperty(big, 'size', { value: FILE_MAX_BYTES + 1 });
    choose(big);
    expect((await screen.findByRole('alert')).textContent).toBe('This file is larger than 10 MB.');
    expect(after('POST', '/uploads')).toHaveLength(0);
  });

  it('says when the service does not accept the file, and adds nothing', async () => {
    reply = (url) =>
      url.pathname.endsWith('/documents') ? refusal(400, 'not_accepted') : undefined;
    open(WEEK);
    await section();
    choose(pdf());
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Only PDF and Word (.docx) files can be added.',
    );
  });

  it('says when storage fails, and a second try uses the same keys', async () => {
    let failing = true;
    reply = (url) =>
      url.origin === 'https://files.example' && failing
        ? new Response('<Error/>', { status: 403 })
        : undefined;
    open(WEEK);
    await section();
    const file = pdf();
    choose(file);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'The file was not added. Try again.',
    );
    expect(after('POST', '/documents')).toHaveLength(0);

    failing = false;
    choose(file);
    await waitFor(() => expect(after('POST', '/documents')).toHaveLength(1));
    const [first, second] = after('POST', '/uploads');
    expect(second?.key).toBe(first?.key);
  });

  it('says when it is offline', async () => {
    reply = (url) => {
      if (url.origin === 'https://files.example') throw new TypeError('Failed to fetch');
      return undefined;
    };
    open(WEEK);
    await section();
    choose(pdf());
    expect((await screen.findByRole('alert')).textContent).toContain('The file was not added.');
  });

  it('refuses a storage address that is not https', async () => {
    reply = (url) =>
      url.pathname.endsWith('/uploads')
        ? json({ uploadId: UPLOAD, url: 'http://files.example/', fields: {} }, 201)
        : undefined;
    open(WEEK);
    await section();
    choose(pdf());
    expect((await screen.findByRole('alert')).textContent).toContain('The file was not added.');
    expect(requests.some((one) => one.url.startsWith('http://'))).toBe(false);
  });

  it('refreshes the course when someone else changed it first', async () => {
    reply = (url) => (url.pathname.endsWith('/documents') ? refusal(409, 'conflict') : undefined);
    open(WEEK);
    await section();
    choose(pdf());
    expect(
      await screen.findByText('Someone else changed this course. It has been refreshed.'),
    ).toBeDefined();
  });

  it('is not offered to someone who looks on, and a full week says so', async () => {
    course.mayEdit = false;
    open(WEEK);
    const where = await section();
    expect(where.queryByRole('button', { name: 'Add a document' })).toBeNull();
    expect(chooser()).toBeNull();
    cleanup();

    course.mayEdit = true;
    course.sections[0]!.items = Array.from({ length: 20 }, (_, one) => ({
      id: `019a0000-0000-4000-8000-0000000001${String(one).padStart(2, '0')}`,
      kind: 'document' as const,
      title: `Document ${one}`,
      fileType: 'pdf' as const,
      size: 5,
    }));
    open(WEEK);
    const full = await section();
    expect(full.getByText('A week can hold at most 20 items.')).toBeDefined();
    expect(full.queryByRole('button', { name: 'Add a document' })).toBeNull();
  });

  it('lists documents with their kind and a link to each', async () => {
    for (const [page, items] of [
      [WEEK, TEACH],
      [COURSE, COURSE],
    ] as const) {
      open(page);
      const where = await section();
      const link = await where.findByRole('link', { name: 'Lesson plan' });
      expect(link.getAttribute('href')).toBe(`${items}/items/${PDF_ITEM}`);
      expect(where.getByText('PDF · 1 KB')).toBeDefined();
      expect(where.getByText('Word document · 1 KB')).toBeDefined();
      cleanup();
    }
  });
});

describe('reading a PDF', () => {
  it('shows it in the page from a link made when it was opened, and offers a download', async () => {
    course.mayEdit = false;
    open(`${COURSE}/items/${PDF_ITEM}`);
    expect(await screen.findByRole('heading', { name: 'Lesson plan', level: 1 })).toBeDefined();
    expect(screen.getByText('PDF')).toBeDefined();
    const viewer = await screen.findByTestId('pdf');
    expect(viewer.dataset.url).toBe('https://files.example/get?as=view');
    expect(links('view')).toHaveLength(1);
    expect(screen.getByRole('link', { name: '← Weeks 1 and 2' }).getAttribute('href')).toBe(
      `${COURSE}/weeks/${SECTION}`,
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows a teacher one in a week that is not open', async () => {
    course.thisWeek = null;
    course.sections[0]!.open = false;
    open(`${TEACH}/items/${PDF_ITEM}`);
    expect(await screen.findByTestId('pdf')).toBeDefined();
    expect(links('view')).toHaveLength(0);
    expect(after('GET', '/link')[0]?.url).toContain('as=view&teaching=true');
    expect(screen.getByRole('link', { name: '← Weeks 1 and 2' }).getAttribute('href')).toBe(WEEK);
  });

  it('downloads it with a link made when asked', async () => {
    const start = vi.spyOn(downloads, 'start').mockImplementation(() => undefined);
    open(`${COURSE}/items/${PDF_ITEM}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    await waitFor(() =>
      expect(start).toHaveBeenCalledExactlyOnceWith('https://files.example/get?as=download'),
    );
    expect(links('download')).toHaveLength(1);
  });

  it('says when it cannot be opened', async () => {
    reply = (url) => (url.pathname.endsWith('/link') ? refusal(404, 'not_found') : undefined);
    open(`${COURSE}/items/${PDF_ITEM}`);
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^The document could not be opened\./,
    );
    expect(screen.queryByTestId('pdf')).toBeNull();
  });

  it('says when the viewer cannot read the file', async () => {
    open(`${COURSE}/items/${PDF_ITEM}`);
    fireEvent.click(await screen.findByRole('button', { name: 'break the viewer' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The document could not be opened.',
    );
    expect(screen.queryByTestId('pdf')).toBeNull();
    // It can still be downloaded.
    expect(screen.getByRole('button', { name: 'Download' })).toBeDefined();
  });

  it('refuses a link that is not to storage over https', async () => {
    const start = vi.spyOn(downloads, 'start').mockImplementation(() => undefined);
    reply = (url) =>
      url.pathname.endsWith('/link') ? json({ url: 'javascript:alert(1)' }) : undefined;
    open(`${COURSE}/items/${PDF_ITEM}`);
    expect((await screen.findByRole('alert')).textContent).toContain('could not be opened');
    expect(screen.queryByTestId('pdf')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    await screen.findAllByRole('alert');
    expect(start).not.toHaveBeenCalled();
  });

  it('says so when access is refused', async () => {
    reply = (url) => (url.pathname.startsWith(API) ? refusal(403, 'forbidden') : undefined);
    open(`${COURSE}/items/${PDF_ITEM}`);
    expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
    expect(screen.queryByTestId('pdf')).toBeNull();
  });
});

describe('a Word document', () => {
  it('is only offered for download', async () => {
    const start = vi.spyOn(downloads, 'start').mockImplementation(() => undefined);
    open(`${COURSE}/items/${WORD_ITEM}`);
    expect(await screen.findByRole('heading', { name: 'Reading', level: 1 })).toBeDefined();
    expect(screen.getByText('Word document')).toBeDefined();
    expect(screen.queryByTestId('pdf')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    await waitFor(() =>
      expect(start).toHaveBeenCalledExactlyOnceWith('https://files.example/get?as=download'),
    );
    // No link to show it was ever asked for.
    expect(requests.some((one) => one.url.includes('as=view'))).toBe(false);
  });
});
