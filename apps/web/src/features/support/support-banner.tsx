// Shown on every page while a support session runs: whom it views, and the way to stop.
import type { SupportSessionView } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import type { Auth } from '../../auth/auth.ts';
import { useSignInState } from '../../auth/use-auth.ts';
import { useMe } from '../account/use-me.ts';
import { ROLE_NAMES } from '../admin/names.ts';
import { SignInRequiredError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { endSession } from './api.ts';
import { refreshView } from './refresh-view.ts';
import './support.css';

function Running({ auth, session }: { auth: Auth; session: SupportSessionView }) {
  const queryClient = useQueryClient();
  const stop = useMutation({
    mutationFn: () => endSession(auth),
    onSuccess: () => refreshView(queryClient),
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });

  // A session ends by itself; the page then has to be read again.
  useEffect(() => {
    const left = Date.parse(session.expiresAt) - Date.now();
    const timer = setTimeout(() => void refreshView(queryClient), Math.max(left, 1000));
    return () => clearTimeout(timer);
  }, [session.expiresAt, queryClient]);

  const viewed = session.role
    ? `the ${ROLE_NAMES[session.role]} role`
    : (session.name ?? 'a person');
  return (
    <div className="support-banner">
      <p>{`Viewing as ${viewed}. You can look, but not change anything.`}</p>
      <button type="button" disabled={stop.isPending} onClick={() => stop.mutate()}>
        Stop
      </button>
      {stop.error && (
        <p role="alert">The view was not stopped. Try again.{referenceOf(stop.error)}</p>
      )}
    </div>
  );
}

function Check({ auth }: { auth: Auth }) {
  const account = useMe(auth);
  const session = account.data?.session;
  return session ? <Running auth={auth} session={session} /> : null;
}

export function SupportBanner() {
  const queryClient = useQueryClient();
  // The page's sign-in object, once the page has made it. This only watches for it.
  const auth = useSyncExternalStore(
    (changed) => queryClient.getQueryCache().subscribe(changed),
    () => queryClient.getQueryData<Auth>(['auth']),
  );
  // It goes with the rest when the sign-in ends.
  const state = useSignInState(auth);
  // Signed out, there is nothing to ask the API.
  return auth && state === 'signed-in' ? <Check auth={auth} /> : null;
}
