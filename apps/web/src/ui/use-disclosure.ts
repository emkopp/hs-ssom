// What a button that opens something in the header does: the menu, and the account's panel
// (docs/design/header-and-footer.md "The menu"). It is open at the address it was opened at
// only, and Escape, a press outside, and the focus leaving close it.
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FocusEvent } from 'react';

export function useDisclosure<Container extends HTMLElement>() {
  const address = useRouterState({ select: (state) => state.location.href });
  // It belongs to the address it was opened at, so Back and Forward close it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  if (openAt !== null && openAt !== address) setOpenAt(null);
  const open = openAt === address;
  const container = useRef<Container>(null);
  const button = useRef<HTMLButtonElement>(null);
  const contentId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Heard before anything else, so that an open note does not close too.
      event.stopPropagation();
      setOpenAt(null);
      button.current?.focus();
    };
    // Nothing is prevented or moved: what was pressed works as usual.
    const onPress = (event: Event) => {
      if (!container.current?.contains(event.target as Node)) setOpenAt(null);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPress, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPress, true);
    };
  }, [open]);

  // Moving on past the last item, or back past the button, closes it. Safari names no next
  // element when a button is tapped, which must not close it.
  const onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (open && next instanceof Element && !container.current?.contains(next)) setOpenAt(null);
  };

  return {
    open,
    container,
    button,
    contentId,
    onBlur,
    toggle: () => setOpenAt(open ? null : address),
    close: () => setOpenAt(null),
  };
}
