// A link to a passage at the reader's Bible site, in a new tab.
import { createContext, useContext, type ReactNode } from 'react';
import { bibleUrl, labelOf, type BibleSite, type Reference } from './bible.ts';

export const BibleSiteContext = createContext<BibleSite>('gateway');

export function BibleLink({ to, children }: { to: Reference; children?: ReactNode }) {
  const site = useContext(BibleSiteContext);
  return (
    <a className="ir-bible" target="_blank" rel="noopener" href={bibleUrl(to, site)}>
      {children ?? labelOf(to)}
      <span className="ir-sr"> (opens a Bible site)</span>
    </a>
  );
}

export function RefList({ refs }: { refs: readonly Reference[] }) {
  if (refs.length === 0) return null;
  return (
    <ul className="ir-refs">
      {refs.map((ref) => (
        <li key={labelOf(ref)}>
          <BibleLink to={ref} />
        </li>
      ))}
    </ul>
  );
}
