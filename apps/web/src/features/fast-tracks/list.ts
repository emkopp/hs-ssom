// The one list of fast tracks, newest first. The list page, the home page's banner, and the
// route /fast-tracks/$trackId all read it, so adding one changes nothing else. How to add one is
// in README.md beside this file.
import type { ComponentType } from 'react';

export interface FastTrack {
  /**
   * The last part of its address: lowercase letters, digits, and hyphens. Readers' progress is
   * kept under it, so it never changes once released.
   */
  id: string;
  title: string;
  /** One line, shown in the list and the banner. */
  description: string;
  /** Imports the page from the fast track's own folder, so that it is fetched only on opening. */
  load: () => Promise<{ default: ComponentType }>;
}

/** Newest first: the first one is the one that the banner features. */
export const FAST_TRACKS: readonly FastTrack[] = [
  {
    id: 'irenaeus',
    title: 'Irenaeus: Against Heresies',
    description:
      'Walk through an early defense of the faith, five books in nine stops, with notes and Bible links.',
    load: () => import('./irenaeus/irenaeus-page.tsx'),
  },
  {
    id: 'didache',
    title: 'The Didache',
    description:
      'Walk through an early church manual in sixteen stops, with notes and Bible links.',
    load: () => import('./didache/didache-page.tsx'),
  },
];
