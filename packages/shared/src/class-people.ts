// The people of a built class (docs/specs/024-class-builder/contracts/api.md, "People of a
// Class"). Used by both the API and, later, the web app (constitution IX.2).
import { z } from 'zod';
import { MAX_CLASS_PEOPLE } from './access.ts';
import { attachAsSchema } from './offerings.ts';
import { roleSchema, statusSchema } from './people.ts';

const version = z.number().int().positive();

/** The largest body that confirming a copy may send. */
export const COPY_BODY_MAX_BYTES = 16 * 1024;

/** What adding a person to a class, or changing how they are in it, sends. */
export const setMemberSchema = z.strictObject({ version, as: attachAsSchema });
export const removeMemberSchema = z.strictObject({ version });

const person = {
  userId: z.string(),
  /** Null until the person has given one. */
  name: z.string().nullable(),
  email: z.string(),
  as: attachAsSchema,
};

export const classPersonSchema = z.strictObject(person);

export const classPeopleSchema = z.strictObject({
  people: z.array(
    z.strictObject({
      ...person,
      status: statusSchema,
      roles: z.array(roleSchema),
      version: z.number().int(),
    }),
  ),
});

/** Why a person is not copied into a class. */
export const LEFT_OUT_REASONS = [
  'not_approved',
  'role_lost',
  'too_many_classes',
  'class_full',
] as const;

const leftOut = z.array(z.strictObject({ ...person, reason: z.enum(LEFT_OUT_REASONS) }));

export const copyQuerySchema = z.strictObject({ from: z.guid() });

export const copyPreviewSchema = z.strictObject({
  add: z.array(classPersonSchema),
  already: z.array(classPersonSchema),
  leftOut,
});

/** Only the people who were shown are sent, so that nobody else is added. */
export const copySchema = z.strictObject({
  from: z.guid(),
  userIds: z
    .array(z.guid())
    .max(MAX_CLASS_PEOPLE)
    .refine((all) => new Set(all).size === all.length, 'Each person can be listed once.'),
});

export const copyResultSchema = z.strictObject({
  added: z.array(classPersonSchema),
  leftOut,
});

export type ClassPerson = z.infer<typeof classPersonSchema>;
export type ClassPeople = z.infer<typeof classPeopleSchema>;
export type LeftOutReason = (typeof LEFT_OUT_REASONS)[number];
export type CopyPreview = z.infer<typeof copyPreviewSchema>;
export type CopyResult = z.infer<typeof copyResultSchema>;
