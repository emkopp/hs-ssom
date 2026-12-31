// A box that works at once, with a sentence under it: "Keep me signed in on this device"
// (docs/design/installable-app.md "The box"; the words are the owner's: spec 021 "Wording"),
// and "Keep my links private" (spec 023). Right after signing in, staying signed in is asked
// on a page of its own (routes/stay-signed-in.tsx).
import { useId, type ReactNode } from 'react';
import './keep.css';

export function Keep(props: {
  label: string;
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
        {props.label}
      </label>
      <p id={id} role="status">
        {props.note}
      </p>
    </div>
  );
}
