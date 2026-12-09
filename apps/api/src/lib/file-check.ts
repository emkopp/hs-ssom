// Checks that a stored file is what its kind says (research R4). Only the parts that show it
// are read: a PDF's first bytes, and a Word file's ZIP directory from the end of the file.
import { FILE_MAX_BYTES, type FileType } from '@hs-ssom/shared';

/** Reads bytes `start` up to, but not including, `end`. */
export type ReadRange = (start: number, end: number) => Promise<Uint8Array>;

const PDF_START = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
const WORD_PART = 'word/document.xml';
// The end record of a ZIP file is 22 bytes plus a comment of up to 65,535.
const END_RECORD_MAX = 22 + 0xffff;
// A directory larger than this is not a Word file we would accept.
const DIRECTORY_MAX_BYTES = 1024 * 1024;

const startsWith = (bytes: Uint8Array, start: number[]) =>
  bytes.length >= start.length && start.every((byte, at) => bytes[at] === byte);

/** The position of the last ZIP end record in `tail`, or -1. */
function endRecordAt(tail: Uint8Array): number {
  for (let at = tail.length - 22; at >= 0; at -= 1) {
    if (
      tail[at] === 0x50 &&
      tail[at + 1] === 0x4b &&
      tail[at + 2] === 0x05 &&
      tail[at + 3] === 0x06
    ) {
      // The record's own comment length must reach exactly the end of the file.
      const view = new DataView(tail.buffer, tail.byteOffset + at, 22);
      if (at + 22 + view.getUint16(20, true) === tail.length) return at;
    }
  }
  return -1;
}

async function isWord(size: number, read: ReadRange): Promise<boolean> {
  const tailStart = Math.max(0, size - END_RECORD_MAX);
  const tail = await read(tailStart, size);
  const at = endRecordAt(tail);
  if (at < 0) return false;

  const end = new DataView(tail.buffer, tail.byteOffset + at, 22);
  const entries = end.getUint16(10, true);
  const length = end.getUint32(12, true);
  const offset = end.getUint32(16, true);
  // 0xffff and 0xffffffff mean a ZIP64 file, which a document of this size does not need.
  if (entries === 0xffff || length === 0xffffffff || offset === 0xffffffff) return false;
  if (length === 0 || length > DIRECTORY_MAX_BYTES || offset + length > size) return false;

  const directory = await read(offset, offset + length);
  if (directory.length !== length) return false;
  const view = new DataView(directory.buffer, directory.byteOffset, directory.length);
  const name = new TextEncoder().encode(WORD_PART);

  let place = 0;
  for (let seen = 0; seen < entries; seen += 1) {
    if (place + 46 > directory.length || view.getUint32(place, true) !== 0x02014b50) return false;
    const nameLength = view.getUint16(place + 28, true);
    const extraLength = view.getUint16(place + 30, true);
    const commentLength = view.getUint16(place + 32, true);
    const first = place + 46;
    if (first + nameLength > directory.length) return false;
    const entry = directory.subarray(first, first + nameLength);
    if (entry.length === name.length && name.every((byte, at) => entry[at] === byte)) return true;
    place = first + nameLength + extraLength + commentLength;
  }
  return false;
}

/**
 * Whether a file of this size and kind may be added. A PDF must start with `%PDF-`. A Word
 * file must be a ZIP file that lists `word/document.xml`. Anything unreadable is refused.
 */
export async function isAcceptedFile(
  type: FileType,
  size: number,
  read: ReadRange,
): Promise<boolean> {
  if (!Number.isInteger(size) || size <= 0 || size > FILE_MAX_BYTES) return false;
  try {
    return type === 'pdf'
      ? startsWith(await read(0, Math.min(size, PDF_START.length)), PDF_START)
      : await isWord(size, read);
  } catch {
    return false;
  }
}
