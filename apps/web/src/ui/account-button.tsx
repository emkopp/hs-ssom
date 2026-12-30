// The round button at the right of the header, and its panel: whose account this is, the way to
// "Your account", and "Sign out" (docs/specs/023-account-and-navigation/contracts/screens.md
// "Part 1"). In a support view it speaks of the person or role viewed only. It is given plain
// values and knows nothing of how they are read.
import type { SupportSessionView } from '@hs-ssom/shared';
import { Link, useRouterState } from '@tanstack/react-router';
import { ROLE_NAMES } from '../features/admin/names.ts';
import { Face, usePicture } from './face.tsx';
import { initialsOf } from './initials.ts';
import { useDisclosure } from './use-disclosure.ts';

export function AccountButton(props: {
  /** null when there is none yet, undefined while it loads or cannot be read. */
  name: string | null | undefined;
  session: SupportSessionView | undefined;
  onSignOut: () => void;
  pictureUrl: string | undefined;
  onRenewPicture: () => void;
  /** An approved person, outside a support view: their circle leads to "Your picture". */
  mayChangePicture: boolean;
}) {
  const { name, session, onSignOut } = props;
  const path = useRouterState({ select: (state) => state.location.pathname });
  const { open, container, button, contentId, onBlur, toggle, close } =
    useDisclosure<HTMLDivElement>();
  const role = session?.role;
  // A role that is viewed has no person, whatever the account holds.
  const letters = role ? '' : initialsOf(name);
  const picture = usePicture(role ? undefined : props.pictureUrl, props.onRenewPicture);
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
        aria-label={letters && !picture.shown ? `Your account, ${letters}` : 'Your account'}
        aria-expanded={open}
        aria-controls={contentId}
        // On either of the account's pages.
        data-here={path === '/account' || path === '/account/devices'}
        onClick={toggle}
      >
        <Face letters={letters} picture={picture} />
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
          {props.mayChangePicture ? (
            <Link
              to="/account"
              hash="your-picture"
              className="account-picture"
              // With the initials while they show, as they are what is read in the circle.
              aria-label={
                letters && !picture.shown
                  ? `Change your picture, ${letters}`
                  : 'Change your picture'
              }
              onClick={close}
            >
              <Face letters={letters} picture={picture} size="large" />
              <span className="account-pencil" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="16" height="16">
                  <path
                    fill="currentcolor"
                    d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25Zm17.7-10.2a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z"
                  />
                </svg>
              </span>
            </Link>
          ) : (
            <Face letters={letters} picture={picture} size="large" />
          )}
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
