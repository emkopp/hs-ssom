// The rules of weeks, which the service and the pages share
// (docs/specs/010-teach-and-weeks/data-model.md "Outline", "Section", and "This week").
import {
  EVERY,
  everySchema,
  addedWeeks,
  chooseWeek,
  closeWeek,
  deleteWeek,
  forReaders,
  listedItem,
  nextWeekDate,
  openWeek,
  saveCourseSchema,
  storedOutlineSchema,
  thisWeekOf,
  type Every,
  type Section,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

const id = (n: number) => `019a0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n: number) => ({ id: id(n), kind: 'text' as const, title: `Text ${n}` });
const week = (n: number, over: Partial<Section> = {}): Section => ({
  id: id(n),
  title: `Week ${n}`,
  topic: '',
  date: null,
  open: true,
  items: [item(100 + n)],
  ...over,
});
const closed = (n: number, over: Partial<Section> = {}) => week(n, { open: false, ...over });
const outline = (sections: Section[], thisWeek: string | null = null) => ({
  version: 1,
  syllabusOpen: false,
  thisWeek,
  sections,
});

describe('a stored outline', () => {
  it('saved before weeks could be opened has only open weeks', () => {
    const old = { id: id(1), title: 'Weeks 1 and 2', items: [item(7)] };
    expect(
      storedOutlineSchema.parse({ pk: 'x', sk: 'OUTLINE', version: 3, sections: [old] }),
    ).toEqual({
      version: 3,
      thisWeek: null,
      syllabusOpen: false,
      every: 'week',
      sections: [{ ...old, topic: '', date: null, open: true }],
    });
  });

  it('keeps what was saved since', () => {
    const saved = outline([closed(1, { topic: 'Prayer', date: '2026-12-23' }), week(2)], id(2));
    expect(storedOutlineSchema.parse({ ...saved, syllabusOpen: true })).toEqual({
      ...saved,
      syllabusOpen: true,
      every: 'week',
    });
  });
});

describe('a request to save an outline', () => {
  const section = { id: id(1), title: 'Week 1', topic: '', date: null, open: false, items: [] };
  const valid = { version: 1, thisWeek: null, syllabusOpen: false, sections: [section] };
  const accepts = (change: object) => saveCourseSchema.safeParse({ ...valid, ...change }).success;
  const withWeek = (change: object) => accepts({ sections: [{ ...section, ...change }] });

  it('accepts a topic, a date, and a choice of an open week', () => {
    expect(accepts({})).toBe(true);
    expect(withWeek({ topic: '  Who is the Spirit?  ', date: '2028-02-29' })).toBe(true);
    expect(accepts({ thisWeek: id(1), sections: [{ ...section, open: true }] })).toBe(true);
    const parsed = saveCourseSchema.parse({ ...valid, sections: [{ ...section, topic: ' a ' }] });
    expect(parsed.sections[0]?.topic).toBe('a');
  });

  it.each(['version', 'thisWeek', 'syllabusOpen', 'sections'])('needs "%s"', (field) => {
    expect(accepts({ [field]: undefined })).toBe(false);
  });

  it.each(['id', 'title', 'topic', 'date', 'open', 'items'])('needs a week’s "%s"', (field) => {
    expect(withWeek({ [field]: undefined })).toBe(false);
  });

  it.each<[string, object]>([
    ['a topic of 101 characters', { topic: 'x'.repeat(101) }],
    ['a topic with a control character', { topic: 'a\u0007b' }],
    ['a topic with half a character', { topic: '\ud800' }],
    ['a day that does not exist', { date: '2027-02-29' }],
    ['a date written another way', { date: '12/23/2026' }],
    ['a date with a time', { date: '2026-12-23T10:00:00Z' }],
    ['an empty date', { date: '' }],
    ['a state in words', { open: 'true' }],
    ['another field', { color: 'red' }],
  ])('refuses %s', (_what, change) => {
    expect(withWeek(change)).toBe(false);
  });

  it('refuses a "this week" that is not open or not there', () => {
    expect(accepts({ thisWeek: id(1) })).toBe(false);
    expect(accepts({ thisWeek: id(9) })).toBe(false);
  });

  it('accepts 40 weeks and no more', () => {
    const weeks = (count: number) =>
      Array.from({ length: count }, (_, n) => ({ ...section, id: id(n) }));
    expect(accepts({ sections: weeks(40) })).toBe(true);
    expect(accepts({ sections: weeks(41) })).toBe(false);
  });
});

describe('this week', () => {
  it('is the choice while it is open, or else the last open week, or none', () => {
    const weeks = [week(1), week(2), closed(3), closed(4)];
    expect(thisWeekOf(outline(weeks, id(1)))).toBe(id(1));
    expect(thisWeekOf(outline(weeks))).toBe(id(2));
    expect(thisWeekOf(outline(weeks, id(3)))).toBe(id(2));
    expect(thisWeekOf(outline(weeks, id(9)))).toBe(id(2));
    expect(thisWeekOf(outline([closed(1)]))).toBeNull();
    expect(thisWeekOf(outline([]))).toBeNull();
  });

  it('follows the week that was opened last, whatever the order', () => {
    const start = outline([closed(1), week(2), closed(3)]);
    const opened = openWeek(start, id(1));
    expect(opened.sections.map((one) => one.open)).toEqual([true, true, false]);
    expect(thisWeekOf(opened)).toBe(id(1));
    expect(start.sections[0]?.open).toBe(false);
  });

  it('goes back to the last open week when the chosen one is closed or deleted', () => {
    const start = outline([week(1), week(2), week(3)], id(3));
    expect(closeWeek(start, id(3)).thisWeek).toBeNull();
    expect(thisWeekOf(closeWeek(start, id(3)))).toBe(id(2));
    expect(deleteWeek(start, id(3)).thisWeek).toBeNull();
    expect(thisWeekOf(deleteWeek(start, id(3)))).toBe(id(2));
  });

  it('stays when another week is closed or deleted', () => {
    const start = outline([week(1), week(2)], id(1));
    expect(closeWeek(start, id(2)).thisWeek).toBe(id(1));
    expect(deleteWeek(start, id(2)).thisWeek).toBe(id(1));
  });

  it('can be chosen among the open weeks only', () => {
    const start = outline([week(1), week(2), closed(3)], id(2));
    expect(chooseWeek(start, id(1)).thisWeek).toBe(id(1));
    expect(chooseWeek(start, id(3)).thisWeek).toBe(id(2));
  });
});

describe('what readers are given', () => {
  it('is the content of open weeks, and only the name, topic, and date of others', () => {
    const secret = closed(2, { topic: 'Prayer', date: '2026-12-23' });
    const seen = forReaders(outline([week(1), secret]));
    expect(seen.sections).toEqual([week(1), { ...secret, items: [] }]);
    expect(listedItem(seen, id(101))).toEqual(item(101));
    expect(listedItem(seen, id(102))).toBeUndefined();
    // The full outline is left as it was.
    expect(secret.items).toHaveLength(1);
  });
});

describe('weeks that are added', () => {
  const ids = [id(51), id(52), id(53)];

  it('are numbered after the highest, a week apart, empty, and not open', () => {
    const held = [week(1), week(7), week(3), week(4, { title: 'Retreat' })];
    expect(addedWeeks(held, { count: 2, from: '2026-12-25', ids })).toEqual([
      { id: id(51), title: 'Week 8', topic: '', date: '2026-12-25', open: false, items: [] },
      { id: id(52), title: 'Week 9', topic: '', date: '2027-01-01', open: false, items: [] },
    ]);
  });

  it('start at Week 1, and may have no date', () => {
    const added = addedWeeks([], { count: 3, from: null, ids });
    expect(added.map((one) => [one.title, one.date])).toEqual([
      ['Week 1', null],
      ['Week 2', null],
      ['Week 3', null],
    ]);
  });

  it('are offered the date seven days after the last dated week', () => {
    expect(nextWeekDate([])).toBeNull();
    expect(nextWeekDate([week(1)])).toBeNull();
    expect(nextWeekDate([week(1, { date: '2028-02-22' }), week(2)])).toBe('2028-02-29');
  });
});

// How often a class meets (docs/specs/012-week-cadence/data-model.md "Frequency and dates").
describe('weeks added at a frequency', () => {
  const many = Array.from({ length: 20 }, (_, n) => id(200 + n));
  const datesOf = (from: string, count: number, every: Every) =>
    addedWeeks([], { count, from, ids: many, every }).map((one) => one.date);

  it('every week, as before', () => {
    expect(datesOf('2026-12-25', 3, 'week')).toEqual(['2026-12-25', '2027-01-01', '2027-01-08']);
    expect(addedWeeks([], { count: 3, from: '2026-12-25', ids: many })).toEqual(
      addedWeeks([], { count: 3, from: '2026-12-25', ids: many, every: 'week' }),
    );
  });

  it('every 2 weeks, on the same weekday', () => {
    expect(datesOf('2026-08-10', 5, '2-weeks')).toEqual([
      '2026-08-10',
      '2026-08-24',
      '2026-09-07',
      '2026-09-21',
      '2026-10-05',
    ]);
    expect(datesOf('2026-12-21', 2, '2-weeks')).toEqual(['2026-12-21', '2027-01-04']);
  });

  it('every month, on the same weekday in the same place in the month', () => {
    expect(datesOf('2026-08-10', 5, 'month')).toEqual([
      '2026-08-10',
      '2026-09-14',
      '2026-10-12',
      '2026-11-09',
      '2026-12-14',
    ]);
    // Across a year end.
    expect(datesOf('2026-11-09', 4, 'month')).toEqual([
      '2026-11-09',
      '2026-12-14',
      '2027-01-11',
      '2027-02-08',
    ]);
  });

  it('every month from a fifth weekday: the last one where a month has no fifth', () => {
    expect(datesOf('2026-08-31', 6, 'month')).toEqual([
      '2026-08-31',
      '2026-09-28',
      '2026-10-26',
      '2026-11-30',
      '2026-12-28',
      '2027-01-25',
    ]);
  });

  it('every month through February, in a common year and a leap year', () => {
    // Counted from the first date: April has a fifth Friday again.
    expect(datesOf('2027-01-29', 4, 'month')).toEqual([
      '2027-01-29',
      '2027-02-26',
      '2027-03-26',
      '2027-04-30',
    ]);
    expect(datesOf('2028-01-31', 3, 'month')).toEqual(['2028-01-31', '2028-02-28', '2028-03-27']);
    expect(datesOf('2028-02-29', 2, 'month')).toEqual(['2028-02-29', '2028-03-28']);
  });

  it('no date, whatever the frequency', () => {
    for (const every of EVERY) {
      expect(
        addedWeeks([], { count: 2, from: null, ids: many, every }).map((one) => one.date),
      ).toEqual([null, null]);
    }
  });

  it('are offered one step after the last dated week', () => {
    const held = [week(1, { date: '2026-10-05' }), week(2)];
    expect(nextWeekDate(held, 'week')).toBe('2026-10-12');
    expect(nextWeekDate(held, '2-weeks')).toBe('2026-10-19');
    expect(nextWeekDate(held, 'month')).toBe('2026-11-02');
    expect(nextWeekDate([week(1)], 'month')).toBeNull();
    expect(nextWeekDate(held)).toBe('2026-10-12');
  });
});

describe('a class’s frequency, as stored and sent', () => {
  const section = { id: id(1), title: 'Week 1', topic: '', date: null, open: false, items: [] };
  const valid = { version: 1, thisWeek: null, syllabusOpen: false, sections: [section] };

  it('is every week for an outline stored without one', () => {
    expect(storedOutlineSchema.parse(outline([])).every).toBe('week');
    expect(storedOutlineSchema.parse({ ...outline([]), every: 'month' }).every).toBe('month');
  });

  it('may be left out of a change, and is one of three values', () => {
    expect(saveCourseSchema.parse(valid)).not.toHaveProperty('every');
    for (const every of EVERY) {
      expect(saveCourseSchema.parse({ ...valid, every }).every).toBe(every);
      expect(everySchema.safeParse(every).success).toBe(true);
    }
    for (const every of ['weekly', '2 weeks', 'Month', '', null, 7]) {
      expect(saveCourseSchema.safeParse({ ...valid, every }).success).toBe(false);
    }
  });
});
