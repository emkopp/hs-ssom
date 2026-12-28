// Reading progress as plain data (docs/adr/0030-reading-progress-in-the-browser.md): the kept
// form of an entry, merging, completion, and the words of a count. No React and no browser, so
// that this can move to packages/shared when the API first uses it.
import { z } from 'zod';

/** The version of the kept form. It goes up with any change to the shape. */
const VERSION = 1;

// Exactly as "toISOString()" writes a time, so that comparing the text compares the times.
const time = z.iso.datetime({ precision: 3 });

const readSchema = z.strictObject({ v: z.literal(VERSION), read: z.boolean(), at: time });
const lastSchema = z.strictObject({ v: z.literal(VERSION), section: z.string().min(1), at: time });

/** Whether the reader marked a section as read, or undid that, and when. */
export type ReadEntry = z.infer<typeof readSchema>;
/** The last chapter the reader went to, and when. */
export type LastEntry = z.infer<typeof lastSchema>;

/** The entries of one account and fast track. */
export interface Entries {
  read: ReadonlyMap<string, ReadEntry>;
  last: LastEntry | null;
}

export const NOTHING: Entries = { read: new Map(), last: null };

/** "newer": written by a later version of the site. "damaged": not an entry at all. */
function readText<T>(schema: z.ZodType<T>, text: string): T | 'newer' | 'damaged' {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return 'damaged';
  }
  const version = (value as { v?: unknown } | null)?.v;
  if (typeof version === 'number' && version > VERSION) return 'newer';
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : 'damaged';
}

export const readReadText = (text: string) => readText(readSchema, text);
export const readLastText = (text: string) => readText(lastSchema, text);

/** The time of a new act: after the one it replaces, also when the clock was set back. */
export function actTime(replaced: string | undefined, now: Date): string {
  const stamp = now.toISOString();
  if (replaced === undefined || stamp > replaced) return stamp;
  return new Date(Date.parse(replaced) + 1).toISOString();
}

/** The later act wins. At the same time an undo wins. */
function laterRead(a: ReadEntry, b: ReadEntry): ReadEntry {
  if (a.at !== b.at) return a.at > b.at ? a : b;
  return a.read ? b : a;
}

/** The later one wins. At the same time the section name that sorts last. */
function laterLast(a: LastEntry | null, b: LastEntry | null): LastEntry | null {
  if (!a || !b) return a ?? b;
  if (a.at !== b.at) return a.at > b.at ? a : b;
  return a.section > b.section ? a : b;
}

/** Two sets of entries as one, the same in either order. */
export function merge(a: Entries, b: Entries): Entries {
  const read = new Map(a.read);
  for (const [section, entry] of b.read) {
    const mine = read.get(section);
    read.set(section, mine ? laterRead(mine, entry) : entry);
  }
  return { read, last: laterLast(a.last, b.last) };
}

/** When the latest of the stops was confirmed, or null while one of them is not read. */
export function completedAt(entries: Entries, stops: readonly string[]): string | null {
  let latest: string | null = null;
  for (const stop of stops) {
    const entry = entries.read.get(stop);
    if (!entry?.read) return null;
    if (latest === null || entry.at > latest) latest = entry.at;
  }
  return latest;
}

/** Such as "6 of 16 chapters read". The words are the owner's. */
export const countWords = (read: number, total: number, what: string) =>
  read === total ? `All ${total} ${what} read` : `${read} of ${total} ${what} read`;

/** The count on a part's button. */
export const partWords = (read: number, total: number) =>
  read === total ? 'All read' : `${read} of ${total} read`;
