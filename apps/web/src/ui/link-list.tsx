// Links to a person's pages elsewhere, as a list. A link opens in a new tab, and the other
// site is not told where it was opened from (docs/specs/023-account-and-navigation FR-015).
import { LINK_NAMES, LINK_SERVICES, type LinkService, type ProfileLinks } from '@hs-ssom/shared';
import type { ReactNode } from 'react';
import '../styles/account-part.css';

export function LinkList(props: {
  links: ProfileLinks;
  /** What can be done with one, such as removing it. */
  action?: ((service: LinkService) => ReactNode) | undefined;
}) {
  const { links, action } = props;
  return (
    <ul className="done-list">
      {LINK_SERVICES.filter((service) => links[service]).map((service) => (
        <li key={service} className="card">
          <p>{LINK_NAMES[service]}</p>
          <p>
            <a href={links[service]} target="_blank" rel="noopener noreferrer">
              {links[service]}
            </a>
          </p>
          {action?.(service)}
        </li>
      ))}
    </ul>
  );
}
