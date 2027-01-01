// Every row of the access table for a built class (docs/specs/024-class-builder/research.md R5),
// open and closed, written out here so that the code under test is not the source of the
// answers.
import {
  classAccess,
  MAX_CLASS_PEOPLE,
  MAX_CLASSES_PER_PERSON,
  ROLES,
  STATUSES,
  type AttachAs,
  type ClassAccess,
  type Role,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

const person = (roles: Role[]) => ({ status: 'approved' as const, roles });

describe('classAccess', () => {
  it.each<[string, Role[], AttachAs | undefined, ClassAccess, ClassAccess]>([
    // Who, roles, attached as, in an open class, in a closed one.
    ['an administrator, not attached', ['administrator'], undefined, 'edit', 'edit'],
    ['an administrator attached as a student', ['administrator'], 'student', 'edit', 'edit'],
    ['a teacher attached as teacher', ['teacher'], 'teacher', 'edit', 'view'],
    ['support attached as teacher', ['support', 'teacher'], 'teacher', 'edit', 'view'],
    ['a student attached as student', ['student'], 'student', 'read', 'read'],
    ['a teacher attached as student', ['teacher', 'student'], 'student', 'read', 'read'],
    ['support, not attached', ['support'], undefined, 'read', 'read'],
    ['support attached as student', ['support', 'student'], 'student', 'read', 'read'],
    ['a teacher, not attached', ['teacher'], undefined, null, null],
    ['a student, not attached', ['student'], undefined, null, null],
    ['a guest', ['guest'], undefined, null, null],
    ['a teacher attachment without the role', ['student'], 'teacher', null, null],
    ['a student attachment without the role', ['teacher'], 'student', null, null],
    ['a guest with an attachment', ['guest'], 'student', null, null],
    ['support whose teacher role is gone', ['support'], 'teacher', 'read', 'read'],
  ])('%s', (_who, roles, as, open, closed) => {
    expect(classAccess(person(roles), as, false)).toBe(open);
    expect(classAccess(person(roles), as, true)).toBe(closed);
  });

  it.each(STATUSES.filter((status) => status !== 'approved'))(
    'gives nothing to someone who is %s, whatever they have',
    (status) => {
      for (const as of [undefined, 'teacher', 'student'] as const) {
        expect(classAccess({ status, roles: [...ROLES] }, as, false)).toBeNull();
      }
    },
  );

  it('gives nothing to someone unknown', () => {
    expect(classAccess(undefined, 'teacher', false)).toBeNull();
  });

  it('has the limits the owner set', () => {
    expect([MAX_CLASSES_PER_PERSON, MAX_CLASS_PEOPLE]).toEqual([40, 200]);
  });
});
