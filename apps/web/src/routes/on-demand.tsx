// A page whose code and content are a file of their own, fetched only when it is opened.
import { useQuery } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { LoadAgain } from '../ui/load-again.tsx';

export function OnDemand(props: {
  queryKey: readonly string[];
  load: () => Promise<{ default: ComponentType }>;
  /** Shown above the waiting and failure messages, so the page has its heading throughout. */
  heading: string;
  /** For the column that the messages stand in. */
  className?: string;
}) {
  const page = useQuery({
    queryKey: props.queryKey,
    queryFn: props.load,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    // It is a file of this site, so a browser that says it is offline may still have it.
    networkMode: 'always',
  });
  if (page.data) {
    const Page = page.data.default;
    return <Page />;
  }
  const content = (
    <>
      <h1>{props.heading}</h1>
      {page.isError ? (
        <div className="with-load-again">
          <p role="alert">The page could not be loaded. Load it again.</p>
          <LoadAgain />
        </div>
      ) : (
        <p className="muted">Loading…</p>
      )}
    </>
  );
  return props.className ? <div className={props.className}>{content}</div> : content;
}
