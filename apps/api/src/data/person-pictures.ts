// Where a person's picture is kept: one object in the bucket of shared content, under a
// one-way code of their ID (ADR 0032; docs/specs/023-account-and-navigation/contracts/
// pictures.md). Deletion and restore find it by that code; the person's record says when it
// was saved.
//
// The object is written before the record names it, and removed before the record forgets
// it, so that a stop in between shows initials at worst.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import type { PutCommandInput } from '@aws-sdk/lib-dynamodb';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { FILE_LINK_SECONDS } from '@hs-ssom/shared';
import { createHash } from 'node:crypto';
import { AppError } from '../lib/errors.ts';
import {
  changedMeanwhile,
  noSuchPerson,
  tableTools,
  toPerson,
  type Item,
  type PeopleStoreOptions,
  type Person,
} from './people.ts';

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

/** How long a browser may keep a picture that it has fetched. */
const KEPT_SECONDS = 60 * 60;

/** The object as the service uses it. */
export interface PictureFiles extends PictureObjects {
  put(userId: string, jpeg: Uint8Array): Promise<void>;
  /** A link that shows the picture for a few minutes. */
  link(userId: string): Promise<string>;
}

export function createPictureFiles(client: S3Client, bucket: string): PictureFiles {
  const at = (userId: string) => ({ Bucket: bucket, Key: pictureKey(userId) });
  return {
    ...createPictureObjects(client, bucket),
    async put(userId, jpeg) {
      await client.send(
        new PutObjectCommand({ ...at(userId), Body: jpeg, ContentType: 'image/jpeg' }),
      );
    },
    link(userId) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          ...at(userId),
          ResponseContentType: 'image/jpeg',
          ResponseContentDisposition: 'inline',
          ResponseCacheControl: `private, max-age=${KEPT_SECONDS}`,
        }),
        { expiresIn: FILE_LINK_SECONDS },
      );
    },
  };
}

/** LOCAL ONLY. Keeps pictures with the other files in memory (files.ts). */
export function createMemoryPictureFiles(files: {
  put(key: string, bytes: Uint8Array): void;
  get(key: string): Uint8Array | undefined;
  remove(key: string): Promise<void>;
  pictureLink(key: string): Promise<string>;
}): PictureFiles {
  return {
    has: (userId) => Promise.resolve(files.get(pictureKey(userId)) !== undefined),
    put: (userId, jpeg) => Promise.resolve(files.put(pictureKey(userId), jpeg)),
    remove: (userId) => files.remove(pictureKey(userId)),
    link: (userId) => files.pictureLink(pictureKey(userId)),
  };
}

export interface PictureStore {
  link(userId: string): Promise<string>;
  /** For an approved person. The bytes have been checked. */
  save(input: {
    userId: string;
    jpeg: Uint8Array;
    idempotencyKey: string;
    /** Called when the object of a failed save could not be removed. */
    onCleanupFailed: () => void;
  }): Promise<Person>;
  /** Removing what is not there counts as done. */
  removeOwn(userId: string, idempotencyKey: string): Promise<void>;
  /** As removing one's own, with a record in the history. */
  removeByAdmin(input: { actorId: string; userId: string; idempotencyKey: string }): Promise<void>;
}

/** How often the record is written when something else changes it at the same moment. */
const TRIES = 3;

const notApproved = () => new AppError(403, 'forbidden', 'You do not have access to this.');

export function createPictureStore(
  options: PeopleStoreOptions & { files: PictureFiles },
): PictureStore {
  const { files } = options;
  const now = options.now ?? (() => new Date());
  const { read, unchanged, alreadyDone, fingerprintOf, rememberRequest, changeRecord, transact } =
    tableTools(options);

  async function current(userId: string): Promise<Item> {
    const item = await read(userId);
    if (!item) throw noSuchPerson();
    return item;
  }

  /**
   * Removes the object, always, and then takes the picture off the record. "actorId" is
   * another person only for an administrator's removal, which the history keeps.
   */
  async function remove(userId: string, actorId: string, requestKey: string, byAdmin: boolean) {
    const fingerprint = fingerprintOf(userId, byAdmin ? 'admin-picture-remove' : 'picture-remove');
    const repeated = () => alreadyDone(actorId, requestKey, fingerprint);
    // Before the object: a repeat must not remove a picture that was saved since.
    if (await repeated()) return;
    await current(userId);
    await files.remove(userId);
    const remember = rememberRequest(actorId, requestKey, fingerprint);
    for (let attempt = 0; attempt < TRIES; attempt += 1) {
      const item = await current(userId);
      let writes: PutCommandInput[] = [remember];
      if (item.picture !== undefined) {
        const next: Item = { ...item, version: Number(item.version) + 1 };
        delete next.picture;
        writes = [
          unchanged(next, item.version),
          ...(byAdmin ? [changeRecord(item, next, actorId, 'picture-remove')] : []),
          remember,
        ];
      }
      if ((await transact(writes)) || (await repeated())) return;
    }
    throw changedMeanwhile();
  }

  return {
    link: (userId) => files.link(userId),

    async save({ userId, jpeg, idempotencyKey, onCleanupFailed }) {
      const fingerprint = fingerprintOf(
        userId,
        'picture',
        createHash('sha256').update(jpeg).digest('hex'),
      );
      const repeated = () => alreadyDone(userId, idempotencyKey, fingerprint);
      if (await repeated()) return toPerson(await current(userId));
      let item = await read(userId);
      if (item?.status !== 'approved') throw notApproved();

      try {
        // Inside: a write whose answer was lost may still have stored the object.
        await files.put(userId, jpeg);
        for (let attempt = 0; attempt < TRIES; attempt += 1) {
          const next: Item = {
            ...item,
            picture: now().toISOString(),
            version: Number(item.version) + 1,
          };
          const written = await transact([
            unchanged(next, item.version),
            rememberRequest(userId, idempotencyKey, fingerprint),
          ]);
          if (written) return toPerson(next);
          if (await repeated()) return toPerson(await current(userId));
          item = await read(userId);
          if (item?.status !== 'approved') throw notApproved();
        }
        throw changedMeanwhile();
      } catch (error) {
        // No object may stay that no record names.
        try {
          if ((await read(userId))?.picture === undefined) await files.remove(userId);
        } catch {
          onCleanupFailed();
        }
        throw error;
      }
    },

    removeOwn: (userId, idempotencyKey) => remove(userId, userId, idempotencyKey, false),

    removeByAdmin: ({ actorId, userId, idempotencyKey }) =>
      remove(userId, actorId, idempotencyKey, true),
  };
}
