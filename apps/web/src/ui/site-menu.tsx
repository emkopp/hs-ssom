// The signed-in person's pages and the way out, in the header. In a narrow window they fold
// behind "Menu"; in a wide one they stand in a row. One set of links serves both, and the style
// file alone chooses (docs/design/header-and-footer.md "The menu"). It only chooses what to
// show: the API decides access.
import type { Ability } from '@hs-ssom/shared';
import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { MemberLinks } from './member-links.tsx';

export function SiteMenu(props: { abilities: readonly Ability[]; onSignOut: () => void }) {
  const address = useRouterState({ select: (state) => state.location.href });
  const path = useRouterState({ select: (state) => state.location.pathname });
  // The list belongs to the address it was opened at, so Back and Forward close it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  if (openAt !== null && openAt !== address) setOpenAt(null);
  const open = openAt === address;
  const menu = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();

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
      if (!menu.current?.contains(event.target as Node)) setOpenAt(null);
    };
    // A wider window has no button, and the row takes the list's place.
    const onResize = () => {
      if (button.current && getComputedStyle(button.current).display === 'none') setOpenAt(null);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPress, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  // Moving on past the last item, or back past "Menu", closes it. Safari names no next element
  // when a button is tapped, which must not close it.
  const onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (open && next instanceof Element && !menu.current?.contains(next)) setOpenAt(null);
  };

  const onChoose = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a');
    if (!open || !link) return;
    setOpenAt(null);
    // A new page starts at its top. On the same page the link is gone from sight.
    if (link.getAttribute('href') === path) button.current?.focus();
  };

  return (
    <nav ref={menu} className="site-menu" aria-label="Your pages" data-open={open} onBlur={onBlur}>
      <button
        ref={button}
        type="button"
        className="site-menu-button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpenAt(open ? null : address)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={open ? 'M5 5l14 14M19 5L5 19' : 'M3 6h18M3 12h18M3 18h18'} />
        </svg>
        Menu
      </button>
      <div className="site-menu-list" id={listId} onClick={onChoose}>
        <Link to="/" className="site-menu-home" activeOptions={{ exact: true }}>
          Home
        </Link>
        <MemberLinks abilities={props.abilities} />
        <div className="site-menu-end">
          <button type="button" onClick={props.onSignOut}>
            Sign out
          </button>
        </div>
      </div>
    </nav>
  );
}
