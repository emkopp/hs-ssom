// Shapes of the notes API, used by both the API and the web app (constitution IX.2). They
// match docs/specs/001-walking-skeleton/contracts/api.openapi.yaml, and the rules follow
// data-model.md.
import { z } from 'zod';

export const NOTE_TEXT_MAX_LENGTH = 500;
export const NOTES_PAGE_SIZE = 100;
export const NOTE_BODY_MAX_BYTES = 8 * 1024;
export const CURSOR_MAX_LENGTH = 200;

// A JavaScript string's "length" counts UTF-16 units, so many emoji count as 2. Spreading
// the string counts Unicode code points instead.
const codePoints = (text: string) => [...text].length;

// Half of such a 2-unit pair on its own is not valid Unicode and could not be stored
// unchanged.
const UNPAIRED_SURROGATE = /\p{Surrogate}/u;

/** Trimmed first, then 1 to 500 code points, so a simple emoji counts as 1. */
export const noteTextSchema = z
  .string()
  .trim()
  .refine((text) => !UNPAIRED_SURROGATE.test(text), 'The note holds text that is not valid.')
  .refine((text) => text.length > 0, 'Write something first.')
  .refine(
    (text) => codePoints(text) <= NOTE_TEXT_MAX_LENGTH,
    `A note can be at most ${NOTE_TEXT_MAX_LENGTH} characters.`,
  );

// "Strict" objects refuse unknown fields, such as an owner chosen by the client.
export const createNoteSchema = z.strictObject({ text: noteTextSchema });

/** UUIDv7: an ID that sorts by creation time. Also the ID in a note's path. */
export const noteIdSchema = z.uuidv7();

export const noteSchema = z.strictObject({
  id: noteIdSchema,
  text: z.string(),
  /** UTC only: offsets and missing zones are refused. */
  createdAt: z.iso.datetime(),
});

export const noteListSchema = z.strictObject({
  notes: z.array(noteSchema),
  nextCursor: z.string().nullable(),
});

// Query parameters arrive as text. Only plain digits are read as a number.
const limitSchema = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.int().min(1).max(NOTES_PAGE_SIZE));

export const listNotesQuerySchema = z.object({
  limit: limitSchema.default(NOTES_PAGE_SIZE),
  cursor: z.string().max(CURSOR_MAX_LENGTH).optional(),
});

/** The Idempotency-Key header: new for each submission, reused only to retry it. */
export const idempotencyKeySchema = z.uuid();

export type CreateNote = z.infer<typeof createNoteSchema>;
export type Note = z.infer<typeof noteSchema>;
export type NoteList = z.infer<typeof noteListSchema>;
export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;
