// Sign-in and devices: whether this sign-in is kept, and the way to change that
// (docs/specs/021-installable-app, FR-015; docs/design/installable-app.md "Your account"). It
// works at once, with no Save button. The words are the owner's: spec.md "Wording".
import { useState, useSyncExternalStore } from 'react';
import type { Auth } from '../../auth/auth.ts';
import { writtenDate } from '../../ui/dates.ts';
import { Keep } from '../../ui/keep.tsx';

const UNTIL_CLOSED = 'You are signed in until you close this tab or the app.';
const COULD_NOT = 'This browser could not keep your sign-in.';

export function StayingSignedIn({ auth }: { auth: Auth }) {
  const kept = useSyncExternalStore(auth.subscribe, auth.kept);
  const [failed, setFailed] = useState(false);
  // Only what is shown: the sign-in service decides when it ends.
  const until = kept ? auth.keptUntil() : null;

  const note = !kept
    ? `${failed ? `${COULD_NOT} ` : ''}${UNTIL_CLOSED}`
    : until && `You stay signed in here until ${writtenDate(until)}, unless you sign out.`;

  return (
    <section className="staying">
      <h2>Staying signed in</h2>
      <Keep
        label="Keep me signed in on this device"
        checked={kept}
        onChange={(keep) => setFailed(!auth.setKept(keep) && keep)}
        note={note}
      />
      <p>If you lose this device, tell the school. An administrator can pause your access.</p>
    </section>
  );
}
