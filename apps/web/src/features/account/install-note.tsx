// How to put the site on a phone's home screen (docs/specs/021-installable-app, FR-010). The
// words are the owner's: spec.md "Wording". Not shown inside the app, where it is done.
import { insideApp } from '../../lib/installed.ts';

const IPHONE =
  'Open this site in Safari. Choose Share, then Add to Home Screen. ' +
  'Leave Open as Web App on, then choose Add. ' +
  'If you do not see Share, choose the three dots first.';

export function InstallNote() {
  if (insideApp()) return null;
  return (
    <section className="install-note">
      <h2>Put HS-SSOM on your phone</h2>
      <p>
        Add the school to your home screen, and it opens like an app. It needs an internet
        connection.
      </p>
      <h3>iPhone</h3>
      <p>{IPHONE}</p>
      <p>
        On an iPhone the app and Safari do not share anything. Sign in again in the app. Green
        checks you made in Safari do not show in the app, and removing the app removes the checks
        you made there.
      </p>
      <h3>Android</h3>
      <p>
        Open this site in Chrome. Choose the three dots, then Add to Home screen or Install app, and
        follow the steps.
      </p>
    </section>
  );
}
