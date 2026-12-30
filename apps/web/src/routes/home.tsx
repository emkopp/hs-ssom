// The public home page. It needs no sign-in: it reads the sign-in already in this tab, or
// kept in this browser, to decide what to offer. Only when there is one does it ask the API
// who that is. What it shows while a kept sign-in is checked is in
// docs/design/installable-app.md "Home page, signed out" (spec 021).
//
// Its layout and new words are in docs/specs/008-bright-flame-branding/contracts/pages-and-text.md.
// The three cards' words are from specs 003, 004, 006, and 011. What differs while sign-up is
// closed is in docs/specs/014-production/contracts/sign-up.md "The pages", and the sentence about
// the code in docs/specs/015-open-sign-up/spec.md "Wording". All were approved by the owner: change
// them there first.
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import dove from '../assets/dove.svg';
import whiteDove from '../assets/dove-white.svg';
import { useMe } from '../features/account/use-me.ts';
import { FastTrackBanner } from '../features/fast-tracks/banner.tsx';
import { MemberLinks } from '../ui/member-links.tsx';
import { PageFrame } from '../ui/page-frame.tsx';
import { SCHOOL_NAME } from '../ui/school.ts';
import { AuthStatus } from './auth-status.tsx';
import { usePublicHeader } from './public-header.tsx';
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
  open: 'Anyone can choose Sign up and enter the code that is sent to them, or choose Continue with Amazon. If no code comes, look in your spam folder, or try again the next day. Then give your name, and the school will review your request. Until it is approved you can see only the public pages.',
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
      <nav className="home-links on-dark" aria-label="Quick links">
        <div className="home-width">
          <MemberLinks abilities={abilities} withAccount />
        </div>
      </nav>
    </>
  );
}

export function HomePage({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  const { action, auth, setting, signedIn, checking, unreachable, visitor, signIn, signUp } =
    usePublicHeader(state);

  return (
    <PageFrame title={SCHOOL_NAME} bands action={action}>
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
                <div className="home-actions">
                  <button type="button" onClick={() => auth.signIn('button')}>
                    Sign in again
                  </button>
                </div>
              </>
            )}
            {visitor && (
              <>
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
