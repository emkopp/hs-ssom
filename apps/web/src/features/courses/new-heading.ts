// When someone goes to another week, the keyboard and screen reader move to its heading, as
// they would on a new page. Arriving from elsewhere leaves the focus alone.
import { useEffect, useRef } from 'react';

let going = false;

/** Call when a link or button is about to show another week. */
export function goToHeading() {
  going = true;
}

/** For the page's main heading. `shown` says what it is the heading of. */
export function useNewHeading(shown: string) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!going) return;
    going = false;
    heading.current?.focus();
  }, [shown]);
  return { ref: heading, tabIndex: -1 };
}
