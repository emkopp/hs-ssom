// Buttons for changes, and where the keyboard goes after one.
import { useEffect, useRef, type ReactNode, type Ref } from 'react';

/**
 * A small button. One that cannot be used is marked so instead of being "disabled", because
 * a browser takes the focus away from a disabled button: moving an item to the end of its
 * list would leave the keyboard nowhere.
 */
export function Action(props: {
  children: ReactNode;
  onClick: () => void;
  /** When the words on the button do not say what it acts on. */
  label?: string;
  unavailable?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const { children, onClick, label, unavailable = false, ref } = props;
  return (
    <button
      ref={ref}
      type="button"
      className="button-quiet"
      aria-label={label}
      aria-disabled={unavailable || undefined}
      onClick={() => {
        if (!unavailable) onClick();
      }}
    >
      {children}
    </button>
  );
}

/** For a button that a form takes the place of: it gets the focus back when the form closes. */
export function useFocusBack(formIsOpen: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(formIsOpen);
  useEffect(() => {
    if (wasOpen.current && !formIsOpen) button.current?.focus();
    wasOpen.current = formIsOpen;
  }, [formIsOpen]);
  return button;
}
