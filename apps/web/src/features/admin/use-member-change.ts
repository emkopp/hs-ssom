// Adding a person to a class and removing one, from the class's page or the person's
// (docs/specs/024-class-builder/contracts/screens.md, part 2).
import { MAX_CLASSES_PER_PERSON, MAX_CLASS_PEOPLE, type AttachAs } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { addMember, removeMember } from '../account/api.ts';
import { ME_KEY } from '../account/use-me.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';

/** Without "as", the person is taken out of the class. */
export interface MemberChange {
  offeringId: string;
  userId: string;
  version: number;
  as?: AttachAs;
}

export function useMemberChange(auth: NotesAuth) {
  const queryClient = useQueryClient();
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: (change: MemberChange) => {
      const sent = JSON.stringify(change);
      const key = keys.current.get(sent) ?? crypto.randomUUID();
      keys.current.set(sent, key);
      const { offeringId, userId, version, as } = change;
      return as === undefined
        ? removeMember(auth, offeringId, userId, version, key)
        : addMember(auth, offeringId, userId, { version, as }, key);
    },
    // The change may be to the caller's own account.
    onSuccess: () => {
      keys.current.clear();
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
      ]);
    },
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
      // Whatever was refused, what is shown may be out of date.
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}

/** Why a change to a class's people was refused, or nothing. */
export function memberProblem(error: Error | null): string | undefined {
  if (!error || error instanceof SignInRequiredError) return undefined;
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'class_full') return `This class already has ${MAX_CLASS_PEOPLE} people.`;
  if (code === 'too_many_classes') {
    return `This person is already in ${MAX_CLASSES_PER_PERSON} classes.`;
  }
  if (code === 'conflict') {
    return 'This was changed by someone else. The page has been refreshed.';
  }
  if (code === 'invalid_request') return 'This person cannot be added to a class this way.';
  return `The change was not saved. Try again.${referenceOf(error)}`;
}
