// The signed-in person's pages and the way out, in the header. In a narrow window they fold
// behind "Menu"; in a wide one they stand in a row. One set of links serves both, and the style
// file alone chooses (docs/design/header-and-footer.md "The menu"). It only chooses what to
// show: the API decides access.
import type { Ability } from '@hs-ssom/shared';
import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, type MouseEvent } from 'react';
import { MemberLinks } from './member-links.tsx';
import { useDisclosure } from './use-disclosure.ts';

export function SiteMenu(props: { abilities: readonly Ability[]; onSignOut: () => void }) {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const { open, container, button, contentId, onBlur, toggle, close } =
    useDisclosure<HTMLElement>();

  // A wider window has no button, and the row takes the list's place.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (button.current && getComputedStyle(button.current).display === 'none') close();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  const onChoose = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a');
    if (!open || !link) return;
    close();
    // A new page starts at its top. On the same page the link is gone from sight.
    if (link.getAttribute('href') === path) button.current?.focus();
  };

  return (
    <nav
      ref={container}
      className="site-menu"
      aria-label="Your pages"
      data-open={open}
      onBlur={onBlur}
    >
      <button
        ref={button}
        type="button"
        className="site-menu-button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={open ? 'M5 5l14 14M19 5L5 19' : 'M3 6h18M3 12h18M3 18h18'} />
        </svg>
        Menu
      </button>
      <div className="site-menu-list" id={contentId} onClick={onChoose}>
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
