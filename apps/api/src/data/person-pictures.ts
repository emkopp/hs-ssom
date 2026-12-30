// Where a person's picture is kept: one object in the bucket of shared content, under a
// one-way code of their ID (ADR 0032; docs/specs/023-account-and-navigation/contracts/
// pictures.md). Nothing saves one yet: here is what deletion and restore need to find it.
import { DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';

/** The folder of the bucket that holds the pictures. */
export const PICTURES = 'people/';

export const pictureKey = (userId: string) =>
  `${PICTURES}${createHash('sha256').update(userId).digest('hex')}`;

export interface PictureObjects {
  /** Whether there is an object, whatever the person's record says. */
  has(userId: string): Promise<boolean>;
  /** Removing what is not there counts as done. */
  remove(userId: string): Promise<void>;
}

export function createPictureObjects(
  s3: { send(command: never): Promise<unknown> },
  bucket: string,
): PictureObjects {
  const send = (command: object) => s3.send(command as never);
  const at = (userId: string) => ({ Bucket: bucket, Key: pictureKey(userId) });
  return {
    async has(userId) {
      try {
        await send(new HeadObjectCommand(at(userId)));
        return true;
      } catch (error) {
        // Anything else, such as "forbidden", must not read as "no picture".
        if ((error as Error).name === 'NotFound') return false;
        throw error;
      }
    },
    async remove(userId) {
      await send(new DeleteObjectCommand(at(userId)));
    },
  };
}
