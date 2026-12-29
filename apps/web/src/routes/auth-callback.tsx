// /auth/callback: where Cognito returns after sign-in. It swaps the one-time code for
// tokens and goes to the person's first page (arrival.tsx), replacing this history entry so
// the code leaves the address. A connection to Amazon that this tab started is finished on
// /account first.
//
// The words for a failure while sign-up is closed are in
// docs/specs/014-production/contracts/sign-up.md "The pages". Nothing from the address is shown.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth, useSignUp } from '../auth/use-auth.ts';
import { getMe } from '../features/account/api.ts';
import { ME_KEY } from '../features/account/use-me.ts';
import { SignInAgain } from '../ui/keep.tsx';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';
import { arrivalFor } from './arrival.tsx';
import { AuthStatus } from './auth-status.tsx';

async function destinationAfterSignIn(auth: Auth, queryClient: QueryClient) {
  if (auth.linkToken() !== null) return '/account';
  try {
    return arrivalFor(
      await queryClient.fetchQuery({ queryKey: ME_KEY, queryFn: () => getMe(auth) }),
    );
  } catch {
    // That page reads the account again, and says if it cannot.
    return '/account';
  }
}

function FinishSignIn({ auth, callbackUrl }: { auth: Auth; callbackUrl: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signUp = useSignUp();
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
  const home = (
    <p>
      <Link to="/">Go to the home page</Link>
    </p>
  );
  // AWS does not document what it sends back for a refused sign-up, so while sign-up is
  // closed these words are for any failure. Each sentence is true in every case.
  if (signUp === 'closed') {
    return (
      <>
        <p role="alert">
          Sign-in did not finish. Sign-up is not open yet, so only people who already have an
          account can sign in. This site did not keep your name or email address.
        </p>
        {home}
      </>
    );
  }
  return (
    <>
      <p role="alert">Sign-in did not finish.</p>
      <SignInAgain auth={auth} label="Try again" />
      {home}
    </>
  );
}

export function AuthCallbackRoute(props: {
  navigate: (url: string) => void;
  /** The full address the page was opened with. */
  callbackUrl: string;
}) {
  // What the browser keeps is checked here only if finishing fails.
  const state = useAuth(props.navigate, { returning: true });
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
