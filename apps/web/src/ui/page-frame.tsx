// The frame every page shares: header, main area, and footer
// (docs/specs/008-bright-flame-branding/contracts/pages-and-text.md). Each page names itself and
// may put actions in the header, so the header does not need to know about sign-in.
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import dove from '../assets/dove.svg';
import { SupportBanner } from '../features/support/support-banner.tsx';
import { runtimeConfigQuery } from '../lib/config.ts';
import { LoadAgain } from './load-again.tsx';
import { SCHOOL_NAME } from './school.ts';
import { usePageTitle } from './use-page-title.ts';
import './page-frame.css';

export function PageFrame(props: {
  /** The browser tab's title. */
  title: string;
  /** Shown at the right of the header: a visitor's buttons, or a member's menu. */
  action?: ReactNode;
  /** For a page laid out wider than one column of text. */
  wide?: boolean;
  /** For a page made of bands that run from edge to edge. */
  bands?: boolean;
  /** The bar of the section's pages, from edge to edge below the header. */
  section?: ReactNode;
  children: ReactNode;
}) {
  const config = useQuery(runtimeConfigQuery);
  usePageTitle(props.title);
  const width = props.bands ? ' site-main-bands' : props.wide ? ' site-main-wide' : '';

  return (
    <div className="page">
      <header className="site-header">
        <Link to="/" className="site-mark" activeOptions={{ exact: true }}>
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
      {props.section}
      <main className={`site-main${width}`}>
        {/* Public pages still work without it; only sign-in needs the configuration. */}
        {config.isError && (
          <div className="with-load-again">
            <p role="alert">Sign-in is not available right now.</p>
            <LoadAgain />
          </div>
        )}
        {props.children}
      </main>
      <footer className="site-footer on-dark">
        {/* The year is by the reader's device, so that nobody has to change it. The style file
            shows one of the two names, as in the header. */}
        <p>
          © {new Date().getFullYear()} <span className="footer-wide">{SCHOOL_NAME}</span>
          <span className="footer-narrow">HS-SSOM</span>
        </p>
        <Link to="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
