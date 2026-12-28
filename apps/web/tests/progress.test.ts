// Reading progress (docs/adr/0030-reading-progress-in-the-browser.md): the kept form of version 1,
// merging, and completion.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actTime,
  completedAt,
  countWords,
  merge,
  NOTHING,
  partWords,
  readLastText,
  readReadText,
  type Entries,
} from '../src/features/fast-tracks/progress/progress.ts';
import { openProgress } from '../src/features/fast-tracks/progress/store.ts';
import { SECTIONS } from '../src/features/fast-tracks/didache/sections.ts';
import { SECTIONS as IRENAEUS } from '../src/features/fast-tracks/irenaeus/address.ts';

// Written out as ADR 0030 has them. Every later version of the code must still read these.
const KEPT_READ = '{"v":1,"read":true,"at":"2026-12-28T15:04:05.123Z"}';
const KEPT_LAST = '{"v":1,"section":"III.11","at":"2026-12-28T15:04:05.123Z"}';

const at = (second: number) => `2026-12-28T15:04:${String(second).padStart(2, '0')}.000Z`;
const act = (read: boolean, second: number) => ({ v: 1 as const, read, at: at(second) });
const entries = (
  read: Record<string, ReturnType<typeof act>>,
  last?: [section: string, second: number],
): Entries => ({
  read: new Map(Object.entries(read)),
  last: last ? { v: 1, section: last[0], at: at(last[1]) } : null,
});

// Kept under these names in readers' browsers, so none may change or be used for something else.
describe('the names of the sections', () => {
  it('are these sixteen in the Didache', () => {
    expect(SECTIONS).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
      '12',
      '13',
      '14',
      '15',
      '16',
    ]);
  });

  it('are these 173 in Irenaeus, so 189 in all', () => {
    expect(IRENAEUS).toEqual(
      [
        'I.preface I.1 I.2 I.3 I.4 I.5 I.6 I.7 I.8 I.9 I.10 I.11 I.12 I.13 I.14 I.15 I.16 I.17 I.18 ' +
          'I.19 I.20 I.21 I.22 I.23 I.24 I.25 I.26 I.27 I.28 I.29 I.30 I.31',
        'II.preface II.1 II.2 II.3 II.4 II.5 II.6 II.7 II.8 II.9 II.10 II.11 II.12 II.13 II.14 II.15 ' +
          'II.16 II.17 II.18 II.19 II.20 II.21 II.22 II.23 II.24 II.25 II.26 II.27 II.28 II.29 II.30 ' +
          'II.31 II.32 II.33 II.34 II.35',
        'III.preface III.1 III.2 III.3 III.4 III.5 III.6 III.7 III.8 III.9 III.10 III.11 III.12 ' +
          'III.13 III.14 III.15 III.16 III.17 III.18 III.19 III.20 III.21 III.22 III.23 III.24 III.25',
        'IV.preface IV.1 IV.2 IV.3 IV.4 IV.5 IV.6 IV.7 IV.8 IV.9 IV.10 IV.11 IV.12 IV.13 IV.14 IV.15 ' +
          'IV.16 IV.17 IV.18 IV.19 IV.20 IV.21 IV.22 IV.23 IV.24 IV.25 IV.26 IV.27 IV.28 IV.29 IV.30 ' +
          'IV.31 IV.32 IV.33 IV.34 IV.35 IV.36 IV.37 IV.38 IV.39 IV.40 IV.41',
        'V.preface V.1 V.2 V.3 V.4 V.5 V.6 V.7 V.8 V.9 V.10 V.11 V.12 V.13 V.14 V.15 V.16 V.17 V.18 ' +
          'V.19 V.20 V.21 V.22 V.23 V.24 V.25 V.26 V.27 V.28 V.29 V.30 V.31 V.32 V.33 V.34 V.35 V.36',
      ].flatMap((book) => book.split(' ')),
    );
    expect(IRENAEUS).toHaveLength(173);
    expect(SECTIONS.length + IRENAEUS.length).toBe(189);
  });
});

describe('a kept value', () => {
  it('is read in the form of version 1', () => {
    expect(readReadText(KEPT_READ)).toEqual({
      v: 1,
      read: true,
      at: '2026-12-28T15:04:05.123Z',
    });
    expect(readLastText(KEPT_LAST)).toEqual({
      v: 1,
      section: 'III.11',
      at: '2026-12-28T15:04:05.123Z',
    });
  });

  it.each([
    ['not JSON', 'read'],
    ['not an object', '7'],
    ['nothing', 'null'],
    ['a wrong field', '{"v":1,"read":"yes","at":"2026-12-28T15:04:05.123Z"}'],
    ['a field too many', '{"v":1,"read":true,"at":"2026-12-28T15:04:05.123Z","by":"x"}'],
    ['a wrong time', '{"v":1,"read":true,"at":"2026-12-28 15:04"}'],
    ['a time with no milliseconds', '{"v":1,"read":true,"at":"2026-12-28T15:04:05Z"}'],
    ['a time with an offset', '{"v":1,"read":true,"at":"2026-12-28T15:04:05.123+01:00"}'],
    ['a version of 0', '{"v":0,"read":true,"at":"2026-12-28T15:04:05.123Z"}'],
    ['no version', '{"read":true,"at":"2026-12-28T15:04:05.123Z"}'],
  ])('is damaged when it is %s', (_name, text) => {
    expect(readReadText(text)).toBe('damaged');
    expect(readLastText(text)).toBe('damaged');
  });

  it('is newer when its version is above 1, whatever its shape', () => {
    for (const text of ['{"v":2,"read":true,"at":"x"}', '{"v":3,"all":[]}']) {
      expect(readReadText(text)).toBe('newer');
      expect(readLastText(text)).toBe('newer');
    }
  });
});

describe('the time of an act', () => {
  it('is now, or a millisecond after the act it replaces if the clock is not past it', () => {
    const now = new Date(at(10));
    expect(actTime(undefined, now)).toBe(at(10));
    expect(actTime(at(5), now)).toBe(at(10));
    expect(actTime(at(10), now)).toBe('2026-12-28T15:04:10.001Z');
    expect(actTime(at(20), now)).toBe('2026-12-28T15:04:20.001Z');
  });
});

describe('merging two devices', () => {
  const one = entries(
    { '1': act(true, 1), '2': act(true, 5), '3': act(false, 7), '4': act(true, 9) },
    ['III.2', 4],
  );
  const two = entries(
    { '1': act(false, 3), '2': act(true, 2), '3': act(true, 7), '5': act(true, 1) },
    ['I.9', 8],
  );
  const both = entries(
    {
      '1': act(false, 3),
      '2': act(true, 5),
      // At the same time the undo wins.
      '3': act(false, 7),
      '4': act(true, 9),
      '5': act(true, 1),
    },
    ['I.9', 8],
  );

  it('gives the same in either order, and the latest act of each section wins', () => {
    expect(merge(one, two)).toEqual(both);
    expect(merge(two, one)).toEqual(both);
  });

  it('changes nothing when the same is merged again', () => {
    expect(merge(both, one)).toEqual(both);
    expect(merge(both, two)).toEqual(both);
    expect(merge(both, both)).toEqual(both);
    expect(merge(one, one)).toEqual(one);
  });

  it('takes, for the last chapter at the same time, the name that sorts last', () => {
    const a = entries({}, ['III.11', 5]);
    const b = entries({}, ['III.2', 5]);
    expect(merge(a, b).last?.section).toBe('III.2');
    expect(merge(b, a).last?.section).toBe('III.2');
  });

  it('keeps what only one has', () => {
    expect(merge(NOTHING, one)).toEqual(one);
    expect(merge(one, NOTHING)).toEqual(one);
  });
});

describe('completing a fast track', () => {
  const stops = ['1', '2', '3'];

  it('is when the latest of its stops was read, whatever else is read', () => {
    const done = entries({ '1': act(true, 3), '2': act(true, 9), '3': act(true, 1) });
    expect(completedAt(done, stops)).toBe(at(9));
    const more = entries({
      ...Object.fromEntries(done.read),
      '4': act(true, 30),
      '5': act(false, 40),
    } as Record<string, ReturnType<typeof act>>);
    expect(completedAt(more, stops)).toBe(at(9));
  });

  it('is not, with a stop missing or undone', () => {
    expect(completedAt(entries({ '1': act(true, 1), '2': act(true, 2) }), stops)).toBeNull();
    expect(
      completedAt(entries({ '1': act(true, 1), '2': act(false, 2), '3': act(true, 3) }), stops),
    ).toBeNull();
    expect(completedAt(NOTHING, [])).toBeNull();
  });

  it('can be worked out for several fast tracks together', () => {
    const first = entries({ '1': act(true, 4) });
    const second = entries({ III: act(true, 6) });
    const times = [completedAt(first, ['1']), completedAt(second, ['III'])];
    expect(times).toEqual([at(4), at(6)]);
    expect(times.every(Boolean) && [...times].sort().at(-1)).toBe(at(6));
  });
});

describe('the words of a count', () => {
  it('say how many, and "All" when it is all of them', () => {
    expect(countWords(0, 16, 'chapters')).toBe('0 of 16 chapters read');
    expect(countWords(6, 16, 'chapters')).toBe('6 of 16 chapters read');
    expect(countWords(16, 16, 'chapters')).toBe('All 16 chapters read');
    expect(countWords(4, 9, 'stops')).toBe('4 of 9 stops read');
    expect(partWords(4, 26)).toBe('4 of 26 read');
    expect(partWords(26, 26)).toBe('All read');
  });
});

// Memory for what a browser does not keep lasts as long as the page, so each test has an
// account of its own.
describe('keeping progress', () => {
  let account = '';
  let tests = 0;
  const key = (rest: string, who = account) => `fast-tracks.progress.${who}.didache.${rest}`;
  const open = (who = account, support = false) => openProgress(who, 'didache', support);
  const read = (store: ReturnType<typeof open>) => [...store.snapshot().read].sort();
  const kept = () =>
    Object.fromEntries(
      Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).map((name) => [
        name,
        localStorage.getItem(name),
      ]),
    );
  const stored = (name: string) => JSON.parse(localStorage.getItem(name)!) as unknown;
  const full = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  const fill = () => vi.spyOn(Storage.prototype, 'setItem').mockImplementation(full);
  const block = () =>
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

  beforeEach(() => {
    account = `reader-${(tests += 1)}`;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-28T15:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('marks, undoes, and marks again, and each is there when opened anew', () => {
    open().mark('8', true);
    expect(read(open())).toEqual(['8']);
    open().mark('8', false);
    expect(read(open())).toEqual([]);
    // The undo stays, with its time.
    expect(stored(key('read.8'))).toEqual({
      v: 1,
      read: false,
      at: '2026-12-28T15:00:00.001Z',
    });
    open().mark('8', true);
    expect(read(open())).toEqual(['8']);
  });

  it('keeps one entry for each section and one for the last chapter, under these keys', () => {
    const store = open();
    store.mark('8', true);
    store.goneTo('9');
    store.goneTo('10');
    expect(Object.keys(kept()).sort()).toEqual([key('last'), key('read.8')]);
    expect(stored(key('last'))).toMatchObject({ v: 1, section: '10' });
    expect(open().snapshot()).toMatchObject({ last: '10', keeping: 'browser' });
  });

  it('tells who listens, and gives the same object until something changes', () => {
    const store = open();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    const before = store.snapshot();
    expect(store.snapshot()).toBe(before);
    store.mark('1', true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.snapshot()).not.toBe(before);
    stop();
    store.mark('2', true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('times a new act after the one it replaces, with the clock set back', () => {
    open().mark('1', true);
    open().goneTo('1');
    vi.setSystemTime(new Date('2026-12-27T00:00:00.000Z'));
    open().mark('1', false);
    open().goneTo('2');
    expect(stored(key('read.1'))).toMatchObject({ at: '2026-12-28T15:00:00.001Z' });
    expect(stored(key('last'))).toMatchObject({ section: '2', at: '2026-12-28T15:00:00.001Z' });
  });

  it('loses nothing between two tabs, and stores each act as chosen', () => {
    const one = open();
    const two = open();
    one.mark('1', true);
    two.mark('2', true);
    expect(read(open())).toEqual(['1', '2']);
    one.mark('1', false);
    // The second tab still shows it as not read, and marks it: read, not turned back.
    two.mark('1', true);
    expect(read(open())).toEqual(['1', '2']);
  });

  it('keeps nothing in a blocked browser, until the page is loaded again', () => {
    open().mark('1', true);
    const before = kept();
    const blocked = block();
    const store = open();
    expect(store.snapshot()).toMatchObject({ keeping: 'nowhere', last: null });
    store.mark('2', true);
    store.goneTo('2');
    expect(read(store)).toEqual(['2']);
    // Left for another page of the site and opened again, without a reload.
    expect(read(open())).toEqual(['2']);
    blocked.mockRestore();
    expect(kept()).toEqual(before);
    // The storage answers again, but the page was not loaded again.
    expect(open().snapshot().keeping).toBe('nowhere');
  });

  it('shows what was kept when the storage is full on opening, and leaves it as it was', () => {
    open().mark('1', true);
    const before = kept();
    fill();
    const store = open();
    expect(store.snapshot().keeping).toBe('nowhere');
    expect(read(store)).toEqual(['1']);
    store.mark('2', true);
    store.mark('1', false);
    expect(read(store)).toEqual(['2']);
    expect(read(open())).toEqual(['2']);
    expect(kept()).toEqual(before);
  });

  it('goes on from memory when a later write finds the storage full', () => {
    const store = open();
    store.mark('1', true);
    const before = kept();
    const filled = fill();
    store.mark('2', true);
    expect(store.snapshot().keeping).toBe('nowhere');
    expect(read(store)).toEqual(['1', '2']);
    filled.mockRestore();
    // So does everything after it.
    store.goneTo('3');
    store.mark('3', true);
    expect(kept()).toEqual(before);
    expect(read(open())).toEqual(['1', '2', '3']);
    expect(open().snapshot()).toMatchObject({ last: '3', keeping: 'nowhere' });
  });

  it('ignores a damaged entry, and replaces it only when that section is next marked', () => {
    localStorage.setItem(key('read.1'), '{"v":1,"read":tr');
    localStorage.setItem(key('read.2'), '{"v":1,"read":true,"at":"2026-12-28T15:00:00.000Z"}');
    localStorage.setItem(key('last'), '"9"');
    const store = open();
    expect(store.snapshot()).toMatchObject({ keeping: 'browser', last: null });
    expect(read(store)).toEqual(['2']);
    store.mark('3', true);
    expect(localStorage.getItem(key('read.1'))).toBe('{"v":1,"read":tr');
    store.mark('1', true);
    expect(read(open())).toEqual(['1', '2', '3']);
  });

  it('carries over what was kept by version 1', () => {
    localStorage.setItem(key('read.8'), KEPT_READ);
    localStorage.setItem(key('last'), KEPT_LAST);
    expect(read(open())).toEqual(['8']);
    expect(open().snapshot()).toMatchObject({ last: 'III.11', keeping: 'browser' });
  });

  it.each(['read.1', 'last', 'something.new'])(
    'does not use, change, or remove anything with a newer entry at "%s"',
    (name) => {
      open().mark('2', true);
      localStorage.setItem(key(name), '{"v":2}');
      const before = kept();
      const store = open();
      expect(store.snapshot()).toMatchObject({ keeping: 'nowhere', last: null });
      expect(read(store)).toEqual([]);
      store.mark('1', true);
      store.goneTo('1');
      expect(read(store)).toEqual(['1']);
      expect(read(open())).toEqual(['1']);
      expect(kept()).toEqual(before);
    },
  );

  it('looks for a newer entry again before each write', () => {
    const store = open();
    store.mark('1', true);
    // Another tab, on a later version.
    localStorage.setItem(key('read.9'), '{"v":2}');
    const before = kept();
    store.mark('1', false);
    store.goneTo('4');
    expect(store.snapshot()).toMatchObject({ keeping: 'nowhere', last: '4' });
    expect(read(store)).toEqual([]);
    expect(kept()).toEqual(before);
  });

  it('shows one account nothing of another, from storage', () => {
    open().mark('1', true);
    open().goneTo('1');
    const other = open(`${account}-other`);
    expect(other.snapshot()).toMatchObject({ last: null, keeping: 'browser' });
    expect(read(other)).toEqual([]);
  });

  it('shows one account nothing of another, from memory', () => {
    block();
    open().mark('1', true);
    open().goneTo('1');
    const other = open(`${account}-other`);
    expect(other.snapshot().last).toBeNull();
    expect(read(other)).toEqual([]);
  });

  it('neither reads nor touches the storage in a support view', () => {
    open().mark('1', true);
    const access = vi.spyOn(window, 'localStorage', 'get');
    const view = open(account, true);
    expect(view.snapshot()).toMatchObject({ keeping: 'support', last: null });
    expect(read(view)).toEqual([]);
    view.mark('2', true);
    view.goneTo('2');
    expect(read(view)).toEqual(['2']);
    expect(view.snapshot().keeping).toBe('support');
    expect(access).not.toHaveBeenCalled();
    // And nothing of the view is left for the next one.
    expect(read(open(account, true))).toEqual([]);
    access.mockRestore();
    expect(read(open())).toEqual(['1']);
  });

  it('works from memory of its own without an account ID', () => {
    const access = vi.spyOn(window, 'localStorage', 'get');
    const store = openProgress(null, 'didache', false);
    store.mark('1', true);
    expect(store.snapshot().keeping).toBe('nowhere');
    expect(read(openProgress(null, 'didache', false))).toEqual([]);
    expect(access).not.toHaveBeenCalled();
  });
});
