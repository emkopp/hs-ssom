// Where a picture is kept, and how deletion asks the bucket for it
// (docs/specs/023-account-and-navigation/contracts/pictures.md). Nothing here reaches AWS.
import { describe, expect, it } from 'vitest';
import { createPictureObjects, pictureKey } from '../../src/data/person-pictures.ts';

const fake = (answer: () => unknown) => {
  const sent: { name: string; input: unknown }[] = [];
  const objects = createPictureObjects(
    {
      async send(command: { constructor: { name: string }; input: unknown }) {
        sent.push({ name: command.constructor.name, input: command.input });
        return answer();
      },
    },
    'made-up',
  );
  return { objects, sent };
};
const failing = (name: string) => () => {
  throw Object.assign(new Error(name), { name });
};

describe("a person's picture", () => {
  it('is kept under a one-way code of the ID, with no name', () => {
    // SHA-256 of "abc".
    expect(pictureKey('abc')).toBe(
      'people/ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('is asked for and removed by that name', async () => {
    const t = fake(() => ({}));
    expect(await t.objects.has('abc')).toBe(true);
    await t.objects.remove('abc');
    const at = { Bucket: 'made-up', Key: pictureKey('abc') };
    expect(t.sent).toEqual([
      { name: 'HeadObjectCommand', input: at },
      { name: 'DeleteObjectCommand', input: at },
    ]);
  });

  it('is not there only when the bucket says so', async () => {
    expect(await fake(failing('NotFound')).objects.has('abc')).toBe(false);
    await expect(fake(failing('Forbidden')).objects.has('abc')).rejects.toThrow('Forbidden');
    await expect(fake(failing('NoSuchBucket')).objects.has('abc')).rejects.toThrow();
  });
});
