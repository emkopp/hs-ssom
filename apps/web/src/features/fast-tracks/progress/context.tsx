// The progress of the person signed in, handed to a fast track's page. The route puts the provider
// around the page, so that a page never sees a key, the account, or the storage.
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import { openProgress, type ProgressStore } from './store.ts';

const Progress = createContext<ProgressStore | null>(null);

/** Opens its progress once: give it a new "key" to open another. */
export function ProgressProvider(props: {
  account: string | null;
  track: string;
  /** In a support view nothing is read or kept. */
  support: boolean;
  children: ReactNode;
}) {
  const [store] = useState(() => openProgress(props.account, props.track, props.support));
  return <Progress.Provider value={store}>{props.children}</Progress.Provider>;
}

export function useProgress() {
  const store = useContext(Progress);
  // A default would be one memory that everyone shares.
  if (!store) throw new Error('There is no ProgressProvider around this page.');
  const snapshot = useSyncExternalStore(store.subscribe, store.snapshot);
  return { ...snapshot, mark: store.mark, goneTo: store.goneTo };
}
