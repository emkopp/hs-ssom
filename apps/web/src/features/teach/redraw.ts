// Draws a chosen picture anew, smaller, before it is sent
// (docs/specs/010-teach-and-weeks/research.md R8). The new file holds nothing of the old one but what
// can be seen: not where a photo was taken, nor with what.
import {
  PICTURE_FILE_MAX_BYTES,
  PICTURE_MAX_SIDE,
  storedPictureSize,
  withoutDetails,
} from '@hs-ssom/shared';

export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** What is wrong with the chosen file, if it can be told before it is read. */
export function faultOf(file: File | undefined): string | undefined {
  if (!file) return 'Choose a picture.';
  if (!PICTURE_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, and WebP pictures can be added.';
  }
  return file.size > PICTURE_FILE_MAX_BYTES ? 'This picture is larger than 10 MB.' : undefined;
}

export interface Redrawn {
  file: Blob;
  width: number;
  height: number;
}

/** From good to less good. The next is tried only for a picture that is still too large. */
const QUALITIES = [0.85, 0.7, 0.5];

/** The picture as it will be stored, or nothing if the browser cannot read it. */
export async function redraw(chosen: Blob): Promise<Redrawn | undefined> {
  let picture: ImageBitmap;
  try {
    // Turned the right way up, as the photo's own details say.
    picture = await createImageBitmap(chosen, { imageOrientation: 'from-image' });
  } catch {
    return undefined;
  }
  try {
    const scale = Math.min(1, PICTURE_MAX_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const pen = canvas.getContext('2d');
    if (!pen) return undefined;
    // A JPEG has nothing see-through, which would otherwise turn black.
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);

    for (const quality of QUALITIES) {
      const drawn = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, 'image/jpeg', quality),
      );
      // Some browsers write details of their own into the new file.
      const plain = drawn && withoutDetails(new Uint8Array(await drawn.arrayBuffer()));
      // The same check as the service makes.
      const size = plain && storedPictureSize(plain);
      if (size) return { file: new Blob([plain], { type: 'image/jpeg' }), ...size };
    }
    return undefined;
  } finally {
    picture.close();
  }
}
