// Who may do what (docs/specs/004-roles-and-admin/contracts/access.md). Every role and status is
// listed, so a change to the rules cannot pass unnoticed.
import { abilitiesOf, ABILITIES, ROLES, STATUSES, type Ability, type Role } from '@hs-ssom/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replaces the switch that hides notes, so that both of its states are tested (spec 011).
const notes = vi.hoisted(() => ({ shown: false }));
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({
  get NOTES_SHOWN() {
    return notes.shown;
  },
}));

const TABLE: Record<Role, Ability[]> = {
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

it('knows the five roles and five statuses', () => {
  expect([...ROLES].sort()).toEqual(
    ['administrator', 'guest', 'student', 'support', 'teacher'].sort(),
  );
  expect([...STATUSES]).toEqual(['new', 'waiting', 'approved', 'declined', 'suspended']);
});

describe.each([
  ['hidden', false],
  ['shown', true],
])('abilities while notes are %s', (_, shown) => {
  beforeEach(() => {
    notes.shown = shown;
  });
  /** What is left of a row: everything, or everything but notes. */
  const now = (abilities: readonly Ability[]) =>
    abilities.filter((ability) => shown || ability !== 'notes.own').sort();

  it.each(Object.entries(TABLE))('gives an approved %s exactly its row', (role, abilities) => {
    const result = abilitiesOf({ status: 'approved', roles: [role as Role] });
    expect([...result].sort()).toEqual(now(abilities));
  });

  it('adds the abilities of several roles together', () => {
    const result = abilitiesOf({ status: 'approved', roles: ['administrator', 'support'] });
    expect([...result].sort()).toEqual(now(ABILITIES));
  });

  it.each(STATUSES.filter((status) => status !== 'approved'))(
    'gives nothing while %s, whatever the roles',
    (status) => {
      expect(abilitiesOf({ status, roles: [...ROLES] })).toEqual([]);
    },
  );

  it('never lets an administrator view the site as someone else', () => {
    const result = abilitiesOf({ status: 'approved', roles: ['administrator'] });
    expect(result).toContain('architecture.view');
    expect(result).not.toContain('support.impersonate');
  });

  it('gives nothing without a record', () => {
    expect(abilitiesOf(undefined)).toEqual([]);
  });
});
