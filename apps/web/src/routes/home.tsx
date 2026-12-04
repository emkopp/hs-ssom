// The public landing page (contracts/web-and-auth.md "Pages"). It needs no sign-in and
// calls no API: it only reads the sign-in already kept in this tab, to decide what to offer.
import { Link } from '@tanstack/react-router';
import { useAuth } from '../auth/use-auth.ts';
import { AuthStatus } from './auth-status.tsx';

export function HomePage({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  const auth = state.status === 'ready' ? state.auth : null;
  const signedIn = auth !== null && auth.accessToken() !== null;

  return (
    <>
      <h1>HS-SSOM Notes</h1>
      <p>Keep short, private notes: only you can see yours. A small cloud practice project.</p>
      {signedIn ? (
        <p>
          <Link to="/notes">Your notes</Link>
        </p>
      ) : (
        <>
          <p>
            <button type="button" disabled={!auth} onClick={() => auth?.signIn()}>
              Sign in
            </button>{' '}
            <button type="button" disabled={!auth} onClick={() => auth?.signUp()}>
              Sign up
            </button>
          </p>
          <p>Signing up needs an email address that the site owner has approved.</p>
        </>
      )}
      {state.status === 'failed' && <AuthStatus status="failed" />}
    </>
  );
}
