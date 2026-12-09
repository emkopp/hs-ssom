// /auth/callback: where Cognito returns after sign-in. It swaps the one-time code for
// tokens and goes to /notes, replacing this history entry so the code leaves the address.
// It goes to /account instead when there is something to do there: an Amazon sign-in with
// no account yet, or a connection this tab started.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import { getMe } from '../features/account/api.ts';
import { ME_KEY } from '../features/account/use-me.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';
import { AuthStatus } from './auth-status.tsx';

async function destinationAfterSignIn(auth: Auth, queryClient: QueryClient) {
  if (auth.linkToken() !== null) return '/account';
  try {
    const account = await queryClient.fetchQuery({ queryKey: ME_KEY, queryFn: () => getMe(auth) });
    return account.status === 'none' ? '/account' : '/notes';
  } catch {
    // The next page reads the account again, and says if it cannot.
    return '/notes';
  }
}

function FinishSignIn({ auth, callbackUrl }: { auth: Auth; callbackUrl: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    auth
      .completeSignIn(callbackUrl)
      .then(() => destinationAfterSignIn(auth, queryClient))
      .then(
        (to) => {
          if (current) void navigate({ to, replace: true });
        },
        () => {
          if (current) setFailed(true);
        },
      );
    return () => {
      current = false;
    };
  }, [auth, callbackUrl, navigate, queryClient]);

  if (!failed) return <p className="muted">Signing in…</p>;
  // Nothing starts again by itself, which could repeat without end.
  return (
    <>
      <p role="alert">Sign-in did not finish.</p>
      <button type="button" className="button-primary" onClick={() => auth.signIn()}>
        Try again
      </button>
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </>
  );
}

export function AuthCallbackRoute(props: {
  navigate: (url: string) => void;
  /** The full address the page was opened with. */
  callbackUrl: string;
}) {
  const state = useAuth(props.navigate);
  return (
    <PageFrame title={pageTitle('Signing in')}>
      <h1>Signing in</h1>
      {state.status === 'ready' ? (
        <FinishSignIn auth={state.auth} callbackUrl={props.callbackUrl} />
      ) : (
        <AuthStatus status={state.status} />
      )}
    </PageFrame>
  );
}
