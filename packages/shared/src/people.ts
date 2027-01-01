// Shapes about people, used by both the API and the web app (constitution IX.2). Rules
// follow docs/specs/004-roles-and-admin/data-model.md "Person".
import { z } from 'zod';
import { ABILITIES, MAX_PLACEMENTS, ROLES, STATUSES } from './access.ts';
import { attachAsSchema } from './offerings.ts';
import { profileLinksSchema } from './profile-links.ts';
import { pictureSchema } from './profile-picture.ts';

export const NAME_MAX_LENGTH = 100;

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

/** A running support session: either one member or one role, and when it ends. */
export const supportSessionSchema = z.strictObject({
  userId: z.string().nullable(),
  /** The member's name, or address while there is none. Null for a role view. */
  name: z.string().nullable(),
  role: roleSchema.nullable(),
  expiresAt: z.string(),
});

/** What a signed-in person learns about their own account. */
export const meSchema = z.strictObject({
  name: z.string().nullable(),
  /** "none": the account has no record, so it has no abilities. */
  status: z.enum([...STATUSES, 'none']),
  roles: z.array(roleSchema),
  abilities: z.array(z.enum(ABILITIES)),
  placements: z
    .array(placementSchema.extend({ className: z.string(), yearName: z.string() }))
    .max(MAX_PLACEMENTS),
  /** Left out when there is none: pages loaded before refuse an unknown field. */
  picture: pictureSchema.optional(),
  /** Present only during a support session. The rest is then what the session views. */
  session: supportSessionSchema.optional(),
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
    classId: z.guid().optional(),
    yearId: z.guid().optional(),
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
  'placements',
  'make-administrator',
  'impersonate-start',
  'impersonate-end',
  'view-start',
  'view-end',
  'joined-with-provider',
  'link-provider',
  'completion-add',
  'completion-remove',
  'picture-remove',
  'link-remove',
  'class-add',
  'class-remove',
] as const;

const standing = z.strictObject({
  status: statusSchema,
  roles: z.array(roleSchema),
  /** Absent from records made before there were placements. */
  placements: z.array(placementSchema).optional(),
});

// Completions (docs/specs/023-account-and-navigation): a note that a person completed a class,
// or one semester of it. It is not the school's record, and nothing on the site depends on it.

export const COMPLETIONS_MAX = 100;
export const SEMESTER_MAX_LENGTH = 40;

export const semesterSchema = z
  .string()
  .trim()
  .refine((text) => !/[\p{Cc}\p{Surrogate}]/u.test(text))
  .refine((text) => text.length > 0 && [...text].length <= SEMESTER_MAX_LENGTH);

/** The latest date that is "today" anywhere on earth: the service's limit for a completion. */
export const latestDateOnEarth = (now: Date): string =>
  new Date(now.getTime() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * A real day, "YYYY-MM-DD", that has begun somewhere. The page also refuses one that is after
 * today by its own calendar, which the service does not know.
 */
export const completionDateSchema = z.iso
  .date()
  .refine((date) => date <= latestDateOnEarth(new Date()), 'The date cannot be after today.');

/** One completion, as the person and staff see it. The names are those it was recorded with. */
export const completionSchema = z.strictObject({
  id: z.string(),
  className: z.string(),
  yearName: z.string(),
  date: z.string(),
  semester: z.string().optional(),
});

const completionList = z.array(completionSchema).max(COMPLETIONS_MAX);

/** What a person reads about their own completions, newest first. */
export const completionsSchema = z.strictObject({ completions: completionList });

export const personDetailSchema = z.strictObject({
  ...memberFields,
  placements: z.array(placementSchema),
  createdAt: z.string(),
  /** Newest first. Left out when there are none: pages loaded before refuse an unknown field. */
  completions: completionList.optional(),
  /** Left out when there is none. */
  picture: pictureSchema.optional(),
  /**
   * Only links that are not private, and left out when there are none to show. Private links
   * and no links give the same answer.
   */
  links: profileLinksSchema.optional(),
  /** Newest first. */
  changes: z.array(
    z.strictObject({
      at: z.string(),
      action: z.enum(CHANGE_ACTIONS),
      /** Who made it. Null for the owner's own command. */
      by: z.string().nullable(),
      before: standing,
      after: standing,
      /** The class that was added or removed, named when read. */
      class: z.strictObject({ name: z.string(), as: attachAsSchema }).optional(),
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

export const completionIdSchema = z.guid();

/** What recording a completion sends. The person's ID is in the address. */
export const addCompletionSchema = z.strictObject({
  version,
  classId: z.guid(),
  yearId: z.guid(),
  date: completionDateSchema,
  semester: semesterSchema.optional(),
});

export const removeCompletionSchema = z.strictObject({ version });

export const setStatusSchema = z.strictObject({
  version,
  status: z.enum(['approved', 'suspended']),
});

export type MemberList = z.infer<typeof memberListSchema>;
export type Member = MemberList['people'][number];
export type PersonDetail = z.infer<typeof personDetailSchema>;
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];
export type Completion = z.infer<typeof completionSchema>;
export type Queue = z.infer<typeof queueSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Placement = z.infer<typeof placementSchema>;
export type Me = z.infer<typeof meSchema>;

export const setPlacementsSchema = z.strictObject({
  version,
  placements: z
    .array(placementSchema)
    .max(MAX_PLACEMENTS)
    .refine(
      (all) => new Set(all.map((one) => `${one.classId} ${one.yearId}`)).size === all.length,
      'Each placement can be given once.',
    ),
});

/** The lists that a class is built from. A "class" entry is a program, on screen. */
export const LIST_KINDS = ['class', 'year', 'term', 'group'] as const;
export const entryIdSchema = z.guid();

const order = z.number().int().min(0).max(999);

/** What saving a class sends: the whole entry, apart from its ID. */
export const saveClassSchema = z.strictObject({
  name: personNameSchema,
  retired: z.boolean(),
  /** Left out, the stored one is kept. */
  order: order.optional(),
});
export const saveYearSchema = saveClassSchema.extend({ order });
/** Terms and groups are saved as year levels are. */
export const saveTermSchema = saveYearSchema;
export const saveGroupSchema = saveYearSchema;

// "deleting" is there only while a delete is under way or was not finished. Pages loaded before
// it existed refuse a reply with it, so it is left out otherwise.
const listed = { id: z.string(), deleting: z.literal(true).optional() };
export const classSchema = saveClassSchema.extend(listed);
export const yearSchema = saveYearSchema.extend(listed);
export const classListSchema = z.strictObject({ items: z.array(classSchema) });
export const yearListSchema = z.strictObject({ items: z.array(yearSchema) });
export const termSchema = yearSchema;
export const groupSchema = yearSchema;
export const termListSchema = yearListSchema;
export const groupListSchema = yearListSchema;

const amount = z.number().int().min(0);

/** What deleting a class or year level would lose (docs/specs/013-class-cleanup). */
export const materialSchema = z.strictObject({
  people: amount,
  weeks: amount,
  texts: amount,
  files: amount,
  /** Sent back with the delete, which is refused if anything has changed since. */
  state: z.string(),
  deleting: z.boolean(),
});
export const deleteEntryQuerySchema = z.strictObject({
  state: z.string().regex(/^[0-9a-f]{32}$/),
});
/** Not done: it is going well, but the same request must be sent again to go on. */
export const deleteResultSchema = z.strictObject({ done: z.boolean() });

export type Material = z.infer<typeof materialSchema>;
export type DeleteResult = z.infer<typeof deleteResultSchema>;
export type ListKind = (typeof LIST_KINDS)[number];
/** The lists that old courses are made of. Deleting one of these removes its courses. */
export type CourseListKind = Extract<ListKind, 'class' | 'year'>;
/** An entry of any list. A program has a place in the order only once one was given. */
export type ListEntry = z.infer<typeof classSchema> & { order?: number | undefined };

export const userIdTargetSchema = z.strictObject({ userId: userIdSchema });

/** Whom to view as: one member or one role, never both. */
export const startSessionSchema = z.union([
  userIdTargetSchema,
  z.strictObject({ role: roleSchema }),
]);

export type SupportSessionView = z.infer<typeof supportSessionSchema>;
export type SessionTarget = z.infer<typeof startSessionSchema>;
