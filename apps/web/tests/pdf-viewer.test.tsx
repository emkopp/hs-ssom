// The PDF reader, with a stand-in for the PDF library (which needs a real browser to draw).
// Whether it draws under the site's security rules is checked on dev (docs/specs/005, U2).
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

/** jsdom lays nothing out, so this stands in for the browser telling which pages are near
    view. Every page is, unless a test says otherwise. */
let nearView: (page: Element) => boolean;
let watchers: FakeWatcher[];

class FakeWatcher {
  watched: Element[] = [];
  disconnected = false;
  tell: (entries: { target: Element; isIntersecting: boolean }[]) => void;
  options: IntersectionObserverInit;
  constructor(tell: FakeWatcher['tell'], options: IntersectionObserverInit) {
    this.tell = tell;
    this.options = options;
    watchers.push(this);
  }
  observe(page: Element) {
    this.watched.push(page);
    if (nearView(page)) this.show(page);
  }
  show(page: Element) {
    this.tell([{ target: page, isIntersecting: true }]);
  }
  disconnect() {
    this.disconnected = true;
  }
}

beforeEach(() => {
  nearView = () => true;
  watchers = [];
  vi.stubGlobal('IntersectionObserver', FakeWatcher);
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
    expect((pages[0] as HTMLCanvasElement).width).toBe(150);
    expect((pages[0] as HTMLCanvasElement).height).toBe(225);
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

const control = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const pageBox = () => screen.getByRole('textbox', { name: 'Page' }) as HTMLInputElement;
const reader = () => screen.getByRole('region', { name: 'Document pages' });

/** Opens a document whose pages are each 100 tall, so that moving can be measured. */
async function openAt(pages: number) {
  pretendPdf(pages);
  render(<PdfViewer url="https://files.example/get" onFailure={vi.fn()} />);
  await waitFor(() => expect(pageBox().disabled).toBe(false));
  screen.getAllByRole('img').forEach((page, index) => {
    Object.defineProperty(page, 'offsetTop', { value: index * 100 });
  });
}

describe('moving around a PDF', () => {
  it('has its controls by name, and a box the keyboard can reach', async () => {
    await openAt(3);
    expect(screen.getByRole('toolbar', { name: 'PDF controls' })).toBeDefined();
    for (const name of ['Previous page', 'Next page', 'Zoom out', 'Zoom in', 'Fit to width']) {
      expect(control(name)).toBeDefined();
    }
    expect(screen.getByText('of 3')).toBeDefined();
    expect(reader().getAttribute('tabindex')).toBe('0');
    expect(pageBox().value).toBe('1');
  });

  it('goes to the next and previous page, and no further than the ends', async () => {
    await openAt(3);
    expect(control('Previous page').disabled).toBe(true);
    fireEvent.click(control('Next page'));
    expect([pageBox().value, reader().scrollTop]).toEqual(['2', 100]);
    fireEvent.click(control('Next page'));
    expect(control('Next page').disabled).toBe(true);
    fireEvent.click(control('Previous page'));
    expect([pageBox().value, reader().scrollTop]).toEqual(['2', 100]);
  });

  it.each([
    ['7', '7', 600],
    ['99', '20', 1900],
    ['0', '1', 0],
    ['-3', '1', 0],
    ['abc', '1', 0],
  ])('jumps when "%s" is typed, staying inside the document', async (typed, shown, top) => {
    await openAt(20);
    fireEvent.change(pageBox(), { target: { value: typed } });
    fireEvent.keyDown(pageBox(), { key: 'Enter' });
    expect([pageBox().value, reader().scrollTop]).toEqual([shown, top]);
  });

  it('shows the page that has been scrolled to', async () => {
    await openAt(5);
    reader().scrollTop = 310;
    fireEvent.scroll(reader());
    expect(pageBox().value).toBe('4');
  });

  it('has nowhere to go in a document of one page', async () => {
    await openAt(1);
    expect(control('Previous page').disabled).toBe(true);
    expect(control('Next page').disabled).toBe(true);
  });

  it('zooms in steps from 50% to 200%, and back to the width', async () => {
    await openAt(3);
    const zoom = () => reader().getAttribute('data-zoom');
    expect(zoom()).toBe('100');
    for (const expected of ['125', '150', '200']) {
      fireEvent.click(control('Zoom in'));
      expect(zoom()).toBe(expected);
    }
    expect(control('Zoom in').disabled).toBe(true);
    fireEvent.click(control('Fit to width'));
    expect(zoom()).toBe('100');
    fireEvent.click(control('Zoom out'));
    fireEvent.click(control('Zoom out'));
    expect(zoom()).toBe('50');
    expect(control('Zoom out').disabled).toBe(true);
  });

  it('draws a page only when it comes near view, and only once', async () => {
    nearView = (page) => page.getAttribute('aria-label') === 'Page 1 of 20';
    await openAt(20);
    expect(screen.getAllByRole('img')).toHaveLength(20);
    expect(rendered).toHaveLength(1);
    const watcher = watchers[0]!;
    expect(watcher.options.root).toBe(reader());
    watcher.show(watcher.watched[6]!);
    watcher.show(watcher.watched[6]!);
    expect(rendered.map((one) => one.canvas)).toEqual([watcher.watched[0], watcher.watched[6]]);
    cleanup();
    expect(watcher.disconnected).toBe(true);
  });
});
