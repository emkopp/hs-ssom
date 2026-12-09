// How many placements each role allows, and who may use something limited to a class or
// year (specs/004-roles-and-admin/data-model.md, contracts/access.md rule 5).
import { placementLimit, type Role, type Status } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import { mayUsePlacement } from '../../src/lib/access.ts';

describe('how many placements', () => {
  it.each<[Role[], number]>([
    [[], 0],
    [['guest'], 0],
    [['administrator', 'support'], 0],
    [['student'], 1],
    [['student', 'administrator'], 1],
    [['teacher'], 20],
    [['student', 'teacher'], 20],
  ])('%j may hold %i', (roles, limit) => {
    expect(placementLimit(roles)).toBe(limit);
  });
});

describe('something limited to a class or year', () => {
  const placed = [{ classId: 'c1', yearId: 'y1' }];
  const person = (roles: Role[], status: Status = 'approved', placements = placed) => ({
    status,
    roles,
    placements,
  });

  it.each([
    ['that class', { classId: 'c1' }],
    ['that year', { yearId: 'y1' }],
    ['both', { classId: 'c1', yearId: 'y1' }],
  ])('is allowed to a student placed in %s', (_what, limit) => {
    expect(mayUsePlacement(person(['student']), limit)).toBe(true);
  });

  it.each([
    ['another class', { classId: 'c2' }],
    ['another year', { yearId: 'y2' }],
    ['that class in another year', { classId: 'c1', yearId: 'y2' }],
    ['nothing named', {}],
  ])('is refused for %s', (_what, limit) => {
    expect(mayUsePlacement(person(['student']), limit)).toBe(false);
  });

  it('does not join the class of one placement to the year of another', () => {
    const two = [...placed, { classId: 'c2', yearId: 'y2' }];
    const teacher = person(['teacher'], 'approved', two);
    expect(mayUsePlacement(teacher, { classId: 'c1', yearId: 'y2' })).toBe(false);
  });

  it.each<Role>(['administrator', 'support'])('is open to %s', (role) => {
    expect(mayUsePlacement(person([role], 'approved', []), { classId: 'c2' })).toBe(true);
  });

  it.each([
    ['a guest', person(['guest'])],
    ['a suspended student', person(['student'], 'suspended')],
    ['a suspended administrator', person(['administrator'], 'suspended')],
    ['no record', undefined],
  ])('is refused to %s', (_who, caller) => {
    expect(mayUsePlacement(caller, { classId: 'c1' })).toBe(false);
  });
});
