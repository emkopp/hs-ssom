// /privacy: what the site collects and why. Anyone may read it, signed in or not, and
// Amazon requires its address before it allows signing in with Amazon. The wording is the
// owner's: specs/006-amazon-sign-in/contracts/pages-and-text.md "Privacy page". Change it
// there too, and the date below.
import { useAuth } from '../auth/use-auth.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle, SCHOOL_NAME } from '../ui/school.ts';
import './privacy.css';

const UPDATED = '20 December 2026';

export function PrivacyPage({ navigate }: { navigate: (url: string) => void }) {
  // Reads a sign-in kept in this tab, so that a support session's banner shows here too.
  useAuth(navigate);
  return (
    <PageFrame title={pageTitle('Privacy')}>
      <h1>Privacy</h1>
      <div className="privacy">
        <p>
          This website belongs to {SCHOOL_NAME}. It is a trial site used by a small group of
          testers.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>Your name and email address.</li>
          <li>
            If you sign up with a password, the password. It is stored scrambled, and no one at the
            school can read it.
          </li>
          <li>
            If you choose Continue with Amazon, your name, your email address, and an ID that lets
            us recognize your Amazon account. We ask Amazon for nothing else, and we never see your
            Amazon password.
          </li>
          <li>If you teach, the course material you add.</li>
          <li>
            Notes you saved here before 2027, when the site still had notes. We keep them, but the
            site no longer shows them.
          </li>
          <li>
            What the school records about your account: whether it is approved, your role, your
            class and year, and who changed these and when.
          </li>
          <li>
            Technical records, such as when a request was made and whether it failed. They do not
            include your name or email address, and are deleted within 30 days.
          </li>
        </ul>

        <h2>What we use it for</h2>
        <p>
          To let you sign in, to decide what you may see, to show you your courses, and to keep the
          site working. We do not sell it, show advertising, or use it to track you on other
          websites.
        </p>

        <h2>Who can see it</h2>
        <ul>
          <li>
            School administrators and support staff can see your name, email address, and account
            details.
          </li>
          <li>
            School support staff can look at the site as you see it, to help with a problem. Each
            visit is recorded.
          </li>
          <li>Other members cannot see your details. No one can see saved notes on the site.</li>
          <li>
            The site runs on Amazon Web Services in the United States, which stores the data for us.
          </li>
          <li>
            Some course pages have videos from YouTube. Nothing is sent to YouTube until you press
            Play. Then YouTube receives your network address and the name of this website, and may
            store information on your device. YouTube's own privacy policy applies.
          </li>
        </ul>

        <h2>Your choices</h2>
        <p>
          You can ask the school to correct or delete your details. Contact the school the way you
          normally do.
        </p>

        <p className="muted">Last updated: {UPDATED}</p>
      </div>
    </PageFrame>
  );
}
