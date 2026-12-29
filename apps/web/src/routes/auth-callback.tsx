// /auth/callback: where Cognito returns after sign-in. It swaps the one-time code for
// tokens and goes to the question about staying signed in (stay-signed-in.tsx), replacing this
// history entry so the code leaves the address. A connection to Amazon that this tab started is
// finished on /account instead, with no question (spec 021 FR-029).
//
// The words for a failure while sign-up is closed are in
// docs/specs/014-production/contracts/sign-up.md "The pages". Nothing from the address is shown.
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth, useSignUp } from '../auth/use-auth.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';
import { AuthStatus } from './auth-status.tsx';

function FinishSignIn({ auth, callbackUrl }: { auth: Auth; callbackUrl: string }) {
  const navigate = useNavigate();
  const signUp = useSignUp();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    auth.completeSignIn(callbackUrl).then(
      () => {
        const to = auth.linkToken() === null ? '/signed-in' : '/account';
        if (current) void navigate({ to, replace: true });
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [auth, callbackUrl, navigate]);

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
      <button type="button" className="button-primary" onClick={() => auth.signIn('button')}>
        Try again
      </button>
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
