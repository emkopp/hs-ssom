// Pictures in course texts (docs/specs/010-teach-and-weeks/research.md R8 and R9, and
// data-model.md "Bucket files").
//
// Every picture is stored as a JPEG with no optional parts, because those can hold where and
// with what a photo was taken. The browser takes them out after drawing the picture anew, and
// the service refuses a file that still has any, so this does not depend on the browser.
import { z } from 'zod';

/** The largest file a teacher may choose. */
export const PICTURE_FILE_MAX_BYTES = 10 * 1024 * 1024;
/** The largest picture that is stored. */
export const PICTURE_MAX_BYTES = 2 * 1024 * 1024;
/** The longest side of a stored picture, in pixels. */
export const PICTURE_MAX_SIDE = 1600;
/** The most pictures that one text may hold. */
export const MAX_PICTURES = 10;
/** The longest description for people who cannot see the picture. */
export const ALT_MAX_LENGTH = 250;
/** How long a picture waits for its text to be saved. */
export const PICTURE_VALID_SECONDS = 24 * 60 * 60;

/** What a teacher's page says before sending a picture: how large it is now. */
export const pictureRequestSchema = z.strictObject({ size: z.number().int().positive() });

/** A signed form for sending the picture, and a link that shows it while the text is written. */
export const pictureFormSchema = z.strictObject({
  id: z.guid(),
  url: z.string().min(1),
  fields: z.record(z.string(), z.string()),
  viewUrl: z.string().min(1),
});

/** Links to pictures, by their IDs. Each works for a few minutes. */
export const pictureLinksSchema = z.record(z.guid(), z.string().min(1));

export type PictureForm = z.infer<typeof pictureFormSchema>;
export type PictureLinks = z.infer<typeof pictureLinksSchema>;

// A JPEG is a list of parts. Each starts with 0xFF and a byte that says its kind, and most then
// give their length, which counts its own two bytes.
const START = 0xd8;
const END = 0xd9;
const SCAN = 0xda;
/** How the picture was compressed, which also gives its size: the three kinds browsers show. */
const FRAMES = [0xc0, 0xc1, 0xc2];
/** What drawing needs: compression tables, the restart interval, and the picture itself. */
const NEEDED = [0xc4, 0xdb, 0xdd, SCAN, ...FRAMES];

interface Part {
  kind: number;
  from: number;
  to: number;
}

/**
 * The parts between the start and the end of a JPEG, or nothing if it is not a whole one.
 * `end` is where the file should stop: some cameras put more pictures after it.
 */
function partsOf(bytes: Uint8Array): { parts: Part[]; end: number } | undefined {
  if (bytes[0] !== 0xff || bytes[1] !== START) return undefined;
  const parts: Part[] = [];
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) return undefined;
    // More of the same byte may come before the kind.
    if (bytes[at + 1] === 0xff) {
      at += 1;
      continue;
    }
    const kind = bytes[at + 1]!;
    if (kind === END) return { parts, end: at + 2 };
    if (at + 3 >= bytes.length) return undefined;
    const length = bytes[at + 2]! * 256 + bytes[at + 3]!;
    let to = at + 2 + length;
    if (length < 2 || to > bytes.length) return undefined;
    if (kind === SCAN) {
      // The picture's own data goes on until the next part. In it, 0xFF is followed by 0, or
      // by one of the eight restart marks.
      while (
        to < bytes.length &&
        !(
          bytes[to] === 0xff &&
          bytes[to + 1] !== 0 &&
          !(bytes[to + 1]! >= 0xd0 && bytes[to + 1]! <= 0xd7)
        )
      ) {
        to += 1;
      }
    }
    parts.push({ kind, from: at, to });
    at = to;
  }
  return undefined;
}

/** How large a stored picture may be. */
export interface PictureLimits {
  maxBytes: number;
  /** The longest side, in pixels. */
  maxSide: number;
}

/** Those of pictures in course texts. */
const COURSE_LIMITS: PictureLimits = { maxBytes: PICTURE_MAX_BYTES, maxSide: PICTURE_MAX_SIDE };

/** The size in pixels that a JPEG gives in its one frame, if that comes before the picture. */
function sizeOf(bytes: Uint8Array, parts: Part[], maxSide: number) {
  const frames = parts.filter(({ kind }) => FRAMES.includes(kind));
  const frame = frames[0];
  const scan = parts.findIndex(({ kind }) => kind === SCAN);
  if (!frame || frames.length > 1 || scan < parts.indexOf(frame)) return undefined;
  const { from, to } = frame;
  if (to - from < 10) return undefined;
  const height = bytes[from + 5]! * 256 + bytes[from + 6]!;
  const width = bytes[from + 7]! * 256 + bytes[from + 8]!;
  const fits = (side: number) => side >= 1 && side <= maxSide;
  return fits(width) && fits(height) ? { width, height } : undefined;
}

/**
 * The size of a JPEG that may be stored: whole, small enough, and with no optional parts and
 * nothing before or after it. Nothing for any other file.
 */
export function storedPictureSize(
  bytes: Uint8Array,
  { maxBytes, maxSide }: PictureLimits = COURSE_LIMITS,
): { width: number; height: number } | undefined {
  if (bytes.length > maxBytes) return undefined;
  const found = partsOf(bytes);
  if (!found || found.end !== bytes.length) return undefined;
  if (!found.parts.every(({ kind }) => NEEDED.includes(kind))) return undefined;
  return sizeOf(bytes, found.parts, maxSide);
}

/** The same picture with every optional part taken out, or nothing if it is not a JPEG. */
export function withoutDetails(bytes: Uint8Array): Uint8Array<ArrayBuffer> | undefined {
  const found = partsOf(bytes);
  if (!found) return undefined;
  const kept = found.parts.filter(({ kind }) => NEEDED.includes(kind));
  const length = kept.reduce((sum, { from, to }) => sum + to - from, 4);
  const plain = new Uint8Array(length);
  plain.set([0xff, START]);
  let at = 2;
  for (const { from, to } of kept) {
    plain.set(bytes.subarray(from, to), at);
    at += to - from;
  }
  plain.set([0xff, END], at);
  return plain;
}
