// The small square copy of a chosen picture, the only thing of it that is sent
// (docs/specs/023-account-and-navigation/contracts/pictures.md "In the Browser"). It holds
// nothing of the file but what can be seen.
import {
  PICTURE_FILE_MAX_BYTES,
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_MAX_SIDE,
} from '@hs-ssom/shared';
import { PICTURE_TYPES, plainJpeg, readPicture, whiteCanvas } from '../teach/redraw.ts';

/** From good to less good, until the copy is small enough. */
const QUALITIES = [0.85, 0.7, 0.5, 0.35, 0.2];
const LIMITS = { maxBytes: PROFILE_PICTURE_MAX_BYTES, maxSide: PROFILE_PICTURE_MAX_SIDE };
const UNREADABLE = 'This picture could not be read. Try a JPEG or PNG.';

export interface Square {
  /** What was drawn, to show before it is saved. */
  canvas: HTMLCanvasElement;
  /** The JPEG in base64, as it is sent. */
  jpeg: string;
}

/** The middle square of the picture, or what is wrong with the file. */
export async function squareOf(file: File): Promise<Square | { problem: string }> {
  if (file.size > PICTURE_FILE_MAX_BYTES) return { problem: 'This picture is larger than 10 MB.' };
  const picture = PICTURE_TYPES.includes(file.type) ? await readPicture(file) : undefined;
  if (!picture) return { problem: UNREADABLE };
  try {
    const side = Math.min(picture.width, picture.height);
    const size = Math.max(1, Math.min(PROFILE_PICTURE_MAX_SIDE, side));
    const drawing = whiteCanvas(size, size);
    if (!drawing) return { problem: UNREADABLE };
    const left = (picture.width - side) / 2;
    const top = (picture.height - side) / 2;
    drawing.pen.drawImage(picture, left, top, side, side, 0, 0, size, size);
    const jpeg = await plainJpeg(drawing.canvas, QUALITIES, LIMITS);
    if (!jpeg) return { problem: UNREADABLE };
    let binary = '';
    for (const byte of jpeg.bytes) binary += String.fromCharCode(byte);
    return { canvas: drawing.canvas, jpeg: btoa(binary) };
  } finally {
    picture.close();
  }
}
