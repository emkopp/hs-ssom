// The box "Keep me signed in on this device", on Your account
// (docs/design/installable-app.md "The box"). The words are the owner's: spec 021 "Wording".
// Right after signing in, the same is asked on a page of its own (routes/stay-signed-in.tsx).
import { useId, type ReactNode } from 'react';
import './keep.css';

export function Keep(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What stands under the box. It is spoken when it changes. */
  note: ReactNode;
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
      <p id={id} role="status">
        {props.note}
      </p>
    </div>
  );
}
