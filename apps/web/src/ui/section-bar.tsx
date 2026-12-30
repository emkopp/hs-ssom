// The pages of a section, in one bar below the header, with the present one marked
// (docs/specs/023-account-and-navigation/contracts/screens.md "The Bar of a Section"). It knows
// nothing of roles: it is given the pages that the person may see. Its styles are in
// styles/option-bar.css.
import { Link, type LinkProps } from '@tanstack/react-router';

export interface SectionPage {
  to: NonNullable<LinkProps['to']>;
  title: string;
  /** The small line under the title. Hidden on a narrow screen. */
  line: string;
  /** For a page whose address is the start of the section's other addresses. */
  exact?: boolean;
  /** Beside the title, such as how many are waiting. */
  count?: string | undefined;
}

export function SectionBar({ name, pages }: { name: string; pages: readonly SectionPage[] }) {
  // One page alone is no choice.
  if (pages.length < 2) return null;
  return (
    <nav className="section-bar option-bar on-dark" aria-label={name}>
      {pages.map((page) => (
        <Link
          key={page.to}
          to={page.to}
          className="option"
          activeOptions={{ exact: page.exact ?? false }}
        >
          <span className="option-line">
            <span className="option-title">{page.title}</span>{' '}
            {page.count && <span className="option-count">{page.count}</span>}
          </span>{' '}
          <small>{page.line}</small>
        </Link>
      ))}
    </nav>
  );
}
