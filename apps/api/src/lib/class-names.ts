// The names of a class's values, read when shown and never copied onto the class
// (docs/specs/024-class-builder/research.md R2), and the order classes are listed in.
import type { ClassNames, Offering } from '@hs-ssom/shared';
import type { PeopleStore } from '../data/people.ts';

export async function classNaming(people: Pick<PeopleStore, 'entries'>) {
  // Each list comes in its order.
  const [programs, years, terms, groups] = await Promise.all([
    people.entries('class'),
    people.entries('year'),
    people.entries('term'),
    people.entries('group'),
  ]);
  const name = (list: { id: string; name: string }[], id: string) =>
    list.find((one) => one.id === id)?.name ?? '…';
  const place = (list: { id: string }[], id: string | undefined) =>
    list.findIndex((one) => one.id === id);

  return {
    names: (found: Offering): ClassNames => ({
      programName: name(programs, found.programId),
      yearName: name(years, found.yearId),
      termName: name(terms, found.termId),
      ...(found.groupId === undefined ? {} : { groupName: name(groups, found.groupId) }),
    }),
    /** By term, program, year level, group, and title. */
    compare: (a: Offering, b: Offering) =>
      place(terms, a.termId) - place(terms, b.termId) ||
      place(programs, a.programId) - place(programs, b.programId) ||
      place(years, a.yearId) - place(years, b.yearId) ||
      place(groups, a.groupId) - place(groups, b.groupId) ||
      (a.title ?? '').localeCompare(b.title ?? ''),
  };
}
