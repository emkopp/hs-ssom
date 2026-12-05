import { useEffect } from 'react';

/** Names the browser tab after the page being shown. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
