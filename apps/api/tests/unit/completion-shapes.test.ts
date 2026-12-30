// What a completion may hold (docs/specs/023-account-and-navigation, plan D9 and D10).
import {
  addCompletionSchema,
  completionDateSchema,
  latestDateOnEarth,
  semesterSchema,
} from '@hs-ssom/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Half past nine in the evening in New York, and already tomorrow in Auckland.
const NOW = new Date('2026-12-31T02:30:00Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the date of a completion', () => {
  const taken = (date: string) => completionDateSchema.safeParse(date).success;

  it.each(['2026-12-30', '2026-12-31', '2024-02-29', '1999-05-01'])('takes %s', (date) => {
    expect(taken(date)).toBe(true);
  });

  it.each(['2027-02-30', '2026-02-30', '2027-02-29', '2026-13-01', '2026-1-5', '12/12/2026', ''])(
    'refuses "%s", which is no day',
    (date) => {
      expect(taken(date)).toBe(false);
    },
  );

  it.each([
    ['2026-12-30T09:59:59Z', '2026-12-30', '2026-12-31'],
    ['2026-12-30T10:00:00Z', '2026-12-31', '2027-01-01'],
  ])('at %s takes %s, and refuses %s', (now, latest, after) => {
    vi.setSystemTime(new Date(now));
    expect(latestDateOnEarth(new Date(now))).toBe(latest);
    expect(taken(latest)).toBe(true);
    expect(taken(after)).toBe(false);
  });
});

describe('the semester', () => {
  it('is trimmed, and may have 1 to 40 characters', () => {
    expect(semesterSchema.parse('  Fall 2026  ')).toBe('Fall 2026');
    expect(semesterSchema.parse('x')).toBe('x');
    expect(semesterSchema.parse('x'.repeat(40))).toHaveLength(40);
    // Characters as people count them: each of these is two units.
    expect(semesterSchema.safeParse('\u{1D11E}'.repeat(40)).success).toBe(true);
  });

  it.each(['', '   ', 'x'.repeat(41), 'Fall\n2026', '\uD800'])('refuses %j', (text) => {
    expect(semesterSchema.safeParse(text).success).toBe(false);
  });

  it('may be left out of the request', () => {
    const id = '019a0000-0000-4000-8000-000000000001';
    const body = { version: 1, classId: id, yearId: id, date: '2026-12-01' };
    expect(addCompletionSchema.parse(body)).toEqual(body);
  });
});
