// What the script has to know about the window. The two widths are also in irenaeus.css,
// and must stay the same there.
import { useCallback, useSyncExternalStore } from 'react';

/** The chapter and its topic in one column. */
export const ONE_COLUMN = '(max-width: 50em)';
/** The chapter bar shows its row of six, not the box. */
export const CHAPTER_ROW = '(min-width: 64em)';
export const LESS_MOTION = '(prefers-reduced-motion: reduce)';

/** Whether the window matches now. No, where there is no way to ask, as in the test's browser. */
export const matches = (query: string) => window.matchMedia?.(query).matches ?? false;

/** The same, kept up to date as the window changes. */
export function useMatches(query: string) {
  const subscribe = useCallback(
    (changed: () => void) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener('change', changed);
      return () => media?.removeEventListener('change', changed);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matches(query));
}
