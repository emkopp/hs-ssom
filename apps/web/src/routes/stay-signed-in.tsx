// /signed-in: right after a sign-in, asks whether to keep it
// (docs/specs/021-installable-app, FR-011 and FR-029 to FR-031; docs/design/installable-app.md
// "The question"). The words are the owner's: spec.md "Wording". The address holds nothing
// about the person, the sign-in, or the answer.
import type { Me } from '@hs-ssom/shared';
import { Navigate, useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { Auth } from '../auth/auth.ts';
import '../features/account/account.css';
import { useKeepingRefused } from '../features/account/staff-rule.ts';
import { pageTitle } from '../ui/school.ts';
import { arrivalFor } from './arrival.tsx';
import { SignedInPage } from './signed-in.tsx';

/**
 * Asks only someone with an ordinary sign-in of their own, and on production not staff. Both answers replace this step in
 * the history, so Back does not return here.
 */
function Question({ auth, account }: { auth: Auth; account: Me }) {
  const navigate = useNavigate();
  const kept = useSyncExternalStore(auth.subscribe, auth.kept);
  const [failed, setFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const sentence = useId();
  const refused = useKeepingRefused(account);
  const asked = !kept && !account.session && !refused;
  // The keyboard starts on the title, so that no key press answers by accident.
  useEffect(() => {
    title.current?.focus();
  }, []);

  if (!asked) return <Navigate to={arrivalFor(account)} replace />;
  return (
    <>
      <h1 ref={title} tabIndex={-1}>
        Keep me signed in on this device?
      </h1>
      <p id={sentence}>For up to 7 days. Choose Not now on a device you share.</p>
      {failed && <p role="alert">This browser could not keep your sign-in.</p>}
      <div className="connect-actions">
        <button
          type="button"
          className="button-primary"
          aria-describedby={sentence}
          // Once kept, the rule above leads on.
          onClick={() => setFailed(!auth.setKept(true))}
        >
          Yes
        </button>
        <button
          type="button"
          aria-describedby={sentence}
          onClick={() => void navigate({ to: arrivalFor(account), replace: true })}
        >
          Not now
        </button>
      </div>
    </>
  );
}

export function StaySignedInRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage navigate={navigate} title={pageTitle('Signing in')} heading={<h1>Signing in</h1>}>
      {(auth, account) => <Question auth={auth} account={account} />}
    </SignedInPage>
  );
}
