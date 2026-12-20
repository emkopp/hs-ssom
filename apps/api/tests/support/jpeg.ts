// JPEG files for tests. None holds a real picture or a real place: they are a plain orange
// square from two programs, and files put together here in the way that others write them.

const bytesOf = (base64: string) => Uint8Array.from(Buffer.from(base64, 'base64'));
const words = (text: string) => [...Buffer.from(text, 'latin1')];

/** 16 by 8 pixels, saved by Chromium's canvas. It adds a color profile of its own. */
export const FROM_CHROMIUM = bytesOf(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAIABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABwj/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCkAJiLr//Z',
);

/** 16 by 8 pixels, saved by Windows. */
export const FROM_WINDOWS = bytesOf(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAIABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3iiiiv8+j+mz/2Q==',
);

/** One part of a JPEG: its kind, and what it holds. */
export const part = (kind: number, content: number[]) => {
  const length = content.length + 2;
  return [0xff, kind, length >> 8, length & 255, ...content];
};

export const frame = (width: number, height: number, kind = 0xc0) =>
  part(kind, [8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]);
export const START = [0xff, 0xd8];
export const END = [0xff, 0xd9];
const TABLES = [...part(0xdb, Array<number>(65).fill(1)), ...part(0xc4, Array<number>(18).fill(0))];
/** The picture's data, with the two ways in which 0xFF may be in it. */
export const SCAN = [...part(0xda, [1, 1, 0, 0, 63, 0]), 5, 0xff, 0, 6, 0xff, 0xd0, 7];

interface Made {
  width?: number;
  height?: number;
  /** Parts that go first, where programs put theirs. */
  details?: number[];
  /** What follows the end of the picture. */
  after?: number[];
}

/** Right in its form, which is all that the service looks at. */
export const jpeg = ({ width = 16, height = 8, details = [], after = [] }: Made = {}) =>
  Uint8Array.from([
    ...START,
    ...details,
    ...TABLES,
    ...frame(width, height),
    ...SCAN,
    ...END,
    ...after,
  ]);

export const SECRET = 'SECRET-PLACE';

/** What different programs and cameras add. Each holds SECRET. */
export const DETAILS: [what: string, made: Made][] = [
  ["a phone's place and camera", { details: part(0xe1, words(`Exif\0\0MM\0*${SECRET}`)) }],
  [
    "a photo editor's notes",
    { details: part(0xe1, words(`http://ns.adobe.com/xap/1.0/\0<x>${SECRET}</x>`)) },
  ],
  ["a news agency's caption", { details: part(0xed, words(`Photoshop 3.0\0${SECRET}`)) }],
  ['a comment', { details: part(0xfe, words(SECRET)) }],
  ['a color profile', { details: part(0xe2, words(`ICC_PROFILE\0${SECRET}`)) }],
  ['a small copy in the file header', { details: part(0xe0, words(`JFXX\0${SECRET}`)) }],
  ['a second picture after the first', { after: [...START, ...part(0xe1, words(SECRET)), ...END] }],
  ['a video after the picture', { after: words(`ftypmp42${SECRET}`) }],
];

export const holdsSecret = (bytes: Uint8Array) => Buffer.from(bytes).includes(SECRET);
