// Courses, used by both the API and the web app (docs/specs/005-course-management/data-model.md
// and docs/specs/010-teach-and-weeks/data-model.md). What people call a week is a "section" here
// and in storage.
import { z } from 'zod';

export const MAX_SECTIONS = 40;
export const MAX_SECTION_ITEMS = 20;
/** The most weeks that can be added in one step. */
export const MAX_ADDED_WEEKS = 20;
export const TITLE_MAX_LENGTH = 100;
/** The largest body that a text, upload, or document request may have. */
export const COURSE_BODY_MAX_BYTES = 128 * 1024;
/** The largest body that a change to the outline may have. */
export const OUTLINE_BODY_MAX_BYTES = 256 * 1024;
/** The largest outline that is stored. DynamoDB refuses an item over 400 KB. */
export const OUTLINE_MAX_BYTES = 350 * 1024;
/** The most courses whose weeks are counted in a list: the most a teacher can have. */
export const MAX_SUMMARIES = 20;

const plainText = z
  .string()
  .trim()
  // No control characters or halves of a character, which could not be shown or stored.
  .refine((text) => !/[\p{Cc}\p{Surrogate}]/u.test(text), 'This holds text that is not valid.')
  .refine((text) => [...text].length <= TITLE_MAX_LENGTH, 'This name is too long.');

export const titleSchema = plainText.refine((title) => title.length > 0, 'Write a name.');
export const topicSchema = plainText;
/** A calendar date with no time, such as "2026-12-23", or none. */
export const weekDateSchema = z.iso.date().nullable();
/** How often a class meets (docs/specs/012-week-cadence/data-model.md). */
export const EVERY = ['week', '2-weeks', 'month'] as const;
export const everySchema = z.enum(EVERY);
export type Every = z.infer<typeof everySchema>;

export const ITEM_KINDS = ['text', 'document'] as const;
export const FILE_TYPES = ['pdf', 'docx'] as const;

export const itemSchema = z.strictObject({
  id: z.guid(),
  kind: z.enum(ITEM_KINDS),
  title: z.string(),
  /** Documents only. */
  fileType: z.enum(FILE_TYPES).optional(),
  size: z.number().int().positive().optional(),
});

export const sectionSchema = z.strictObject({
  id: z.guid(),
  title: z.string(),
  topic: z.string(),
  date: weekDateSchema,
  open: z.boolean(),
  items: z.array(itemSchema).max(MAX_SECTION_ITEMS),
});

/**
 * An outline as it is stored. One saved before weeks could be opened lacks the newer fields,
 * and then every section is open, because students could already see it.
 */
export const storedOutlineSchema = z.object({
  version: z.number().int().min(1),
  thisWeek: z.guid().nullable().default(null),
  syllabusOpen: z.boolean().default(false),
  every: everySchema.default('week'),
  sections: z.array(
    sectionSchema.extend({
      topic: z.string().default(''),
      date: weekDateSchema.default(null),
      open: z.boolean().default(true),
    }),
  ),
});

const once = (all: { id: string }[]) => new Set(all.map((one) => one.id)).size === all.length;

/**
 * What a change to a course sends: every section and item that is to remain, in order. It
 * names items by ID and title only, so it cannot create one or change what it is. Every field
 * is required, so an old page cannot open or close a week by leaving one out. The one exception
 * is how often the class meets: left out, the stored one is kept, as only adding weeks sends it.
 */
export const saveCourseSchema = z
  .strictObject({
    version: z.number().int().min(0),
    thisWeek: z.guid().nullable(),
    syllabusOpen: z.boolean(),
    every: everySchema.optional(),
    sections: z
      .array(
        z.strictObject({
          id: z.guid(),
          title: titleSchema,
          topic: topicSchema,
          date: weekDateSchema,
          open: z.boolean(),
          items: z
            .array(z.strictObject({ id: z.guid(), title: titleSchema }))
            .max(MAX_SECTION_ITEMS)
            .refine(once, 'Each item can be listed once.'),
        }),
      )
      .max(MAX_SECTIONS)
      .refine(once, 'Each section can be listed once.'),
  })
  .refine(
    ({ thisWeek, sections }) =>
      thisWeek === null || sections.some((one) => one.id === thisWeek && one.open),
    'This week must be an open week.',
  );

export const courseSchema = z.strictObject({
  className: z.string(),
  yearName: z.string(),
  mayEdit: z.boolean(),
  /** 0 until something is added. */
  version: z.number().int().min(0),
  /** Already worked out: the open week to show first, if any. */
  thisWeek: z.guid().nullable(),
  syllabusOpen: z.boolean(),
  /** Only while teaching. A reply without it, from before it existed, means every week. */
  every: everySchema.optional(),
  sections: z.array(sectionSchema).max(MAX_SECTIONS),
});

const namedWeekSchema = z.strictObject({ id: z.guid(), title: z.string(), topic: z.string() });

/** How far a course has come, for a list of them in Teach. */
export const weekSummarySchema = z.strictObject({
  sections: z.number().int().min(0),
  open: z.number().int().min(0),
  thisWeek: namedWeekSchema.nullable(),
  /** The first unopened week after this week. */
  next: namedWeekSchema.nullable(),
});

export const courseListSchema = z.strictObject({
  courses: z.array(
    z.strictObject({
      classId: z.string(),
      yearId: z.string(),
      className: z.string(),
      yearName: z.string(),
      mayEdit: z.boolean(),
      /** For Teach, when the list is short enough to read each course. */
      summary: weekSummarySchema.optional(),
    }),
  ),
});

export type Item = z.infer<typeof itemSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type SaveCourse = z.infer<typeof saveCourseSchema>;
export type Course = z.infer<typeof courseSchema>;
export type CourseSummary = z.infer<typeof courseListSchema>['courses'][number];
export type StoredOutline = z.infer<typeof storedOutlineSchema>;
export type WeekSummary = NonNullable<CourseSummary['summary']>;

// The rules of weeks. Each makes a new outline and leaves the one it was given as it was.

interface Weeks<One = { id: string; open: boolean }> {
  thisWeek: string | null;
  sections: One[];
}

/** The chosen week if it is open, or else the last open one, or else none. */
export function thisWeekOf({ thisWeek, sections }: Weeks): string | null {
  const open = sections.filter((one) => one.open);
  return (open.find((one) => one.id === thisWeek) ?? open.at(-1))?.id ?? null;
}

const withOpen = <T extends Weeks>(outline: T, id: string, open: boolean): T => ({
  ...outline,
  sections: outline.sections.map((one) => (one.id === id ? { ...one, open } : one)),
});

/** Opening a week also makes it this week. */
export function openWeek<T extends Weeks>(outline: T, id: string): T {
  return { ...withOpen(outline, id, true), thisWeek: id };
}

export function closeWeek<T extends Weeks>(outline: T, id: string): T {
  const thisWeek = outline.thisWeek === id ? null : outline.thisWeek;
  return { ...withOpen(outline, id, false), thisWeek };
}

/** Makes an open week this week. One that is not open cannot be. */
export function chooseWeek<T extends Weeks>(outline: T, id: string): T {
  return outline.sections.some((one) => one.id === id && one.open)
    ? { ...outline, thisWeek: id }
    : outline;
}

export function deleteWeek<T extends Weeks>(outline: T, id: string): T {
  return {
    ...outline,
    thisWeek: outline.thisWeek === id ? null : outline.thisWeek,
    sections: outline.sections.filter((one) => one.id !== id),
  };
}

/**
 * What someone who may only read is given: unopened weeks keep their name, topic, and date,
 * and lose their content. Everything that readers are served goes through here.
 */
export function forReaders<T extends Weeks<{ id: string; open: boolean; items: unknown[] }>>(
  outline: T,
): T {
  return {
    ...outline,
    sections: outline.sections.map((one) => (one.open ? one : { ...one, items: [] })),
  };
}

/** An item that the outline lists. With an outline made for readers, only in an open week. */
export function listedItem(outline: { sections: Section[] }, itemId: string): Item | undefined {
  return outline.sections.flatMap((one) => one.items).find((one) => one.id === itemId);
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Counted in UTC, where every day has 24 hours. */
const daysAfter = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * The date `steps` meetings after `date`. Monthly, it is the same weekday in the same place in
 * the month (the second Monday), or the month's last such weekday where it has no fifth.
 */
function stepFrom(date: string, every: Every, steps: number): string {
  if (every === 'week') return daysAfter(date, 7 * steps);
  if (every === '2-weeks') return daysAfter(date, 14 * steps);
  const start = new Date(`${date}T00:00:00Z`);
  const place = Math.ceil(start.getUTCDate() / 7);
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + steps;
  const firstDay = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const lastDate = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  let day = 1 + ((start.getUTCDay() - firstDay + 7) % 7) + 7 * (place - 1);
  if (day > lastDate) day -= 7;
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

/** The date to offer for the next week: one step after the last week that has one. */
export function nextWeekDate(sections: Section[], every: Every = 'week'): string | null {
  const last = sections.findLast((one) => one.date !== null)?.date;
  return last ? stepFrom(last, every, 1) : null;
}

/** New weeks to put after the others: numbered on from the highest, empty, and not open. */
export function addedWeeks(
  sections: Section[],
  wanted: { count: number; from: string | null; ids: readonly string[]; every?: Every },
): Section[] {
  const { count, from, ids, every = 'week' } = wanted;
  const numbers = sections.map((one) => Number(/^Week (\d{1,4})$/.exec(one.title)?.[1] ?? 0));
  const highest = Math.max(0, ...numbers);
  return ids.slice(0, count).map((id, place) => ({
    id,
    title: `Week ${highest + place + 1}`,
    topic: '',
    date: from === null ? null : stepFrom(from, every, place),
    open: false,
    items: [],
  }));
}
