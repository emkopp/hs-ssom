// The frame every page shares: header, main area, and footer (contracts/brand.md "Page
// frame"). Each page names itself and may put one action in the header, so the header does
// not need to know about sign-in.
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import dove from '../assets/dove.svg';
import { SupportBanner } from '../features/support/support-banner.tsx';
import { runtimeConfigQuery } from '../lib/config.ts';
import { SCHOOL_NAME } from './school.ts';
import { usePageTitle } from './use-page-title.ts';
import './page-frame.css';

export function PageFrame(props: {
  /** The browser tab's title. */
  title: string;
  /** Shown at the right of the header. */
  action?: ReactNode;
  /** For a page laid out wider than one column of text. */
  wide?: boolean;
  children: ReactNode;
}) {
  const config = useQuery(runtimeConfigQuery);
  usePageTitle(props.title);

  return (
    <div className="page">
      <header className="site-header">
        <Link to="/" className="site-mark">
          {/* An empty "alt" tells screen readers to skip it: the name beside it says it. */}
          <img src={dove} alt="" width="44" height="44" />
          {/* The style file shows the name that fits the width of the screen. */}
          <span className="site-name-wide">
            <span className="site-name">Holy Spirit Supernatural</span>{' '}
            <span className="site-name-detail">School of Ministry</span>
          </span>
          <span className="site-name site-name-narrow">HS-SSOM</span>
        </Link>
        {props.action}
      </header>
      <SupportBanner />
      <main className={props.wide ? 'site-main site-main-wide' : 'site-main'}>
        {/* Public pages still work without it; only sign-in needs the configuration. */}
        {config.isError && <p role="alert">Sign-in is not available right now.</p>}
        {props.children}
      </main>
      <footer className="site-footer">
        <span>{SCHOOL_NAME}</span>
        <Link to="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
