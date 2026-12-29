// What the Irenaeus page does with the width of the window: where the topic stands, where a
// move scrolls to, and the picture's own scrolling (contracts/page.md of spec 018). The test's
// browser has no layout, so sizes are stood in here; tests/browser proves the real ones.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterContextProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IrenaeusPage from '../src/features/fast-tracks/irenaeus/irenaeus-page.tsx';
import { ProgressProvider } from '../src/features/fast-tracks/progress/context.tsx';
import {
  CHAPTER_ROW,
  LESS_MOTION,
  ONE_COLUMN,
} from '../src/features/fast-tracks/irenaeus/media.ts';
import { Peaks } from '../src/features/fast-tracks/irenaeus/peaks.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { ASIDES, CARE, STOPS, topicOf } from '../src/features/fast-tracks/irenaeus/study.ts';
import { BOOKS, RAW_BOOKS } from './irenaeus-books.ts';

const styles = import.meta.glob<string>('../src/features/fast-tracks/irenaeus/irenaeus.css', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const css = Object.values(styles)[0]!.replace(/\r\n/g, '\n');

/** The media queries that match now, and who is listening for a change. */
let matching = new Set<string>();
const listeners = new Set<() => void>();

beforeEach(() => {
  matching = new Set();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return matching.has(query);
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input) => {
      const book = Number(/book-(\d)/.exec(String(input))![1]);
      return Promise.resolve(new Response(RAW_BOOKS[book - 1]!));
    }),
  );
});

afterEach(() => {
  cleanup();
  listeners.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (Element.prototype as Partial<Element>).scrollTo;
  delete (Element.prototype as Partial<Element>).scrollIntoView;
  localStorage.clear();
});

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterContextProvider
        router={createAppRouter(createMemoryHistory({ initialEntries: ['/fast-tracks/irenaeus'] }))}
      >
        <ProgressProvider account="reader-1" track="irenaeus" support={false}>
          <IrenaeusPage />
        </ProgressProvider>
      </RouterContextProvider>
    </QueryClientProvider>,
  );

const arrived = (id: string) =>
  vi.waitFor(() => expect(document.getElementById(`v-${id}`)).toBeTruthy(), { timeout: 5000 });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const book = (n: number) =>
  fireEvent.click(document.querySelectorAll('.ir-partbar button')[n - 1]!);
const stop = (n: number) =>
  screen.getByRole('button', { name: `Stop ${n}: ${topicOf(STOPS[n - 1]!.topic).name}` });

/** The places that have a topic note: the nine stops and the six beside a chapter. */
const NOTED = [
  ...STOPS.map(({ topic, at }) => ({ topic, b: at[0], c: at[1] })),
  ...ASIDES.map(({ topic, at }) => ({ topic, b: at[0], c: at[1] })),
];

describe('the topic note', () => {
  /** Opens a chapter from its book's full list. */
  const goTo = (b: number, c: number) => {
    book(b);
    press(/^All \d+ chapters$/);
    press(new RegExp(`^Chapter ${c} `));
  };

  it('stands under the edition’s heading, before the text, at all 15 in one column', async () => {
    matching.add(ONE_COLUMN);
    open();
    expect(NOTED).toHaveLength(15);
    for (const { topic, b, c } of NOTED) {
      goTo(b, c);
      await arrived(`${b}-${c}-1`);
      const notes = document.querySelectorAll('.ir-side');
      // Once only, so that no screen reader meets it twice.
      expect(notes).toHaveLength(1);
      expect(notes[0]!.querySelector('h3')!.textContent).toBe(topicOf(topic).name);
      expect(notes[0]!.previousElementSibling?.className).toBe('ir-heading-kind');
      expect(notes[0]!.nextElementSibling?.id).toBe(`v-${b}-${c}-1`);
    }
  }, 30_000);

  it.each([
    ['one column', true],
    ['two columns', false],
  ])(
    'is the "Read with care" box alone at a chapter without a topic, in %s',
    async (_, narrow) => {
      if (narrow) matching.add(ONE_COLUMN);
      open();
      for (const [b, c] of CARE.at) {
        goTo(b, c);
        await arrived(`${b}-${c}-1`);
        const notes = document.querySelectorAll('.ir-side');
        expect(notes).toHaveLength(1);
        // The box and nothing else, titled one level below the chapter's heading.
        expect(notes[0]!.children).toHaveLength(1);
        expect(notes[0]!.firstElementChild!.className).toBe('ir-call ir-differ');
        expect(notes[0]!.querySelector('h3')!.textContent).toBe('Read with care');
        expect(notes[0]!.querySelector('p')!.textContent).toBe(CARE.text);
        expect(notes[0]!.closest('.ir-chapter') !== null).toBe(narrow);
        if (!narrow) expect(notes[0]!.parentElement?.className).toBe('ir-two');
      }
    },
    30_000,
  );

  it('stands under the heading while the book is loading', () => {
    matching.add(ONE_COLUMN);
    open();
    const note = document.querySelector('.ir-side')!;
    expect(note.closest('.ir-chapter')).toBeTruthy();
    expect(note.previousElementSibling?.getAttribute('role')).toBe('status');
  });

  it('stands beside the chapter in two columns, and moves when the width changes', async () => {
    open();
    await arrived('1-8-1');
    const note = () => document.querySelector('.ir-side')!;
    expect(note().closest('.ir-chapter')).toBeNull();
    expect(note().parentElement?.className).toBe('ir-two');
    const heading = document.getElementById('ir-ch-8-title');
    act(() => {
      matching.add(ONE_COLUMN);
      listeners.forEach((one) => one());
    });
    expect(note().closest('.ir-chapter')).toBeTruthy();
    expect(document.querySelectorAll('.ir-side')).toHaveLength(1);
    expect(document.getElementById('ir-ch-8-title')).toBe(heading);
  });
});

/** Gives every element a place: what lies on the screen is the test's to say. */
function layout(places: (element: Element) => Partial<DOMRect>) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, ...places(this) } as DOMRect;
  });
}

describe('where a move scrolls to', () => {
  const tops: string[] = [];
  const name = (element: Element) => element.id || element.className;
  const watch = () => {
    tops.length = 0;
    Element.prototype.scrollIntoView = function (this: Element) {
      tops.push(name(this));
    };
  };
  /** The heading's first line is on the screen only after one of these is put at the top. */
  const fits = (...after: string[]) =>
    layout(() =>
      after.includes(tops.at(-1)!) ? { top: 10, bottom: 40 } : { top: 9000, bottom: 9030 },
    );

  it.each([
    ['a wide screen', [CHAPTER_ROW], 'ir-parts'],
    ['a narrower one', [], 'ir-chapters'],
  ])('on %s puts %s at the top', (_name, queries, top) => {
    queries.forEach((one) => matching.add(one));
    open();
    watch();
    fits('ir-parts', 'ir-chapters');
    for (const choose of [() => book(3), () => press(/^Chapter 3 /), () => press(/^On to /)]) {
      tops.length = 0;
      choose();
      expect(tops).toEqual([top]);
    }
  });

  it.each([
    ['puts it there again when the book arrives', 0, 2],
    ['leaves a reader who has scrolled since', 200, 1],
  ])('for a whole book still loading, %s', async (_name, scrolled, times) => {
    open();
    await arrived('1-8-1');
    watch();
    press('Read it all');
    book(4);
    const toPreface = () => tops.filter((top) => top === 'ir-ch-0-title').length;
    expect(toPreface()).toBe(1);
    vi.stubGlobal('scrollY', scrolled);
    await arrived('4-0-1');
    await vi.waitFor(() => expect(toPreface()).toBe(times));
  });

  it('gives way to the bar, then the heading, when the heading would be off the screen', () => {
    matching.add(CHAPTER_ROW);
    open();
    watch();
    fits('ir-chapters');
    book(3);
    expect(tops).toEqual(['ir-parts', 'ir-chapters']);
    tops.length = 0;
    fits('ir-ch-15-title');
    book(4);
    expect(tops).toEqual(['ir-parts', 'ir-chapters', 'ir-ch-15-title']);
  });
});

describe('the picture', () => {
  const scrollTo = vi.fn();
  /** A view 390 wide; stop n is 40 wide, at 100 times n less 80. */
  const narrow = () => {
    Element.prototype.scrollTo = scrollTo;
    layout((element) => {
      if (element.classList.contains('ir-map')) return { left: 0, right: 390, width: 390 };
      const n = [...document.querySelectorAll('.ir-place')].indexOf(element);
      return { left: n * 100 + 20, right: n * 100 + 60, width: 40 };
    });
  };
  const peaks = (current: number | null) => (
    <Peaks current={current} isRead={() => false} onChoose={() => {}} />
  );

  beforeEach(() => scrollTo.mockClear());

  it('brings a new stop that is out of view to its middle, smoothly', () => {
    narrow();
    const view = render(peaks(0));
    expect(scrollTo).not.toHaveBeenCalled();
    view.rerender(peaks(2));
    expect(scrollTo).not.toHaveBeenCalled();
    view.rerender(peaks(8));
    // Stop 9 is at 820 to 860, and the middle of the view at 195.
    expect(scrollTo.mock.calls).toEqual([[{ left: 645, behavior: 'smooth' }]]);
  });

  it('does not move smoothly for a reader who asks for less motion', () => {
    matching.add(LESS_MOTION);
    narrow();
    render(peaks(8));
    expect(scrollTo.mock.calls).toEqual([[{ left: 645, behavior: 'auto' }]]);
  });

  it('does nothing for a chapter without a stop', () => {
    narrow();
    const view = render(peaks(8));
    scrollTo.mockClear();
    view.rerender(peaks(null));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('follows the chapter on the page, and leaves the focus on the heading', () => {
    narrow();
    open();
    fireEvent.click(stop(9));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.contexts[0]).toBe(document.querySelector('.ir-map'));
    expect(document.activeElement?.className).toBe('ir-ch');
  });
});

describe('note markers and the full list', () => {
  it('has no two markers nearer than 9 characters on one line, so that 44 px fit', () => {
    for (const { chapters } of BOOKS) {
      for (const { s } of chapters) {
        for (const { text, marks = [] } of s) {
          marks.slice(1).forEach(([at], index) => {
            const between = text.slice(marks[index]![0], at);
            if (!between.includes('\n')) expect(between.length).toBeGreaterThanOrEqual(9);
          });
        }
      }
    }
  });

  it('gives a marker a tap area of 44 px, one line of text high', () => {
    const area = /\.irenaeus \.ir-fn::after \{([^}]*)\}/.exec(css)![1]!;
    expect(area).toContain('position: absolute;');
    expect(area).toContain('width: 2.75rem;');
    expect(area).toContain('height: calc(1.6 * var(--size-note));');
    // The line height that the area's height follows.
    expect(/\n\.ir-v \{[^}]*line-height: 1\.6;/.test(css)).toBe(true);
  });

  it('stretches the boxes of the full list to their line', () => {
    expect(css).toMatch(/\.ir-six li,\n\.irenaeus \.ir-all li \{\n {2}display: grid;/);
  });
});
