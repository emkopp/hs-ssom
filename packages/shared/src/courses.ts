// Courses, used by both the API and the web app (specs/005-course-management/data-model.md).
import { z } from 'zod';

export const MAX_SECTIONS = 25;
export const MAX_SECTION_ITEMS = 20;
export const TITLE_MAX_LENGTH = 100;
/** The largest body a change to a course accepts: a full outline is well under this. */
export const COURSE_BODY_MAX_BYTES = 128 * 1024;

export const titleSchema = z
  .string()
  .trim()
  // No control characters or halves of a character, which could not be shown or stored.
  .refine((title) => !/[\p{Cc}\p{Surrogate}]/u.test(title), 'This holds text that is not valid.')
  .refine((title) => title.length > 0, 'Write a name.')
  .refine((title) => [...title].length <= TITLE_MAX_LENGTH, 'This name is too long.');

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
  items: z.array(itemSchema).max(MAX_SECTION_ITEMS),
});

const once = (all: { id: string }[]) => new Set(all.map((one) => one.id)).size === all.length;

/**
 * What a change to a course sends: every section and item that is to remain, in order. It
 * names items by ID and title only, so it cannot create one or change what it is.
 */
export const saveCourseSchema = z.strictObject({
  version: z.number().int().min(0),
  sections: z
    .array(
      z.strictObject({
        id: z.guid(),
        title: titleSchema,
        items: z
          .array(z.strictObject({ id: z.guid(), title: titleSchema }))
          .max(MAX_SECTION_ITEMS)
          .refine(once, 'Each item can be listed once.'),
      }),
    )
    .max(MAX_SECTIONS)
    .refine(once, 'Each section can be listed once.'),
});

export const courseSchema = z.strictObject({
  className: z.string(),
  yearName: z.string(),
  mayEdit: z.boolean(),
  /** 0 until something is added. */
  version: z.number().int().min(0),
  sections: z.array(sectionSchema).max(MAX_SECTIONS),
});

export const courseListSchema = z.strictObject({
  courses: z.array(
    z.strictObject({
      classId: z.string(),
      yearId: z.string(),
      className: z.string(),
      yearName: z.string(),
      mayEdit: z.boolean(),
    }),
  ),
});

export type Item = z.infer<typeof itemSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type SaveCourse = z.infer<typeof saveCourseSchema>;
export type Course = z.infer<typeof courseSchema>;
export type CourseSummary = z.infer<typeof courseListSchema>['courses'][number];
