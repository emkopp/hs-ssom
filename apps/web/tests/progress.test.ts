// Reading progress (docs/adr/0030-reading-progress-in-the-browser.md): the kept form of version 1,
// merging, and completion.
import { describe, expect, it } from 'vitest';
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
