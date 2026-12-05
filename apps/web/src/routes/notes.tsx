// /notes needs sign-in (contracts/web-and-auth.md "Pages"). Nothing about notes is shown,
// or requested, while signed out. The API checks every request itself: this page only
// decides what to show.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import { NotesPage } from '../features/notes/notes-page.tsx';
import { NotesTitle } from '../features/notes/notes-title.tsx';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';
import { AuthStatus } from './auth-status.tsx';

/** The notes page before, or after, there are notes to show. */
function Waiting({ children }: { children: ReactNode }) {
  return (
    <>
      <NotesTitle />
      {typeof children === 'string' ? <p className="muted">{children}</p> : children}
    </>
  );
}

const TITLE = pageTitle('Your notes');

function SignedInOnly({ auth }: { auth: Auth }) {
  const [signingOut, setSigningOut] = useState(false);
  const startedSignIn = useRef(false);
  const signedIn = auth.accessToken() !== null;

  useEffect(() => {
    // The ref stops a second start when React runs effects twice in development.
    if (signedIn || signingOut || startedSignIn.current) return;
    startedSignIn.current = true;
    auth.signIn();
  }, [auth, signedIn, signingOut]);

  const signOut = (
    <button
      type="button"
      onClick={() => {
        setSigningOut(true);
        void auth.signOut();
      }}
    >
      Sign out
    </button>
  );

  return (
    <PageFrame title={TITLE} action={signedIn && !signingOut ? signOut : undefined}>
      {/* Checked first, so the notes leave the screen as soon as the button is pressed. */}
      {signingOut ? (
        <Waiting>Signing out…</Waiting>
      ) : !signedIn ? (
        <Waiting>Going to the sign-in page…</Waiting>
      ) : (
        <NotesPage auth={auth} />
      )}
    </PageFrame>
  );
}

export function NotesRoute({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  return state.status === 'ready' ? (
    <SignedInOnly auth={state.auth} />
  ) : (
    <PageFrame title={TITLE}>
      <Waiting>
        <AuthStatus status={state.status} />
      </Waiting>
    </PageFrame>
  );
}
