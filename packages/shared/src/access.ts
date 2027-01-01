// Who may do what (docs/specs/004-roles-and-admin/contracts/access.md). The API decides with
// this, and the web app uses it only to choose what to show. What a role allows changes
// only through a release (FR-010).
import { NOTES_SHOWN } from './notes-shown.ts';

export const ROLES = ['guest', 'student', 'teacher', 'administrator', 'support'] as const;
export const STATUSES = ['new', 'waiting', 'approved', 'declined', 'suspended'] as const;
export const ABILITIES = [
  'notes.own',
  // The short learning sites apart from courses, open to every approved person (spec 016).
  'fasttracks.view',
  'placement.own',
  'courses.view',
  // Offers the Teach pages. Who may change a course is decided for each one (courseAccess).
  'courses.teach',
  'admin.view',
  'admin.change',
  'support.impersonate',
  // The page that shows how the site is built, for learning (spec 016).
  'architecture.view',
] as const;

export type Role = (typeof ROLES)[number];
export type Status = (typeof STATUSES)[number];
export type Ability = (typeof ABILITIES)[number];

// Says what each role has when notes are shown. abilitiesOf leaves notes out while they are not.
const BY_ROLE: Record<Role, readonly Ability[]> = {
  guest: ['notes.own', 'fasttracks.view'],
  student: ['notes.own', 'fasttracks.view', 'placement.own', 'courses.view'],
  teacher: ['notes.own', 'fasttracks.view', 'placement.own', 'courses.view', 'courses.teach'],
  administrator: [
    'notes.own',
    'fasttracks.view',
    'placement.own',
    'courses.view',
    'courses.teach',
    'admin.view',
    'admin.change',
    'architecture.view',
  ],
  support: [
    'notes.own',
    'fasttracks.view',
    'placement.own',
    'courses.view',
    'admin.view',
    'support.impersonate',
    'architecture.view',
  ],
};

/** Everything any of the roles allows, and only for an approved person. */
export function abilitiesOf(
  person: { status: Status; roles: readonly Role[] } | undefined,
): Ability[] {
  if (person?.status !== 'approved') return [];
  const granted = new Set(person.roles.flatMap((role) => BY_ROLE[role] ?? []));
  return ABILITIES.filter(
    (ability) => granted.has(ability) && (NOTES_SHOWN || ability !== 'notes.own'),
  );
}

export type CourseAccess = 'edit' | 'read' | null;

/**
 * What a person may do with the course of one class and year
 * (docs/specs/005-course-management/contracts/access.md). With several roles, the most wins.
 */
export function courseAccess(
  person:
    | {
        status: Status;
        roles: readonly Role[];
        placements: readonly { classId: string; yearId: string }[];
      }
    | undefined,
  classId: string,
  yearId: string,
): CourseAccess {
  if (person?.status !== 'approved') return null;
  const { roles } = person;
  const placed = person.placements.some((one) => one.classId === classId && one.yearId === yearId);
  if (roles.includes('administrator') || (placed && roles.includes('teacher'))) return 'edit';
  if (roles.includes('support') || (placed && roles.includes('student'))) return 'read';
  return null;
}

/**
 * What a person may do with a built class (docs/specs/024-class-builder/research.md R5).
 * "edit" changes its material, "view" sees what teachers see and changes nothing, and "read"
 * sees what students see.
 */
export type ClassAccess = 'edit' | 'view' | 'read' | null;

/**
 * "as" is how the person is attached to this class, or nothing. An attachment counts only while
 * the person holds its role and is approved. With several, the most wins, except that one
 * attached as a student cannot change it, whatever other roles that person has, apart from
 * administrator.
 */
export function classAccess(
  person: { status: Status; roles: readonly Role[] } | undefined,
  as: 'teacher' | 'student' | undefined,
  closed: boolean,
): ClassAccess {
  if (person?.status !== 'approved') return null;
  const { roles } = person;
  if (roles.includes('administrator')) return 'edit';
  const attached = as !== undefined && roles.includes(as) ? as : undefined;
  if (attached === 'teacher') return closed ? 'view' : 'edit';
  return attached === 'student' || roles.includes('support') ? 'read' : null;
}

/** The most classes one person can be in, and the most people one class can have. */
export const MAX_CLASSES_PER_PERSON = 40;
export const MAX_CLASS_PEOPLE = 200;

export const MAX_PLACEMENTS = 20;

/** How many class and year placements the roles allow. */
export function placementLimit(roles: readonly Role[]): number {
  if (roles.includes('teacher')) return MAX_PLACEMENTS;
  return roles.includes('student') ? 1 : 0;
}

/** Whether the roles make a person staff: an administrator or support, whatever else they are. */
export function isStaff(roles: readonly Role[]): boolean {
  return roles.includes('administrator') || roles.includes('support');
}

/** Whom support may impersonate: members who are not staff. */
export function supportTarget(person: { status: Status; roles: readonly Role[] }): boolean {
  return (person.status === 'approved' || person.status === 'suspended') && !isStaff(person.roles);
}

export const SUPPORT_SESSION_MINUTES = 30;
