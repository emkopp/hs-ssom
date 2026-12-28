// What every signed-in page shares: start sign-in when needed, read the caller's account,
// and offer the links their abilities allow. This only chooses what to show.
import type { Me } from '@hs-ssom/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import { useMe } from '../features/account/use-me.ts';
import { SignInRequiredError } from '../features/notes/api.ts';
import { referenceOf } from '../features/notes/reference.ts';
import { MemberLinks } from '../ui/member-links.tsx';
import { PageFrame } from '../ui/page-frame.tsx';
import { AuthStatus } from './auth-status.tsx';

interface PageProps {
  title: string;
  /** Shown above a waiting or failure message, so the page has its heading throughout. */
  heading: ReactNode;
  /** For a page laid out wider than one column of text. */
  wide?: boolean;
  /**
   * For a page made of bands that run from edge to edge. The waiting and failure messages stay
   * in a column; what the page itself shows sets its own width.
   */
  bands?: boolean;
  children: (auth: Auth, account: Me) => ReactNode;
}

function Waiting(props: { heading: ReactNode; column: boolean; children: ReactNode }) {
  const { heading, column, children } = props;
  const content = (
    <>
      {heading}
      {typeof children === 'string' ? <p className="muted">{children}</p> : children}
    </>
  );
  return column ? <div className="page-column">{content}</div> : content;
}

function Session(props: PageProps & { auth: Auth }) {
  const { auth, title, heading, wide, bands = false, children } = props;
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

  const actions = signedIn && !signingOut && (
    <nav className="header-links" aria-label="Your pages">
      <MemberLinks abilities={account.data?.abilities ?? []} />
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
    <PageFrame title={title} wide={wide ?? false} bands={bands} action={actions || undefined}>
      {/* Checked first, so private things leave the screen as soon as the button is pressed. */}
      {signingOut ? (
        <Waiting heading={heading} column={bands}>
          Signing out…
        </Waiting>
      ) : !signedIn ? (
        <Waiting heading={heading} column={bands}>
          Going to the sign-in page…
        </Waiting>
      ) : account.data ? (
        children(auth, account.data)
      ) : account.error instanceof SignInRequiredError ? (
        <Waiting heading={heading} column={bands}>
          <p role="alert">Your sign-in has expired.</p>
          <button type="button" className="button-primary" onClick={() => auth.signIn()}>
            Sign in again
          </button>
        </Waiting>
      ) : account.error ? (
        // Nothing is shown when the account cannot be read.
        <Waiting heading={heading} column={bands}>
          <p role="alert">Your account could not be loaded.{referenceOf(account.error)}</p>
          <button type="button" onClick={() => void account.refetch()}>
            Retry
          </button>
        </Waiting>
      ) : (
        <Waiting heading={heading} column={bands}>
          Loading…
        </Waiting>
      )}
    </PageFrame>
  );
}

export function SignedInPage(props: PageProps & { navigate: (url: string) => void }) {
  const state = useAuth(props.navigate);
  return state.status === 'ready' ? (
    <Session {...props} auth={state.auth} />
  ) : (
    <PageFrame title={props.title} wide={props.wide ?? false} bands={props.bands ?? false}>
      <Waiting heading={props.heading} column={props.bands ?? false}>
        <AuthStatus status={state.status} />
      </Waiting>
    </PageFrame>
  );
}
