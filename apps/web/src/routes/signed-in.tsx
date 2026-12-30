// What every signed-in page shares: start sign-in when needed, read the caller's account,
// and offer the links their abilities allow. This only chooses what to show.
import type { Me } from '@hs-ssom/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth, useSignInState } from '../auth/use-auth.ts';
import { useStaffRule } from '../features/account/staff-rule.ts';
import { useMe } from '../features/account/use-me.ts';
import { SignInRequiredError } from '../features/notes/api.ts';
import { referenceOf } from '../features/notes/reference.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { SiteMenu } from '../ui/site-menu.tsx';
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
  /** The bar of the section's pages. Asked for only when the page shows its own content. */
  section?: (auth: Auth, account: Me) => ReactNode;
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

/**
 * When a page is replaced because its sign-in ended, the focus goes to its title if it was on
 * something that is gone. Otherwise it stays.
 */
function useFocusKept(ended: boolean) {
  const last = useRef<Element>(null);
  useEffect(() => {
    const note = (event: FocusEvent) => {
      last.current = event.target as Element;
    };
    document.addEventListener('focusin', note);
    return () => document.removeEventListener('focusin', note);
  }, []);
  useEffect(() => {
    if (!ended || !last.current || last.current.isConnected) return;
    const title = document.querySelector<HTMLElement>('main h1');
    if (!title) return;
    title.tabIndex = -1;
    title.focus();
  }, [ended]);
}

function SignInAgain({ auth, primary = true }: { auth: Auth; primary?: boolean }) {
  return (
    <button
      type="button"
      className={primary ? 'button-primary' : undefined}
      onClick={() => auth.signIn('button')}
    >
      Sign in again
    </button>
  );
}

function Expired({ auth }: { auth: Auth }) {
  return (
    <>
      <p role="alert">Your sign-in has expired.</p>
      <SignInAgain auth={auth} />
    </>
  );
}

function Session(props: PageProps & { auth: Auth }) {
  const { auth, title, heading, wide, bands = false, children } = props;
  const [signingOut, setSigningOut] = useState(false);
  const startedSignIn = useRef(false);
  const state = useSignInState(auth);
  const signedIn = auth.accessToken() !== null;
  const account = useMe(auth, signedIn && !signingOut);
  useStaffRule(auth, account.data);
  useFocusKept(state === 'expired' || state === 'elsewhere');

  useEffect(() => {
    if (state !== 'none') {
      startedSignIn.current = false;
      return;
    }
    // The ref stops a second start when React runs effects twice in development.
    if (signingOut || startedSignIn.current) return;
    startedSignIn.current = true;
    auth.signIn();
  }, [auth, state, signingOut]);

  // The header has the dove and name only once the sign-in has ended, also when only the
  // read of the account has found that out.
  const ended = account.error instanceof SignInRequiredError && !account.data;
  const actions = signedIn && !signingOut && !ended && (
    <SiteMenu
      abilities={account.data?.abilities ?? []}
      onSignOut={() => {
        setSigningOut(true);
        void auth.signOut();
      }}
    />
  );

  const showsContent =
    !signingOut &&
    signedIn &&
    state !== 'checking' &&
    state !== 'unreachable' &&
    state !== 'expired' &&
    state !== 'elsewhere';

  return (
    <PageFrame
      title={title}
      wide={wide ?? false}
      bands={bands}
      action={actions || undefined}
      section={showsContent && account.data && props.section?.(auth, account.data)}
    >
      {/* Checked first, so private things leave the screen as soon as the button is pressed. */}
      {signingOut ? (
        <Waiting heading={heading} column={bands}>
          Signing out…
        </Waiting>
      ) : state === 'checking' ? (
        <Waiting heading={heading} column={bands}>
          Loading…
        </Waiting>
      ) : state === 'unreachable' ? (
        <Waiting heading={heading} column={bands}>
          <p role="alert">Your account could not be loaded.</p>
          <button type="button" onClick={() => auth.retry()}>
            Retry
          </button>
          <SignInAgain auth={auth} primary={false} />
        </Waiting>
      ) : state === 'expired' ? (
        <Waiting heading={heading} column={bands}>
          <Expired auth={auth} />
        </Waiting>
      ) : state === 'elsewhere' ? (
        <Waiting heading={heading} column={bands}>
          {/* Not an alert: it is what the person asked for. */}
          <p role="status">You are signed out.</p>
          <SignInAgain auth={auth} />
        </Waiting>
      ) : !signedIn ? (
        <Waiting heading={heading} column={bands}>
          Going to the sign-in page…
        </Waiting>
      ) : account.data ? (
        children(auth, account.data)
      ) : account.error instanceof SignInRequiredError ? (
        <Waiting heading={heading} column={bands}>
          <Expired auth={auth} />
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
