// Built classes, used by both the API and the web app (docs/specs/024-class-builder/contracts/
// api.md, constitution IX.2). A built class is an "offering" in code, so that it is never
// confused with a program, which is still stored as a "class".
import { z } from 'zod';
import { courseSchema, titleSchema, weekSummarySchema } from './courses.ts';

/** How many characters a class's description, and its notes, may have. */
export const CLASS_TEXT_MAX_LENGTH = 2000;
/** The largest body that saving a class may send. */
export const OFFERING_BODY_MAX_BYTES = 32 * 1024;
export const ATTACH_AS = ['teacher', 'student'] as const;
export const attachAsSchema = z.enum(ATTACH_AS);
export type AttachAs = z.infer<typeof attachAsSchema>;

/** Where the move of the old courses stands. Until "moved", classes that it made are hidden. */
export const MOVE_STATES = ['none', 'moving', 'moved'] as const;
export const moveStateSchema = z.enum(MOVE_STATES);
export type MoveState = z.infer<typeof moveStateSchema>;

/** Text of several lines: line breaks are allowed, other control characters are not. */
export const classTextSchema = z
  .string()
  // The same break, however the browser or system writes it.
  .transform((text) => text.replace(/\r\n?/g, '\n').trim())
  .refine((text) => !/[^\P{Cc}\n]|\p{Surrogate}/u.test(text), 'This holds text that is not valid.')
  .refine((text) => text.length > 0, 'Write something, or leave this out.')
  .refine(
    (text) => [...text].length <= CLASS_TEXT_MAX_LENGTH,
    `This can be at most ${CLASS_TEXT_MAX_LENGTH} characters.`,
  );

export const offeringIdSchema = z.guid();

const chosen = {
  programId: z.guid(),
  yearId: z.guid(),
  termId: z.guid(),
  groupId: z.guid().optional(),
};

/** What saving a class sends. Version 0 creates it. */
export const saveOfferingSchema = z.strictObject({
  ...chosen,
  title: titleSchema.optional(),
  description: classTextSchema.optional(),
  notes: classTextSchema.optional(),
  closed: z.boolean(),
  version: z.number().int().min(0),
});

export const offeringSchema = z.strictObject({
  id: z.guid(),
  ...chosen,
  title: z.string().optional(),
  description: z.string().optional(),
  /** Only for administrators, and, later, the class's teachers. */
  notes: z.string().optional(),
  closed: z.boolean(),
  version: z.number().int().positive(),
  /** Only while a delete is under way or was not finished. */
  deleting: z.literal(true).optional(),
});

export const offeringListSchema = z.strictObject({
  move: moveStateSchema,
  offerings: z.array(offeringSchema),
});

const classNames = {
  programName: z.string(),
  yearName: z.string(),
  termName: z.string(),
  groupName: z.string().optional(),
  title: z.string().optional(),
  closed: z.boolean(),
};

/** One of a person's classes, as administrators see it. */
export const personClassesSchema = z.strictObject({
  classes: z.array(z.strictObject({ id: z.guid(), as: attachAsSchema, ...classNames })),
});

/** The classes that a member may open (GET /api/classes). */
export const classListingSchema = z.strictObject({
  classes: z.array(
    z.strictObject({
      id: z.guid(),
      ...classNames,
      mayEdit: z.boolean(),
      /** For Teach, when the list is short enough to read each course. */
      summary: weekSummarySchema.optional(),
    }),
  ),
});

/** One class with its material: a course, with what only a class has. */
export const builtCourseSchema = courseSchema.extend({
  termName: z.string(),
  groupName: z.string().optional(),
  title: z.string().optional(),
  closed: z.boolean(),
  description: z.string().optional(),
  /** Only with a teaching view, and never in a support view. */
  notes: z.string().optional(),
});

export interface ClassNames {
  programName: string;
  yearName: string;
  termName: string;
  groupName?: string | undefined;
}

/** A class's line, as written everywhere: program, year level, term, and group if it has one. */
export const classLine = ({ programName, yearName, termName, groupName }: ClassNames) =>
  [programName, yearName, termName, ...(groupName === undefined ? [] : [groupName])].join(' · ');

export type PersonClasses = z.infer<typeof personClassesSchema>;
export type ClassListing = z.infer<typeof classListingSchema>;
export type BuiltCourse = z.infer<typeof builtCourseSchema>;
export type SaveOffering = z.infer<typeof saveOfferingSchema>;
export type Offering = z.infer<typeof offeringSchema>;
export type OfferingList = z.infer<typeof offeringListSchema>;
