// The public home page. It needs no sign-in: it reads the sign-in already kept in this tab,
// to decide what to offer. Only when there is one does it ask the API who that is.
//
// Its layout and new words are in specs/008-bright-flame-branding/contracts/pages-and-text.md.
// The three cards' words are from specs 003, 004, and 006. All were approved by the owner:
// change them there first.
import type { Auth } from '../auth/auth.ts';
import { useAuth } from '../auth/use-auth.ts';
import dove from '../assets/dove.svg';
import whiteDove from '../assets/dove-white.svg';
import { useMe } from '../features/account/use-me.ts';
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
    text: 'Once you have signed in, you can keep short notes of your own. Add a note, come back to it later, and delete it when you no longer need it. Other students cannot see your notes.',
  },
  {
    heading: 'Getting access',
    text: 'Anyone can choose Sign up and enter the code that is sent to them, or choose Continue with Amazon. Then give your name, and the school will review your request. Until it is approved you can see only the public pages.',
  },
];

/** The way to the member's pages. If their account cannot be read, only Account is offered. */
function QuickLinks({ auth }: { auth: Auth }) {
  const account = useMe(auth, true);
  return (
    <nav className="home-links on-dark" aria-label="Your pages">
      <div className="home-width">
        <MemberLinks abilities={account.data?.abilities ?? []} />
      </div>
    </nav>
  );
}

export function HomePage({ navigate }: { navigate: (url: string) => void }) {
  const state = useAuth(navigate);
  const auth = state.status === 'ready' ? state.auth : null;
  const signedIn = auth !== null && auth.accessToken() !== null;

  // Off until the page has loaded its sign-in settings.
  const signUp = (
    <button
      type="button"
      className="button-primary"
      disabled={!auth}
      onClick={() => auth?.signUp()}
    >
      Sign up
    </button>
  );
  const signIn = (
    <button type="button" disabled={!auth} onClick={() => auth?.signIn()}>
      Sign in
    </button>
  );

  return (
    <PageFrame
      title={SCHOOL_NAME}
      bands
      action={
        signedIn ? undefined : (
          <div className="home-header-actions">
            {signIn}
            {signUp}
          </div>
        )
      }
    >
      <section className="home-panel on-dark" aria-labelledby="home-headline">
        <div className="home-width home-panel-inside">
          <div className="home-intro">
            <h1 id="home-headline">Come hungry. Leave on fire.</h1>
            <p className="home-purpose">The online home for students of HS-SSOM.</p>
            {!signedIn && (
              <>
                <div className="home-actions">
                  {signUp}
                  {signIn}
                </div>
                <p>The school reviews each new account before it can be used.</p>
              </>
            )}
            {state.status === 'failed' && <AuthStatus status="failed" />}
          </div>
          <img className="home-dove" src={whiteDove} alt="" width="240" height="240" />
        </div>
      </section>

      {signedIn && <QuickLinks auth={auth} />}

      <div className="home-width home-cards">
        {CARDS.map(({ heading, text }) => (
          <section className="home-card" key={heading}>
            {/* A photo can take the dove's place later: it fills the same space. */}
            <div className="home-card-picture">
              <img src={dove} alt="" width="96" height="96" />
            </div>
            <h2>{heading}</h2>
            <p>{text}</p>
          </section>
        ))}
      </div>

      {!signedIn && (
        <section className="home-band" aria-labelledby="home-ready">
          <h2 id="home-ready">Ready to start?</h2>
          {signUp}
        </section>
      )}
    </PageFrame>
  );
}
