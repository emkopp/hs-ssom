// The check that a stored picture is a plain JPEG, and the removal of everything else from one
// (docs/specs/010-teach-and-weeks/research.md R8, FR-026). The page and the service share both.
import {
  PICTURE_MAX_BYTES,
  PICTURE_MAX_SIDE,
  storedPictureSize,
  withoutDetails,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import {
  DETAILS,
  END,
  FROM_CHROMIUM,
  FROM_WINDOWS,
  SCAN,
  START,
  frame,
  holdsSecret,
  jpeg,
  part,
} from '../support/jpeg.ts';

const from = (...all: number[][]) => Uint8Array.from(all.flat());

describe('taking the details out of a picture', () => {
  it.each(DETAILS)('takes out %s', (_what, made) => {
    const full = jpeg(made);
    expect(holdsSecret(full)).toBe(true);
    // The service refuses it as it is, whatever the page does.
    expect(storedPictureSize(full)).toBeUndefined();

    const plain = withoutDetails(full)!;
    expect(holdsSecret(plain)).toBe(false);
    expect(plain).toEqual(jpeg());
    expect(storedPictureSize(plain)).toEqual({ width: 16, height: 8 });
  });

  it.each([
    ['Chromium', FROM_CHROMIUM],
    ['Windows', FROM_WINDOWS],
  ])('keeps the picture of a real file from %s', (_what, file) => {
    expect(storedPictureSize(file)).toBeUndefined();
    const plain = withoutDetails(file)!;
    expect(storedPictureSize(plain)).toEqual({ width: 16, height: 8 });
    // The picture itself, from its data to the end, is as it was.
    const data = (bytes: Uint8Array) => {
      const all = Buffer.from(bytes);
      return all.subarray(all.lastIndexOf(Buffer.from([0xff, 0xda])));
    };
    expect(data(plain)).toEqual(data(file));
    expect(Buffer.from(plain).includes('JFIF')).toBe(false);
    // Doing it again changes nothing.
    expect(withoutDetails(plain)).toEqual(plain);
  });

  it('takes out details between the parts of a picture that is drawn in steps', () => {
    const steps = (note: number[]) =>
      from(START, frame(16, 8, 0xc2), SCAN, note, part(0xc4, [0]), SCAN, END);
    const plain = withoutDetails(steps(part(0xfe, [1, 2, 3])));
    expect(plain).toEqual(steps([]));
    expect(storedPictureSize(plain!)).toEqual({ width: 16, height: 8 });
  });

  it.each([
    ['nothing', new Uint8Array()],
    ['words', new TextEncoder().encode('not a picture')],
    ['a PNG', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ['half a JPEG', FROM_WINDOWS.slice(0, 300)],
    ['a JPEG without its end', FROM_WINDOWS.slice(0, -2)],
  ])('gives nothing for %s', (_what, file) => {
    expect(withoutDetails(file)).toBeUndefined();
    expect(storedPictureSize(file)).toBeUndefined();
  });
});

describe('a picture that may be stored', () => {
  it('may be as large as the limits, and no larger', () => {
    const side = PICTURE_MAX_SIDE;
    expect(storedPictureSize(jpeg({ width: side, height: side }))).toEqual({
      width: side,
      height: side,
    });
    expect(storedPictureSize(jpeg({ width: side + 1 }))).toBeUndefined();
    expect(storedPictureSize(jpeg({ height: side + 1 }))).toBeUndefined();
    expect(storedPictureSize(jpeg({ width: 0 }))).toBeUndefined();
    expect(storedPictureSize(jpeg({ height: 0 }))).toBeUndefined();

    const sized = (length: number) => {
      const around = from(START, frame(16, 8), SCAN, END).length;
      const data = Array<number>(length - around).fill(1);
      return from(START, frame(16, 8), SCAN, data, END);
    };
    expect(storedPictureSize(sized(PICTURE_MAX_BYTES))).toBeDefined();
    expect(storedPictureSize(sized(PICTURE_MAX_BYTES + 1))).toBeUndefined();
  });

  it.each([
    ['without a size', from(START, SCAN, END)],
    ['with two sizes', from(START, frame(16, 8), frame(9, 9), SCAN, END)],
    ['whose size comes after the picture', from(START, SCAN, frame(16, 8), END)],
    ['without a picture', from(START, frame(16, 8), END)],
    ['of a kind that browsers do not show', from(START, frame(16, 8, 0xc3), SCAN, END)],
    ['with a part that ends after the file', from(START, [0xff, 0xdb, 0xff, 0xff, 1], END)],
    ['with a part too short to be one', from(START, [0xff, 0xdb, 0, 1], frame(16, 8), SCAN, END)],
    ['with something before its parts', from(START, [1, 2, 3], frame(16, 8), SCAN, END)],
    ['with a byte after its end', jpeg({ after: [0] })],
  ])('is not one %s', (_what, file) => {
    expect(storedPictureSize(file)).toBeUndefined();
  });
});
