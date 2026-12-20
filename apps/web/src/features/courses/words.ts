// How weeks and documents are named on the pages.
import type { Item, Section } from '@hs-ssom/shared';

/** For example "Week 3: Learning to listen". */
export const weekName = ({ title, topic }: Pick<Section, 'title' | 'topic'>) =>
  topic ? `${title}: ${topic}` : title;

/** A stored date, which has no time, in words. Read as UTC, so it is the same day everywhere. */
export const shownDate = (date: string, month: 'long' | 'short') =>
  new Date(date).toLocaleDateString('en-US', { month, day: 'numeric', timeZone: 'UTC' });

/** For example "PDF · 1.2 MB". */
export function documentKind({ fileType, size }: Item): string {
  const kind = fileType === 'pdf' ? 'PDF' : 'Word document';
  if (!size) return kind;
  const kilobytes = size / 1024;
  return kilobytes < 1000
    ? `${kind} · ${Math.max(1, Math.round(kilobytes))} KB`
    : `${kind} · ${(kilobytes / 1024).toFixed(1)} MB`;
}
