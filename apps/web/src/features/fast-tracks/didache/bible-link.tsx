// A link to a passage at the reader's Bible site, in a new tab.
import { createContext, useContext, type ReactNode } from 'react';
import { bibleUrl, labelOf, type BibleSite, type Passage } from './bible.ts';
import type { BibleRef } from './text.ts';

export const BibleSiteContext = createContext<BibleSite>('gateway');

export function BibleLink({ passage, children }: { passage: Passage; children?: ReactNode }) {
  const site = useContext(BibleSiteContext);
  return (
    <a className="bible" target="_blank" rel="noopener" href={bibleUrl(passage, site)}>
      {children ?? labelOf(passage)}
      <span className="sr"> (opens a Bible site)</span>
    </a>
  );
}

/** A row of references. One that the note opens with stands out. */
export function RefList({ refs }: { refs: readonly (Passage & { k?: BibleRef['k'] })[] }) {
  if (refs.length === 0) return null;
  return (
    <ul className="refs">
      {refs.map((ref) => (
        <li key={labelOf(ref)} className={ref.k ?? 'compare'}>
          <BibleLink passage={ref} />
        </li>
      ))}
    </ul>
  );
}
