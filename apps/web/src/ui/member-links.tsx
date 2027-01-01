// The pages a member may open, as links. The header's menu and the home page's quick-links bar
// both use this, so they cannot differ. It only chooses what to show: the API decides access.
import type { Ability } from '@hs-ssom/shared';
import { Link, useRouterState, type LinkProps } from '@tanstack/react-router';

interface SitePage {
  to: NonNullable<LinkProps['to']>;
  title: string;
}

/** The pages besides Home that these abilities open. "Your account" is behind the round button. */
export function sitePages(abilities: readonly Ability[]): SitePage[] {
  const has = (ability: Ability) => abilities.includes(ability);
  const pages: (SitePage | false)[] = [
    has('fasttracks.view') && { to: '/fast-tracks', title: 'Fast Tracks' },
    has('notes.own') && { to: '/notes', title: 'Notes' },
    has('courses.view') && { to: '/courses', title: 'Courses' },
    has('courses.teach') && { to: '/teach', title: 'Teach' },
    has('admin.view') && { to: '/admin', title: 'Admin' },
    // Offered to anyone who can use at least one thing there, at the first such page.
    (has('support.impersonate') || has('architecture.view')) && {
      to: has('support.impersonate') ? '/support' : '/support/architecture',
      title: 'Support',
    },
  ];
  return pages.filter((page) => page !== false);
}

export function MemberLinks(props: {
  abilities: readonly Ability[];
  /** The home page's bar also has "Account", before the pages of those who run the school. */
  withAccount?: boolean;
}) {
  const pages = sitePages(props.abilities);
  const inClass = useRouterState({
    select: (state) => state.location.pathname.startsWith('/classes/'),
  });
  if (props.withAccount) {
    const at = pages.findIndex((page) => page.to === '/admin' || page.title === 'Support');
    pages.splice(at < 0 ? pages.length : at, 0, { to: '/account', title: 'Account' });
  }
  return pages.map((page) => (
    // A built class's pages are under /classes (spec 024), and are courses all the same.
    <Link
      key={page.to}
      to={page.to}
      {...(page.to === '/courses' && inClass ? { 'aria-current': 'page' as const } : {})}
    >
      {page.title}
    </Link>
  ));
}
