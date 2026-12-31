// /privacy: what the site collects and why. Anyone may read it, signed in or not, and
// Amazon requires its address before it allows signing in with Amazon. The wording is the
// owner's: docs/specs/006-amazon-sign-in/contracts/pages-and-text.md "Privacy page". Change it
// there too, and the date below.
//
// Three sentences differ between dev and production (docs/specs/015-open-sign-up, FR-007). Each
// is shown only once the settings say which this is, so that nothing untrue is shown while they
// load, or if they cannot. The page waits for nothing (plan D4).
import { useAuth, useEnvironment } from '../auth/use-auth.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle, SCHOOL_NAME } from '../ui/school.ts';
import { usePublicHeader } from './public-header.tsx';
import './privacy.css';

const UPDATED = '30 December 2026';
// The one address the owner allowed to be public, here and in the repository
// (docs/specs/015-open-sign-up, FR-008). No other may be added.
const CONTACT = 'info@hs-ssom.org';

export function PrivacyPage({ navigate }: { navigate: (url: string) => void }) {
  // Reads a sign-in kept in this tab, for the header and a support session's banner. The page
  // is shown without waiting for it.
  const { action } = usePublicHeader(useAuth(navigate));
  const environment = useEnvironment();
  return (
    <PageFrame title={pageTitle('Privacy')} action={action}>
      <h1>Privacy</h1>
      <div className="privacy">
        <p>
          This website belongs to {SCHOOL_NAME}.
          {environment === 'dev' && ' It is a trial site used by a small group of testers.'}
          {environment === 'prod' &&
            " It is for the school's students and staff, and for people who ask to join."}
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
            If you choose to add them, a picture of yourself, links to your pages on Facebook, X,
            LinkedIn, and Instagram, and whether those links are private. We keep only a small copy
            of the picture, without hidden details such as where it was taken.
          </li>
          {environment === 'dev' && (
            <li>
              Notes you saved here before 2027, when the site still had notes. We keep them, but the
              site no longer shows them.
            </li>
          )}
          <li>
            What the school records about your account: whether it is approved, your role, your
            class and year, the classes and semesters you completed, who changed these and when,
            visits by support staff, and when you connected Amazon.
          </li>
          <li>
            Technical records, such as when a request was made and whether it failed. They do not
            include your name or email address, and are deleted within 30 days. Amazon Web Services
            also keeps its own record of sign-in requests, with a network address and browser type.
            We cannot delete that record. If you write to {CONTACT}, your message and email address
            pass through Mailgun, an outside mail service.
          </li>
        </ul>

        <h2>What we use it for</h2>
        <p>
          To let you sign in, to decide what you may see, to show you your courses and what you
          completed, to show who you are, and to keep the site working. We do not sell it, show
          advertising, or use it to track you on other websites.
        </p>

        <h2>Who can see it</h2>
        <ul>
          <li>
            School administrators and support staff can see your name, email address, and account
            details. The people who run the site for the school can also reach the stored data and
            its backups.
          </li>
          <li>
            School support staff can look at the site as you see it, to help with a problem. Each
            visit is recorded. They do not see links that are private.
          </li>
          <li>
            Your picture takes the place of your initials on this site. Today it is shown only to
            you, school administrators, and support staff. We will change this page before anyone
            else can see it.
          </li>
          <li>
            Links to your pages are private until you turn that off. While they are private, this
            site shows them only to you. If you turn it off, school administrators and support staff
            can see them too. Nothing is sent to those other sites until someone opens a link.
          </li>
          <li>
            Other members cannot see your details.
            {environment === 'dev' && ' No one can see saved notes on the site.'}
          </li>
          <li>
            The site runs on Amazon Web Services in the United States, which stores the data for us.
          </li>
          <li>
            Some course pages have videos from YouTube. Nothing is sent to YouTube until you press
            Play. Then YouTube receives your network address and the name of this website, and may
            store information on your device. YouTube's own privacy policy applies.
          </li>
          <li>
            Some pages link to Bible passages on Bible Gateway or YouVersion, which belong to other
            companies. Nothing is sent to them until you open a link. Then their site opens in a new
            tab, receives your network address and the passage you chose, and may store information
            on your device. Their own privacy policies apply.
          </li>
          <li>
            If you choose which Bible site to use, the choice is kept only on your device, even
            after you sign out. It is not sent to the school. Clearing this site's data in your
            browser removes it.
          </li>
          <li>
            When you read a fast track, this site keeps on your device the last chapter you opened,
            which chapters you marked as read or unmarked, and when. It is kept with your account's
            ID, not your name, even after you sign out. It is not sent to the school. Someone else
            who uses the same browser could find it with some technical skill. Clearing this site's
            data in your browser removes it.
          </li>
          <li>
            If you choose to stay signed in on this device, this site keeps on your device a code
            that signs you in. It stops working 7 days after you signed in. Until then, anyone who
            can use that browser or app can use your account. Signing out removes it, and so does
            clearing this site’s data. If you do not, this site removes your sign-in when you close
            the tab. For up to an hour after you signed in, someone using the same browser may still
            get in without your password, unless you sign out.
          </li>
        </ul>

        <h2>Your choices</h2>
        <p>
          You can ask the school to correct or delete your details, also if you were never approved.
          Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. We may first write to the address of
          your account, to check that the request is yours.
        </p>
        <p>
          On Your account, you can change or remove your picture and links, and make your links
          private again, at any time. A school administrator can remove your picture, and links that
          are not private. Copies that we keep to recover from mistakes are gone up to 35 days after
          that.
        </p>
        <p>
          We then delete your account, your picture and links, and what the school recorded about
          you within 30 days. If you changed something in another person's account, their history
          keeps an ID for yours, without your name or address. Copies that we keep to recover from
          mistakes are gone up to 35 days after that. Course material you added stays with the
          school, unless you ask us to remove it. The site does not record who added it, so tell us
          which it is. We keep your account, or your request to join, until you ask us to delete it,
          also if it was declined or you never finished signing up.
        </p>

        <p className="muted">Last updated: {UPDATED}</p>
      </div>
    </PageFrame>
  );
}
