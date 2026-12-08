// Shapes about people, used by both the API and the web app (constitution IX.2). Rules
// follow specs/004-roles-and-admin/data-model.md "Person".
import { z } from 'zod';
import { ABILITIES, ROLES, STATUSES } from './access.ts';

export const NAME_MAX_LENGTH = 100;
export const MAX_PLACEMENTS = 20;

export const roleSchema = z.enum(ROLES);
export const statusSchema = z.enum(STATUSES);

export const personNameSchema = z
  .string()
  .trim()
  // No control characters or halves of a character, which could not be shown or stored.
  .refine((name) => !/[\p{Cc}\p{Surrogate}]/u.test(name), 'The name holds text that is not valid.')
  .refine((name) => name.length > 0, 'Write your name.')
  .refine(
    (name) => [...name].length <= NAME_MAX_LENGTH,
    `A name can be at most ${NAME_MAX_LENGTH} characters.`,
  );

export const placementSchema = z.strictObject({
  classId: z.string().min(1).max(64),
  yearId: z.string().min(1).max(64),
});

/** What a signed-in person learns about their own account. */
export const meSchema = z.strictObject({
  name: z.string().nullable(),
  /** "none": the account has no record, so it has no abilities. */
  status: z.enum([...STATUSES, 'none']),
  roles: z.array(roleSchema),
  abilities: z.array(z.enum(ABILITIES)),
  placements: z.array(placementSchema).max(MAX_PLACEMENTS),
});

export type Placement = z.infer<typeof placementSchema>;
export type Me = z.infer<typeof meSchema>;
