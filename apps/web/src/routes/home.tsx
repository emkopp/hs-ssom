// The public home page. It needs no sign-in: it reads the sign-in already in this tab, or
// kept in this browser, to decide what to offer. Only when there is one does it ask the API
// who that is. What it shows while a kept sign-in is checked is in
// docs/design/installable-app.md "Home page, signed out" (spec 021), which also took "Sign in"
// and "Sign up" out of the header.
//
// Its layout and new words are in docs/specs/008-bright-flame-branding/contracts/pages-and-text.md.
// The three cards' words are from specs 003, 004, 006, and 011. What differs while sign-up is
// closed is in docs/specs/014-production/contracts/sign-up.md "The pages". All were approved by the
// owner: change them there first.
import { useEffect, useState } from 'react';
import type { Auth } from '../auth/auth.ts';
import { hasKept } from '../auth/kept.ts';
import { useAuth, useSignInState, useSignUp } from '../auth/use-auth.ts';
import dove from '../assets/dove.svg';
import whiteDove from '../assets/dove-white.svg';
import { useMe } from '../features/account/use-me.ts';
import { FastTrackBanner } from '../features/fast-tracks/banner.tsx';
import { Keep } from '../ui/keep.tsx';
import { MemberLinks } from '../ui/member-links.tsx';
import { PageFrame } from '../ui/page-frame.tsx';
import { SCHOOL_NAME } from '../ui/school.ts';
import { AuthStatus } from './auth-status.tsx';
import '../styles/home.css';

const CARDS = [
  {
    heading: 'About the school',
    text: 'Holy Spirit Supernatural School of Ministry, or HS-SSOM, is a school of ministry. This website is a place for its students to sign in and use the tools the school provides.',
  },
  {
    heading: 'For students',
    text: 'Once you have signed in, you can open your courses. Each week has its own page with what to read, see, and do, and you can go back to earlier weeks at any time.',
  },
];

/** The third card's words, by whether sign-up is open. */
const GETTING_ACCESS = {
  open: 'Anyone can choose Sign up and enter the code that is sent to them, or choose Continue with Amazon. Then give your name, and the school will review your request. Until it is approved you can see only the public pages.',
  closed: 'Sign-up is not open yet. This page will tell you how to join when it opens.',
};

/**
 * The newest fast track, for those who may view it, above the way to the member's pages. If
 * their account cannot be read, there is no banner, and only Account is offered.
 */
function MemberBands({ auth }: { auth: Auth }) {
  const account = useMe(auth, true);
  const abilities = account.data?.abilities ?? [];
  return (
    <>
      {abilities.includes('fasttracks.view') && <FastTrackBanner />}
      <nav className="home-links on-dark" aria-label="Your pages">
        <div className="home-width">
          <MemberLinks abilities={abilities} />
        </div>
      </nav>
    </>
  );
}

export function HomePage({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  const setting = useSignUp();
  const auth = state.status === 'ready' ? state.auth : null;
  const signInState = useSignInState(auth);
  const signedIn = signInState === 'signed-in';
  // A kept sign-in is being asked about, or will be as soon as sign-in is ready. Until the
  // answer, a visitor's buttons never show.
  const checking = signInState === 'checking' || (state.status === 'loading' && hasKept());
  const unreachable = signInState === 'unreachable';
  const visitor = !signedIn && !checking && !unreachable;
  // One box, for every button of the page that signs in or up.
  const [keep, setKeep] = useState(false);
  useEffect(() => {
    if (signedIn) setKeep(false);
  }, [signedIn]);

  // The buttons are off until sign-in is ready. "Sign up" is there only once the settings say
  // that sign-up is open.
  const signUp = setting === 'open' && (
    <button
      type="button"
      className="button-primary"
      disabled={!auth}
      onClick={() => auth?.signUp({ keep })}
    >
      Sign up
    </button>
  );
  const signIn = (
    <button type="button" disabled={!auth} onClick={() => auth?.signIn({ keep })}>
      Sign in
    </button>
  );
  const box = <Keep checked={keep} onChange={setKeep} />;

  return (
    <PageFrame title={SCHOOL_NAME} bands>
      <section className="home-panel on-dark" aria-labelledby="home-headline">
        <div className="home-width home-panel-inside">
          <div className="home-intro">
            <h1 id="home-headline">Come hungry. Leave on fire.</h1>
            <p className="home-purpose">The online home for students of HS-SSOM.</p>
            {checking && <p role="status">Loading…</p>}
            {unreachable && auth && (
              <>
                <p role="alert">Your account could not be loaded.</p>
                <div className="home-actions">
                  <button type="button" onClick={() => auth.retry()}>
                    Retry
                  </button>
                </div>
                {box}
                <div className="home-actions">
                  <button type="button" onClick={() => auth.signIn({ keep })}>
                    Sign in again
                  </button>
                </div>
              </>
            )}
            {visitor && (
              <>
                {box}
                <div className="home-actions">
                  {signUp}
                  {signIn}
                </div>
                {setting === 'open' && (
                  <p>The school reviews each new account before it can be used.</p>
                )}
                {setting === 'closed' && (
                  <p>Sign-up is not open yet. If you already have an account, you can sign in.</p>
                )}
              </>
            )}
            {state.status === 'failed' && <AuthStatus status="failed" />}
          </div>
          <img className="home-dove" src={whiteDove} alt="" width="240" height="240" />
        </div>
      </section>

      {signedIn && auth && <MemberBands auth={auth} />}

      <div className="home-width home-cards">
        {[...CARDS, { heading: 'Getting access', text: setting && GETTING_ACCESS[setting] }].map(
          ({ heading, text }) => (
            <section className="home-card" key={heading}>
              {/* A photo can take the dove's place later: it fills the same space. */}
              <div className="home-card-picture">
                <img src={dove} alt="" width="96" height="96" />
              </div>
              <h2>{heading}</h2>
              {text && <p>{text}</p>}
            </section>
          ),
        )}
      </div>

      {visitor && setting === 'open' && (
        <section className="home-band" aria-labelledby="home-ready">
          <h2 id="home-ready">Ready to start?</h2>
          {signUp}
        </section>
      )}
    </PageFrame>
  );
}
