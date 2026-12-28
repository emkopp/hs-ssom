// Where reading progress is kept (docs/adr/0030-reading-progress-in-the-browser.md): one entry of
// the browser's storage for each section, and one for the last chapter. This is the only file
// that names a key or the storage. Nothing here is sent anywhere.
import {
  actTime,
  merge,
  NOTHING,
  readLastText,
  readReadText,
  type Entries,
  type LastEntry,
  type ReadEntry,
} from './progress.ts';

const PREFIX = 'fast-tracks.progress.';
const TRIAL = `${PREFIX}trial`;

/** Whether what the reader marks stays. "support": in a support view, where nothing does. */
export type Keeping = 'browser' | 'nowhere' | 'support';

export interface Snapshot {
  /** The sections marked as read. It may name some that the fast track no longer has. */
  read: ReadonlySet<string>;
  last: string | null;
  keeping: Keeping;
}

export interface ProgressStore {
  subscribe(listener: () => void): () => void;
  /** The same object until something changes. */
  snapshot(): Snapshot;
  /** Writes read or unread as the reader chose it. It never turns over what is stored. */
  mark(section: string, read: boolean): void;
  goneTo(section: string): void;
}

// What the storage did not take, by account and fast track. It lasts until the page is loaded
// again, also over a visit to another page of the site. An account and fast track that is here
// stays out of the storage for as long.
const unkept = new Map<string, Entries>();

/** What the storage holds under one account and fast track. */
function readStored(prefix: string): { entries: Entries; newer: boolean } {
  const storage = window.localStorage;
  const read = new Map<string, ReadEntry>();
  let last: LastEntry | null = null;
  let newer = false;
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(prefix)) continue;
    const name = key.slice(prefix.length);
    const text = storage.getItem(key) ?? '';
    const entry = name === 'last' ? readLastText(text) : readReadText(text);
    if (entry === 'newer') newer = true;
    else if (entry === 'damaged') continue;
    else if ('section' in entry) last = entry;
    else if (name.startsWith('read.')) read.set(name.slice('read.'.length), entry);
  }
  return { entries: { read, last }, newer };
}

/** Whether the storage takes anything, told by writing what is as long as an entry. */
function trial() {
  const entry: ReadEntry = { v: 1, read: false, at: new Date().toISOString() };
  window.localStorage.setItem(TRIAL, JSON.stringify(entry));
  window.localStorage.removeItem(TRIAL);
}

/**
 * The progress of one account in one fast track. A support view, and a sign-in without an
 * account ID, work from memory that goes with this object.
 */
export function openProgress(
  account: string | null,
  track: string,
  support: boolean,
): ProgressStore {
  const id = support || account === null ? null : `${account}.${track}`;
  const prefix = `${PREFIX}${id}.`;
  let keeping: Keeping = support ? 'support' : 'nowhere';
  let entries = NOTHING;

  if (id !== null) {
    let stored = NOTHING;
    try {
      const found = readStored(prefix);
      // Entries of a later version are neither used nor changed.
      if (!found.newer) {
        stored = found.entries;
        trial();
        keeping = 'browser';
      }
    } catch {
      // Blocked, or full. What could be read still shows.
    }
    if (unkept.has(id)) keeping = 'nowhere';
    if (keeping === 'nowhere') unkept.set(id, unkept.get(id) ?? NOTHING);
    entries = merge(stored, unkept.get(id) ?? NOTHING);
  }

  const view = (): Snapshot => ({
    read: new Set([...entries.read].filter(([, entry]) => entry.read).map(([name]) => name)),
    last: entries.last?.section ?? null,
    keeping,
  });
  let snapshot = view();
  const listeners = new Set<() => void>();

  /** Keeps one new entry in the storage, or in memory if the storage will not take it. */
  function write<E extends { at: string }>(
    name: string,
    mine: string | undefined,
    readOne: (text: string) => E | 'newer' | 'damaged',
    make: (at: string) => E,
  ): { entry: E; stored: boolean } {
    let replaced = mine;
    if (keeping === 'browser') {
      try {
        if (readStored(prefix).newer) throw new Error('A later version keeps progress here.');
        const text = window.localStorage.getItem(prefix + name);
        const found = text === null ? 'damaged' : readOne(text);
        if (typeof found === 'object' && (replaced === undefined || found.at > replaced)) {
          replaced = found.at;
        }
        const entry = make(actTime(replaced, new Date()));
        window.localStorage.setItem(prefix + name, JSON.stringify(entry));
        return { entry, stored: true };
      } catch {
        keeping = 'nowhere';
      }
    }
    return { entry: make(actTime(replaced, new Date())), stored: false };
  }

  /** Puts what was written into what is shown, and remembers what was not stored. */
  function apply(change: Entries, stored: boolean) {
    entries = merge(entries, change);
    if (!stored && id !== null) unkept.set(id, merge(unkept.get(id) ?? NOTHING, change));
    snapshot = view();
    listeners.forEach((listener) => listener());
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => snapshot,
    mark(section, read) {
      const { entry, stored } = write<ReadEntry>(
        `read.${section}`,
        entries.read.get(section)?.at,
        (text) => readReadText(text),
        (at) => ({ v: 1, read, at }),
      );
      apply({ read: new Map([[section, entry]]), last: null }, stored);
    },
    goneTo(section) {
      const { entry, stored } = write<LastEntry>(
        'last',
        entries.last?.at,
        (text) => readLastText(text),
        (at) => ({ v: 1, section, at }),
      );
      apply({ read: new Map(), last: entry }, stored);
    },
  };
}
