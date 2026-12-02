// /notes needs sign-in (contracts/web-and-auth.md "Pages"). Nothing about notes is shown,
// or requested, while signed out. The API checks every request itself: this page only
// decides what to show.
import { useEffect, useRef, useState } from 'react';
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import { NotesPage } from '../features/notes/notes-page.tsx';
import { AuthStatus } from './auth-status.tsx';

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

  // Checked first, so the notes leave the screen as soon as the button is pressed.
  if (signingOut) return <p>Signing out…</p>;
  if (!signedIn) return <p>Going to the sign-in page…</p>;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSigningOut(true);
          void auth.signOut();
        }}
      >
        Sign out
      </button>
      <NotesPage auth={auth} />
    </>
  );
}

export function NotesRoute({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  return state.status === 'ready' ? (
    <SignedInOnly auth={state.auth} />
  ) : (
    <AuthStatus status={state.status} />
  );
}
