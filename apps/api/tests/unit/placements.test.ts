// How many placements each role allows (docs/specs/004-roles-and-admin/data-model.md).
import { placementLimit, type Role } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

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
