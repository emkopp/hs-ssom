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

/** The largest body the people and admin routes accept. */
export const PEOPLE_BODY_MAX_BYTES = 4 * 1024;
export const QUEUE_PAGE_SIZE = 25;

/**
 * A Cognito account ID. "guid" checks the shape only: Cognito's IDs often do not follow the
 * version and variant digits that "uuid" requires.
 */
export const userIdSchema = z.guid();

export const setNameSchema = z.strictObject({ name: personNameSchema });

export const queueQuerySchema = z.strictObject({ cursor: z.string().min(1).max(512).optional() });

export const queueSchema = z.strictObject({
  people: z.array(
    z.strictObject({
      userId: z.string(),
      name: z.string(),
      email: z.string(),
      queuedAt: z.string(),
      version: z.number().int(),
    }),
  ),
  nextCursor: z.string().nullable(),
});

const version = z.number().int().positive();

export const decisionSchema = z.discriminatedUnion('decision', [
  z.strictObject({ version, decision: z.literal('approve'), role: roleSchema }),
  z.strictObject({ version, decision: z.literal('decline') }),
]);

export const decisionResultSchema = z.strictObject({
  userId: z.string(),
  status: statusSchema,
  roles: z.array(roleSchema),
  version: z.number().int(),
});

export const MEMBER_PAGE_SIZE = 25;

/** Either one exact address, or the people with a status, optionally of one role. */
export const memberQuerySchema = z.union([
  z.strictObject({ email: z.string().trim().min(3).max(254) }),
  z.strictObject({
    status: statusSchema.default('approved'),
    role: roleSchema.optional(),
    cursor: z.string().min(1).max(1024).optional(),
  }),
]);

const memberFields = {
  userId: z.string(),
  /** Null until the person has given one. */
  name: z.string().nullable(),
  email: z.string(),
  status: statusSchema,
  roles: z.array(roleSchema),
  version: z.number().int(),
};

export const memberListSchema = z.strictObject({
  people: z.array(z.strictObject(memberFields)),
  nextCursor: z.string().nullable(),
});

export const CHANGE_ACTIONS = [
  'approve',
  'decline',
  'roles',
  'suspend',
  'restore',
  'make-administrator',
] as const;

const standing = z.strictObject({ status: statusSchema, roles: z.array(roleSchema) });

export const personDetailSchema = z.strictObject({
  ...memberFields,
  createdAt: z.string(),
  /** Newest first. */
  changes: z.array(
    z.strictObject({
      at: z.string(),
      action: z.enum(CHANGE_ACTIONS),
      /** Who made it. Null for the owner's own command. */
      by: z.string().nullable(),
      before: standing,
      after: standing,
    }),
  ),
});

export const setRolesSchema = z.strictObject({
  version,
  roles: z
    .array(roleSchema)
    .min(1)
    .refine((roles) => new Set(roles).size === roles.length, 'Each role can be given once.'),
});

export const setStatusSchema = z.strictObject({
  version,
  status: z.enum(['approved', 'suspended']),
});

export type MemberList = z.infer<typeof memberListSchema>;
export type Member = MemberList['people'][number];
export type PersonDetail = z.infer<typeof personDetailSchema>;
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];
export type Queue = z.infer<typeof queueSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Placement = z.infer<typeof placementSchema>;
export type Me = z.infer<typeof meSchema>;
