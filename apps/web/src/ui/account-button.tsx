// The round button at the right of the header, and its panel: whose account this is, the way to
// "Your account", and "Sign out" (docs/specs/023-account-and-navigation/contracts/screens.md
// "Part 1"). In a support view it speaks of the person or role viewed only. It is given plain
// values and knows nothing of how they are read.
import type { SupportSessionView } from '@hs-ssom/shared';
import { Link, useRouterState } from '@tanstack/react-router';
import { ROLE_NAMES } from '../features/admin/names.ts';
import { initialsOf } from './initials.ts';
import { useDisclosure } from './use-disclosure.ts';

/** The initials, or without any, a plain sign for a person. */
function Face({ letters, large }: { letters: string; large?: boolean }) {
  return (
    <span className={large ? 'face face-large' : 'face'} aria-hidden="true">
      {letters || (
        <svg viewBox="0 0 24 24">
          <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5Z" />
        </svg>
      )}
    </span>
  );
}

export function AccountButton(props: {
  /** null when there is none yet, undefined while it loads or cannot be read. */
  name: string | null | undefined;
  session: SupportSessionView | undefined;
  onSignOut: () => void;
}) {
  const { name, session, onSignOut } = props;
  const path = useRouterState({ select: (state) => state.location.pathname });
  const { open, container, button, contentId, onBlur, toggle, close } =
    useDisclosure<HTMLDivElement>();
  const role = session?.role;
  // A role that is viewed has no person, whatever the account holds.
  const letters = role ? '' : initialsOf(name);
  const shownName = role ? `${ROLE_NAMES[role]} role` : name === null ? 'No name yet' : name;

  const closeToButton = () => {
    close();
    button.current?.focus();
  };

  return (
    <div ref={container} className="account" onBlur={onBlur}>
      <button
        ref={button}
        type="button"
        className="account-button"
        aria-label={letters ? `Your account, ${letters}` : 'Your account'}
        aria-expanded={open}
        aria-controls={contentId}
        // On either of the account's pages.
        data-here={path === '/account' || path === '/account/devices'}
        onClick={toggle}
      >
        <Face letters={letters} />
      </button>
      <div
        id={contentId}
        className="account-panel"
        role="group"
        aria-label="Your account"
        hidden={!open}
      >
        <button type="button" className="account-close" aria-label="Close" onClick={closeToButton}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <div className="account-who">
          <Face letters={letters} large />
          {shownName && <p className="account-name">{shownName}</p>}
          {session && (
            <p className="account-note">
              {role
                ? 'You are viewing as this role. Sign out signs you out.'
                : 'You are viewing as this person. Sign out signs you out, not them.'}
            </p>
          )}
        </div>
        <div className="account-end">
          <Link
            to="/account"
            className="button"
            // Already there: the panel is gone from sight, so the focus goes back.
            onClick={path === '/account' ? closeToButton : close}
          >
            Your account
          </Link>
          <button type="button" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
