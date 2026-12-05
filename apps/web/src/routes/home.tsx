// The public home page (contracts/web-and-auth.md "Pages"). It needs no sign-in and calls
// no API: it only reads the sign-in already kept in this tab, to decide what to offer.
//
// Its words are fixed by specs/003-site-branding/contracts/home-page.md, which the owner
// approved. Change them there first.
import { Link } from '@tanstack/react-router';
import logo from '../assets/logo-full.svg';
import { useAuth } from '../auth/use-auth.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { SCHOOL_NAME } from '../ui/school.ts';
import { AuthStatus } from './auth-status.tsx';
import '../styles/home.css';

export function HomePage({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  const auth = state.status === 'ready' ? state.auth : null;
  const signedIn = auth !== null && auth.accessToken() !== null;

  return (
    <PageFrame title={SCHOOL_NAME} wide>
      <div className="home-top">
        <div className="home-intro">
          <h1>{SCHOOL_NAME}</h1>
          <p className="home-purpose">The online home for students of HS-SSOM.</p>
          {signedIn ? (
            <div className="home-actions">
              <Link to="/notes" className="button button-primary">
                Your notes
              </Link>
            </div>
          ) : (
            <>
              <div className="home-actions">
                <button
                  type="button"
                  className="button-primary"
                  disabled={!auth}
                  onClick={() => auth?.signIn()}
                >
                  Sign in
                </button>
                <button type="button" disabled={!auth} onClick={() => auth?.signUp()}>
                  Sign up
                </button>
              </div>
              <p className="home-note">
                Signing up needs an email address that the school has approved.
              </p>
            </>
          )}
          {state.status === 'failed' && <AuthStatus status="failed" />}
        </div>
        <div className="home-logo card">
          <img src={logo} alt={SCHOOL_NAME} width="378" height="255" />
        </div>
      </div>

      <div className="home-sections">
        <section>
          <h2>About the school</h2>
          <p>
            Holy Spirit Supernatural School of Ministry, or HS-SSOM, is a school of ministry. This
            website is a place for its students to sign in and use the tools the school provides.
          </p>
        </section>
        <section>
          <h2>For students</h2>
          <p>
            Once you have signed in, you can keep short notes of your own. Add a note, come back to
            it later, and delete it when you no longer need it. Other students cannot see your
            notes.
          </p>
        </section>
        <section>
          <h2>Getting access</h2>
          <p>
            Access is by approved email address. If yours has been approved, choose Sign up and
            enter the code that is sent to you. If it has not, ask the school to approve it.
          </p>
        </section>
      </div>
    </PageFrame>
  );
}
