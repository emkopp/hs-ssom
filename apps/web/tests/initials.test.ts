// The letters of the round button (docs/specs/023-account-and-navigation FR-002).
import { describe, expect, it } from 'vitest';
import { initialsOf } from '../src/ui/initials.ts';

describe('the initials of a name', () => {
  it.each([
    ['Ada Lovelace', 'AL'],
    ['Plato', 'P'],
    ['Ada King of Lovelace', 'AL'],
    ['  Ada   Lovelace  ', 'AL'],
    ['ada lovelace', 'AL'],
    // An accent as a character of its own after its letter.
    ['e\u0301mile zola', 'E\u0301Z'],
    // A letter outside the basic range.
    ['𝒜da 𐐨n', '𝒜𐐀'],
    ['👩‍🏫 Ada', '👩‍🏫A'],
    ['', ''],
    ['   ', ''],
  ])('of "%s" are "%s"', (name, letters) => {
    expect(initialsOf(name)).toBe(letters);
  });

  it.each([null, undefined])('of %s are none', (name) => {
    expect(initialsOf(name)).toBe('');
  });
});
