// What every signed-in page shares: start sign-in when needed, read the caller's account,
// and offer the links their abilities allow. This only chooses what to show.
import type { Me } from '@hs-ssom/shared';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import { useMe } from '../features/account/use-me.ts';
import { SignInRequiredError } from '../features/notes/api.ts';
import { referenceOf } from '../features/notes/reference.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { AuthStatus } from './auth-status.tsx';

interface PageProps {
  title: string;
  /** Shown above a waiting or failure message, so the page has its heading throughout. */
  heading: ReactNode;
  children: (auth: Auth, account: Me) => ReactNode;
}

function Waiting({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  return (
    <>
      {heading}
      {typeof children === 'string' ? <p className="muted">{children}</p> : children}
    </>
  );
}

function Session({ auth, title, heading, children }: PageProps & { auth: Auth }) {
  const [signingOut, setSigningOut] = useState(false);
  const startedSignIn = useRef(false);
  const signedIn = auth.accessToken() !== null;
  const account = useMe(auth, signedIn && !signingOut);

  useEffect(() => {
    // The ref stops a second start when React runs effects twice in development.
    if (signedIn || signingOut || startedSignIn.current) return;
    startedSignIn.current = true;
    auth.signIn();
  }, [auth, signedIn, signingOut]);

  const abilities = account.data?.abilities ?? [];
  const actions = signedIn && !signingOut && (
    <nav className="header-links" aria-label="Your pages">
      {abilities.includes('notes.own') && <Link to="/notes">Notes</Link>}
      {abilities.includes('courses.view') && <Link to="/courses">Courses</Link>}
      <Link to="/account">Account</Link>
      {abilities.includes('admin.view') && <Link to="/admin">Admin</Link>}
      {abilities.includes('support.impersonate') && <Link to="/support">Support</Link>}
      <button
        type="button"
        onClick={() => {
          setSigningOut(true);
          void auth.signOut();
        }}
      >
        Sign out
      </button>
    </nav>
  );

  return (
    <PageFrame title={title} action={actions || undefined}>
      {/* Checked first, so private things leave the screen as soon as the button is pressed. */}
      {signingOut ? (
        <Waiting heading={heading}>Signing out…</Waiting>
      ) : !signedIn ? (
        <Waiting heading={heading}>Going to the sign-in page…</Waiting>
      ) : account.data ? (
        children(auth, account.data)
      ) : account.error instanceof SignInRequiredError ? (
        <Waiting heading={heading}>
          <p role="alert">Your sign-in has expired.</p>
          <button type="button" className="button-primary" onClick={() => auth.signIn()}>
            Sign in again
          </button>
        </Waiting>
      ) : account.error ? (
        // Nothing is shown when the account cannot be read.
        <Waiting heading={heading}>
          <p role="alert">Your account could not be loaded.{referenceOf(account.error)}</p>
          <button type="button" onClick={() => void account.refetch()}>
            Retry
          </button>
        </Waiting>
      ) : (
        <Waiting heading={heading}>Loading…</Waiting>
      )}
    </PageFrame>
  );
}

export function SignedInPage(props: PageProps & { navigate: (url: string) => void }) {
  const state = useAuth(props.navigate);
  return state.status === 'ready' ? (
    <Session {...props} auth={state.auth} />
  ) : (
    <PageFrame title={props.title}>
      <Waiting heading={props.heading}>
        <AuthStatus status={state.status} />
      </Waiting>
    </PageFrame>
  );
}
