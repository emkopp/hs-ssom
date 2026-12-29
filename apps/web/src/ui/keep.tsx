// The box "Keep me signed in on this device", and the box with its "Sign in again"
// (docs/design/installable-app.md "The box"). The words are the owner's: spec 021
// "Wording". The box always starts empty before signing in (FR-012).
import { useId, useState, type ReactNode } from 'react';
import type { SignInChoice } from '../auth/auth.ts';
import './keep.css';

const BEFORE_SIGN_IN = 'For up to 7 days. Leave this empty on a device you share.';

export function Keep(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What stands under the box, instead of what it says before signing in. */
  note?: ReactNode;
  /** The words under the box are spoken when they change. */
  announced?: boolean;
}) {
  const id = useId();
  return (
    <div className="keep">
      <label>
        <input
          type="checkbox"
          checked={props.checked}
          aria-describedby={id}
          onChange={(event) => props.onChange(event.target.checked)}
        />
        Keep me signed in on this device
      </label>
      <p id={id} role={props.announced ? 'status' : undefined}>
        {props.note === undefined ? BEFORE_SIGN_IN : props.note}
      </p>
    </div>
  );
}

export function SignInAgain(props: {
  auth: { signIn(choice: SignInChoice): void };
  /** The page's one main action, unless something else comes first. */
  primary?: boolean;
  label?: string;
}) {
  const [keep, setKeep] = useState(false);
  return (
    <>
      <Keep checked={keep} onChange={setKeep} />
      <button
        type="button"
        className={props.primary === false ? undefined : 'button-primary'}
        onClick={() => props.auth.signIn({ keep })}
      >
        {props.label ?? 'Sign in again'}
      </button>
    </>
  );
}
