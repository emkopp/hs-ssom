// Who may read or edit a course (docs/specs/005-course-management/contracts/access.md). Every
// role and status is covered, placed there and not.
import { abilitiesOf, courseAccess, ROLES, STATUSES, type Role } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const OTHER = '019a0000-0000-4000-8000-00000000000e';
const here = [{ classId: CLASS, yearId: YEAR }];

const TABLE: [Role, 'edit' | 'read' | null, 'edit' | 'read' | null][] = [
  ['administrator', 'edit', 'edit'],
  ['teacher', 'edit', null],
  ['student', 'read', null],
  ['support', 'read', 'read'],
  ['guest', null, null],
];

const access = (roles: Role[], placements = here, status: (typeof STATUSES)[number] = 'approved') =>
  courseAccess({ status, roles, placements }, CLASS, YEAR);

describe('courseAccess', () => {
  it.each(TABLE)('%s: %s when placed there, %s otherwise', (role, placed, elsewhere) => {
    expect(access([role])).toBe(placed);
    expect(access([role], [])).toBe(elsewhere);
  });

  it('needs the class and the year to match in one placement', () => {
    const apart = [
      { classId: CLASS, yearId: OTHER },
      { classId: OTHER, yearId: YEAR },
    ];
    expect(access(['teacher'], apart)).toBeNull();
  });

  it('gives the most that any role allows', () => {
    expect(access(['student', 'teacher'])).toBe('edit');
    expect(access(['support', 'teacher'])).toBe('edit');
    expect(access(['support', 'teacher'], [])).toBe('read');
  });

  it.each(STATUSES.filter((status) => status !== 'approved'))(
    'gives nothing while %s',
    (status) => {
      expect(access([...ROLES], here, status)).toBeNull();
    },
  );

  it('gives nothing without a record', () => {
    expect(courseAccess(undefined, CLASS, YEAR)).toBeNull();
  });

  it('offers courses to everyone who can have one, and not to guests', () => {
    for (const role of ROLES) {
      const abilities = abilitiesOf({ status: 'approved', roles: [role] });
      expect(abilities.includes('courses.view'), role).toBe(role !== 'guest');
    }
  });

  it('offers Teach to teachers and administrators only', () => {
    const offered = ROLES.filter((role) =>
      abilitiesOf({ status: 'approved', roles: [role] }).includes('courses.teach'),
    );
    expect(offered).toEqual(['teacher', 'administrator']);
  });
});
