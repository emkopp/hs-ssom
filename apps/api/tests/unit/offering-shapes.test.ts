// The shapes of built classes and what they add to today's replies
// (docs/specs/024-class-builder/contracts/api.md).
import {
  CHANGE_ACTIONS,
  CLASS_TEXT_MAX_LENGTH,
  classLine,
  classListSchema,
  errorCodeSchema,
  offeringListSchema,
  offeringSchema,
  personDetailSchema,
  saveClassSchema,
  saveOfferingSchema,
  saveTermSchema,
  yearListSchema,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

const ID = '019a0000-0000-4000-8000-00000000000a';
const least = { programId: ID, yearId: ID, termId: ID, closed: false, version: 0 };
const accepts = (over: object) => saveOfferingSchema.safeParse({ ...least, ...over }).success;

describe('saving a class', () => {
  it('needs a program, a year level, and a term, and no more', () => {
    expect(accepts({})).toBe(true);
    for (const field of ['programId', 'yearId', 'termId', 'closed', 'version']) {
      const without: Record<string, unknown> = { ...least };
      delete without[field];
      expect(saveOfferingSchema.safeParse(without).success, field).toBe(false);
    }
    expect(accepts({ groupId: ID, title: 'T', description: 'D', notes: 'N' })).toBe(true);
    expect(accepts({ groupId: 'abc' })).toBe(false);
    expect(accepts({ version: -1 })).toBe(false);
    // Never sent: the server decides these.
    expect(accepts({ deleting: true })).toBe(false);
    expect(accepts({ from: { classId: ID, yearId: ID } })).toBe(false);
  });

  it('takes a title of one line of at most 100 characters', () => {
    expect(accepts({ title: 'x'.repeat(100) })).toBe(true);
    expect(accepts({ title: 'x'.repeat(101) })).toBe(false);
    expect(accepts({ title: 'one\ntwo' })).toBe(false);
    expect(accepts({ title: ' ' })).toBe(false);
  });

  it.each(['description', 'notes'])('keeps the line breaks of a %s, and nothing else', (field) => {
    const parsed = saveOfferingSchema.parse({ ...least, [field]: '  one\r\ntwo\rthree\n\nfour  ' });
    expect(parsed).toMatchObject({ [field]: 'one\ntwo\nthree\n\nfour' });
    expect(accepts({ [field]: 'one\ttwo' })).toBe(false);
    expect(accepts({ [field]: 'nul\u0000' })).toBe(false);
    expect(accepts({ [field]: 'half \ud800' })).toBe(false);
    expect(accepts({ [field]: ' \n ' })).toBe(false);
    // Counted as characters, not as the halves that some are made of.
    expect(accepts({ [field]: '😀'.repeat(CLASS_TEXT_MAX_LENGTH) })).toBe(true);
    expect(accepts({ [field]: 'x'.repeat(CLASS_TEXT_MAX_LENGTH + 1) })).toBe(false);
  });

  it('is answered with no field that was left out', () => {
    const answer = { id: ID, programId: ID, yearId: ID, termId: ID, closed: true, version: 1 };
    expect(offeringSchema.parse(answer)).toEqual(answer);
    expect(offeringSchema.safeParse({ ...answer, notes: null }).success).toBe(false);
    expect(offeringListSchema.safeParse({ move: 'none', offerings: [answer] }).success).toBe(true);
    expect(offeringListSchema.safeParse({ move: 'later', offerings: [] }).success).toBe(false);
  });
});

describe('the lists', () => {
  it('gives a program a place in the order only if one is sent', () => {
    expect(saveClassSchema.parse({ name: 'AA', retired: false })).not.toHaveProperty('order');
    expect(saveClassSchema.parse({ name: 'AA', retired: false, order: 2 }).order).toBe(2);
    expect(saveTermSchema.safeParse({ name: 'Fall 2027', retired: false }).success).toBe(false);
  });

  it('still parses the replies of before', () => {
    const items = [{ id: ID, name: 'AA', retired: false }];
    expect(classListSchema.parse({ items })).toEqual({ items });
    const years = [{ id: ID, name: 'One', retired: false, order: 1, deleting: true }];
    expect(yearListSchema.parse({ items: years })).toEqual({ items: years });
  });
});

describe('a person’s history', () => {
  const standing = { status: 'approved', roles: ['student'], placements: [] };
  const detail = (change: object) => ({
    userId: ID,
    name: 'Ada',
    email: 'ada@example.com',
    status: 'approved',
    roles: ['student'],
    version: 1,
    placements: [],
    createdAt: '2026-12-08T12:00:00.000Z',
    changes: [
      {
        at: '2026-12-08T12:00:00.000Z',
        action: 'roles',
        by: null,
        before: standing,
        after: standing,
        ...change,
      },
    ],
  });

  it('parses as before, and with a class', () => {
    expect(personDetailSchema.safeParse(detail({})).success).toBe(true);
    const named = detail({ action: 'class-add', class: { name: 'AA · One', as: 'student' } });
    expect(personDetailSchema.safeParse(named).success).toBe(true);
    const odd = detail({ action: 'class-add', class: { name: 'AA', as: 'guest' } });
    expect(personDetailSchema.safeParse(odd).success).toBe(false);
    expect(CHANGE_ACTIONS).toContain('class-remove');
  });

  it('knows the new refusals', () => {
    for (const code of [
      'in_use',
      'not_closed',
      'people_attached',
      'class_full',
      'too_many_classes',
      'courses_moving',
    ]) {
      expect(errorCodeSchema.safeParse(code).success).toBe(true);
    }
  });
});

it('writes a class’s line, with its group only if it has one', () => {
  const names = { programName: 'AA', yearName: 'Year 1', termName: 'Fall 2027' };
  expect(classLine(names)).toBe('AA · Year 1 · Fall 2027');
  expect(classLine({ ...names, groupName: 'B' })).toBe('AA · Year 1 · Fall 2027 · B');
});
