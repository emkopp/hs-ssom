// Who may do what (specs/004-roles-and-admin/contracts/access.md). Every role and status is
// listed, so a change to the rules cannot pass unnoticed.
import { abilitiesOf, ABILITIES, ROLES, STATUSES, type Ability, type Role } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

const TABLE: Record<Role, Ability[]> = {
  guest: ['notes.own'],
  student: ['notes.own', 'placement.own', 'courses.view'],
  teacher: ['notes.own', 'placement.own', 'courses.view', 'courses.teach'],
  administrator: [
    'notes.own',
    'placement.own',
    'courses.view',
    'courses.teach',
    'admin.view',
    'admin.change',
  ],
  support: ['notes.own', 'placement.own', 'courses.view', 'admin.view', 'support.impersonate'],
};

describe('abilities', () => {
  it('knows the five roles and five statuses', () => {
    expect([...ROLES].sort()).toEqual(
      ['administrator', 'guest', 'student', 'support', 'teacher'].sort(),
    );
    expect([...STATUSES]).toEqual(['new', 'waiting', 'approved', 'declined', 'suspended']);
  });

  it.each(Object.entries(TABLE))('gives an approved %s exactly its row', (role, abilities) => {
    const result = abilitiesOf({ status: 'approved', roles: [role as Role] });
    expect([...result].sort()).toEqual([...abilities].sort());
  });

  it('adds the abilities of several roles together', () => {
    const result = abilitiesOf({ status: 'approved', roles: ['administrator', 'support'] });
    expect([...result].sort()).toEqual([...ABILITIES].sort());
  });

  it.each(STATUSES.filter((status) => status !== 'approved'))(
    'gives nothing while %s, whatever the roles',
    (status) => {
      expect(abilitiesOf({ status, roles: [...ROLES] })).toEqual([]);
    },
  );

  it('gives nothing without a record', () => {
    expect(abilitiesOf(undefined)).toEqual([]);
  });
});
