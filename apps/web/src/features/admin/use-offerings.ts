// The built classes, and the names they are shown by (docs/specs/024-class-builder).
import { classLine, type ListEntry, type Offering, type SaveOffering } from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { getOfferings, saveOffering } from '../account/api.ts';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { useEntries } from './use-entries.ts';

export const OFFERINGS_KEY = ['admin', 'offerings'] as const;

export const useOfferings = (auth: NotesAuth) =>
  useQuery({ queryKey: OFFERINGS_KEY, queryFn: () => getOfferings(auth) });

/**
 * Whether people are still placed by program and year level, which ends with the move of the old
 * courses (plan D8). Assumed so if the answer cannot be read: the service refuses what is not
 * allowed.
 */
export function usePlacementsUsed(auth: NotesAuth): boolean {
  const { data, isPending } = useOfferings(auth);
  return data ? data.move !== 'moved' : !isPending;
}

/** The four lists, or nothing while one is loading or if one failed. */
export function useLists(auth: NotesAuth) {
  const programs = useEntries(auth, 'class');
  const years = useEntries(auth, 'year');
  const terms = useEntries(auth, 'term');
  const groups = useEntries(auth, 'group');
  const all = [programs, years, terms, groups];
  const data =
    programs.data && years.data && terms.data && groups.data
      ? { programs: programs.data, years: years.data, terms: terms.data, groups: groups.data }
      : undefined;
  return { data, error: all.find((one) => one.error)?.error ?? null };
}

export type Lists = NonNullable<ReturnType<typeof useLists>['data']>;

const nameIn = (list: ListEntry[], id: string) => list.find((one) => one.id === id)?.name ?? '…';

export const lineOf = (lists: Lists, offering: Offering) =>
  classLine({
    programName: nameIn(lists.programs, offering.programId),
    yearName: nameIn(lists.years, offering.yearId),
    termName: nameIn(lists.terms, offering.termId),
    ...(offering.groupId === undefined
      ? {}
      : { groupName: nameIn(lists.groups, offering.groupId) }),
  });

/** By term, program, year level, group, and title, each in the order of its list. */
export function inOrder(lists: Lists, offerings: Offering[]): Offering[] {
  const places = (list: ListEntry[], id: string | undefined) =>
    id === undefined ? -1 : list.findIndex((one) => one.id === id);
  const key = (one: Offering) => [
    places(lists.terms, one.termId),
    places(lists.programs, one.programId),
    places(lists.years, one.yearId),
    places(lists.groups, one.groupId),
  ];
  return [...offerings].sort((a, b) => {
    const [first, second] = [key(a), key(b)];
    const at = first.findIndex((value, index) => value !== second[index]);
    return at < 0 ? (a.title ?? '').localeCompare(b.title ?? '') : first[at]! - second[at]!;
  });
}

/** Saves a class. One key for each change, so that trying it again cannot apply it twice. */
export function useSaveOffering(auth: NotesAuth) {
  const queryClient = useQueryClient();
  const keys = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: ({ id, ...body }: SaveOffering & { id: string }) => {
      const sent = JSON.stringify([id, body]);
      const key = keys.current.get(sent) ?? crypto.randomUUID();
      keys.current.set(sent, key);
      return saveOffering(auth, id, body, key);
    },
    onSuccess: () => {
      keys.current.clear();
      return queryClient.invalidateQueries({ queryKey: OFFERINGS_KEY });
    },
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
      // Whatever was refused, what is shown may be out of date.
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}
