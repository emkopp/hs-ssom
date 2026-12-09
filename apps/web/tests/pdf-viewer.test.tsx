// The PDF viewer, with a stand-in for the PDF library (which needs a real browser to draw).
// Whether it draws under the site's security rules is checked on dev (specs/005, U2).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PdfViewer from '../src/features/courses/pdf-viewer.tsx';

const library = vi.hoisted(() => ({
  getDocument: vi.fn(),
  GlobalWorkerOptions: { workerSrc: '' },
}));
vi.mock('pdfjs-dist', () => library);

const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
let destroyed: ReturnType<typeof vi.fn>;
let rendered: { canvas: HTMLCanvasElement; viewport: { width: number; height: number } }[];

function pretendPdf(pages: number, slow = false) {
  destroyed = vi.fn(async () => undefined);
  rendered = [];
  library.getDocument.mockImplementation(() => ({
    promise: Promise.resolve({
      numPages: pages,
      getPage: async () => {
        if (slow) await new Promise((resolve) => setTimeout(resolve, 5));
        return {
          getViewport: ({ scale }: { scale: number }) => ({
            width: 100 * scale,
            height: 150 * scale,
          }),
          render: (parameters: (typeof rendered)[number]) => {
            rendered.push(parameters);
            return { promise: Promise.resolve() };
          },
        };
      },
    }),
    destroy: destroyed,
  }));
}

beforeEach(() => {
  library.GlobalWorkerOptions.workerSrc = '';
  pretendPdf(3);
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => new Response(bytes, { status: 200 })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the PDF viewer', () => {
  it('fetches the file itself and draws each page, in order', async () => {
    render(<PdfViewer url="https://files.example/get?sig" onFailure={vi.fn()} />);
    await waitFor(() => expect(rendered).toHaveLength(3));

    expect(fetch).toHaveBeenCalledExactlyOnceWith('https://files.example/get?sig');
    const pages = screen.getAllByRole('img');
    expect(pages.map((page) => page.getAttribute('aria-label'))).toEqual([
      'Page 1 of 3',
      'Page 2 of 3',
      'Page 3 of 3',
    ]);
    expect(pages.every((page) => page.className === 'pdf-page')).toBe(true);
    // Drawn on the canvases that are shown, at the size the library gave.
    expect(rendered.map((one) => one.canvas)).toEqual(pages);
    expect((pages[0] as HTMLCanvasElement).width).toBe(125);
    expect((pages[0] as HTMLCanvasElement).height).toBe(187);
  });

  it('gives the library the bytes, and the settings that fit the security rules', async () => {
    render(<PdfViewer url="https://files.example/get" onFailure={vi.fn()} />);
    await waitFor(() => expect(rendered).toHaveLength(3));

    // The page fetches the file, so the worker needs no connection of its own.
    expect(library.getDocument).toHaveBeenCalledExactlyOnceWith({
      data: bytes,
      disableFontFace: true,
      useWasm: false,
      useWorkerFetch: false,
    });
    // The worker is a file of this site, not an address elsewhere or inline text.
    const worker = library.GlobalWorkerOptions.workerSrc;
    expect(worker).toMatch(/pdf\.worker/);
    expect(worker).not.toMatch(/^(https?:)?\/\/|^data:|^blob:/);
  });

  it('adds nothing to the page that the security rules would block', async () => {
    const setAttribute = vi.spyOn(Element.prototype, 'setAttribute');
    render(<PdfViewer url="https://files.example/get" onFailure={vi.fn()} />);
    await waitFor(() => expect(rendered).toHaveLength(3));
    expect(setAttribute.mock.calls.filter(([name]) => name === 'style')).toEqual([]);
    expect(document.querySelectorAll('style, script, iframe, object, embed')).toHaveLength(0);
    setAttribute.mockRestore();
  });

  it('stops and frees the worker when it is left', async () => {
    const { unmount } = render(<PdfViewer url="https://files.example/get" onFailure={vi.fn()} />);
    await waitFor(() => expect(rendered).toHaveLength(3));
    unmount();
    expect(destroyed).toHaveBeenCalledOnce();
    expect(document.querySelectorAll('canvas')).toHaveLength(0);
  });

  it('draws nothing more once it is left part way', async () => {
    pretendPdf(50, true);
    const { unmount } = render(<PdfViewer url="https://files.example/get" onFailure={vi.fn()} />);
    await waitFor(() => expect(rendered.length).toBeGreaterThan(0));
    unmount();
    const drawn = rendered.length;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(rendered.length).toBeLessThanOrEqual(drawn + 1);
    expect(rendered.length).toBeLessThan(50);
  });

  it.each([
    [
      'the file cannot be fetched',
      () => vi.mocked(fetch).mockResolvedValue(new Response('', { status: 403 })),
    ],
    ['there is no answer', () => vi.mocked(fetch).mockRejectedValue(new TypeError('offline'))],
    [
      'the library cannot read it',
      () =>
        library.getDocument.mockImplementation(() => ({
          promise: Promise.reject(new Error('Invalid PDF')),
          destroy: vi.fn(async () => undefined),
        })),
    ],
  ])('says so when %s', async (_what, fail) => {
    fail();
    const onFailure = vi.fn();
    render(<PdfViewer url="https://files.example/get" onFailure={onFailure} />);
    await waitFor(() => expect(onFailure).toHaveBeenCalledOnce());
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });
});
