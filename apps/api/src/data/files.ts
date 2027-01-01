// Course documents and pictures in a private bucket (docs/specs/005-course-management/data-model.md,
// docs/specs/010-teach-and-weeks/data-model.md, ADR 0020).
//
// Files never pass through the API: the browser sends and fetches them with signed links
// that are made only after the caller's access has been checked. Keys hold IDs only.
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  type S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  FILE_LINK_SECONDS,
  FILE_MAX_BYTES,
  PICTURE_MAX_BYTES,
  type FileType,
  type LinkUse,
} from '@hs-ssom/shared';

/** What the bucket holds: documents, and the pictures of texts. */
export type StoredType = FileType | 'jpeg';

export const CONTENT_TYPES: Record<StoredType, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpeg: 'image/jpeg',
};

/** How long a browser may keep a picture that it has fetched. */
const PICTURE_KEPT_SECONDS = 24 * 60 * 60;

export interface FileForm {
  url: string;
  fields: Record<string, string>;
}

export interface FileStore {
  /** A signed form for sending one file of this kind to `key`, and nothing else. */
  uploadForm(key: string, type: StoredType): Promise<FileForm>;
  /** The size in bytes, or nothing when there is no such file. */
  size(key: string): Promise<number | undefined>;
  /** Bytes `start` up to, but not including, `end`. */
  read(key: string, start: number, end: number): Promise<Uint8Array>;
  copy(from: string, to: string): Promise<void>;
  remove(key: string): Promise<void>;
  /**
   * Every file whose key begins with `prefix`. Only the function that deletes classes has the
   * right to list (docs/specs/013-class-cleanup/research.md, R2).
   */
  list(prefix: string): Promise<{ key: string; size: number }[]>;
  /** A link that shows the file in a page, or saves it under `name`. */
  link(key: string, options: { use: LinkUse; name: string; type: FileType }): Promise<string>;
  /** A link that shows a picture in a page. */
  pictureLink(key: string): Promise<string>;
}

export const pendingKey = (uploadId: string) => `pending/${uploadId}`;
export const fileKey = (classId: string, yearId: string, itemId: string) =>
  `files/${classId}/${yearId}/${itemId}`;
/** A built class keeps its files under its own ID (spec 024). */
export const classFileKey = (offeringId: string, itemId: string) => `files/${offeringId}/${itemId}`;

/** The header that makes a browser save the file, with a name that is safe in a header. */
export function dispositionFor(use: LinkUse, name: string): string {
  if (use === 'view') return 'inline';
  const plain = name.replace(/[^A-Za-z0-9 ._-]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (one) => `%${one.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

export function createS3FileStore(options: { client: S3Client; bucket: string }): FileStore {
  const { client, bucket: Bucket } = options;
  return {
    async uploadForm(key, type) {
      const contentType = CONTENT_TYPES[type];
      const { url, fields } = await createPresignedPost(client, {
        Bucket,
        Key: key,
        Expires: FILE_LINK_SECONDS,
        Fields: { 'Content-Type': contentType },
        Conditions: [
          ['content-length-range', 1, type === 'jpeg' ? PICTURE_MAX_BYTES : FILE_MAX_BYTES],
          ['eq', '$Content-Type', contentType],
        ],
      });
      return { url, fields };
    },

    async size(key) {
      try {
        const head = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return head.ContentLength;
      } catch {
        // Without permission to list, S3 answers "forbidden" for a file that is not there.
        return undefined;
      }
    },

    async read(key, start, end) {
      const { Body } = await client.send(
        new GetObjectCommand({ Bucket, Key: key, Range: `bytes=${start}-${end - 1}` }),
      );
      if (!Body) throw new Error('No content.');
      return Body.transformToByteArray();
    },

    async copy(from, to) {
      await client.send(
        new CopyObjectCommand({ Bucket, Key: to, CopySource: `${Bucket}/${from}` }),
      );
    },

    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },

    async list(Prefix) {
      const found: { key: string; size: number }[] = [];
      let from: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken: from }),
        );
        for (const { Key, Size } of page.Contents ?? []) {
          if (Key !== undefined) found.push({ key: Key, size: Size ?? 0 });
        }
        from = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (from);
      return found;
    },

    link(key, { use, name, type }) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ResponseContentType: CONTENT_TYPES[type],
          ResponseContentDisposition: dispositionFor(use, name),
        }),
        { expiresIn: FILE_LINK_SECONDS },
      );
    },

    pictureLink(key) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ResponseContentType: CONTENT_TYPES.jpeg,
          ResponseContentDisposition: 'inline',
          ResponseCacheControl: `private, max-age=${PICTURE_KEPT_SECONDS}`,
        }),
        { expiresIn: FILE_LINK_SECONDS },
      );
    },
  };
}

/** LOCAL ONLY. Keeps files in memory, for development and tests (research R8). */
export function createMemoryFileStore(): FileStore & {
  put(key: string, bytes: Uint8Array): void;
  get(key: string): Uint8Array | undefined;
  keys(): string[];
} {
  const files = new Map<string, Uint8Array>();
  return {
    put: (key, bytes) => void files.set(key, bytes),
    get: (key) => files.get(key),
    keys: () => [...files.keys()],

    // The local server takes the form at this address (apps/api/src/local/server.ts).
    uploadForm: (key) => Promise.resolve({ url: '/api/local-files', fields: { key } }),
    size: (key) => Promise.resolve(files.get(key)?.length),
    read(key, start, end) {
      const bytes = files.get(key);
      return bytes ? Promise.resolve(bytes.slice(start, end)) : Promise.reject(new Error('None.'));
    },
    copy(from, to) {
      const bytes = files.get(from);
      if (!bytes) return Promise.reject(new Error('None.'));
      files.set(to, bytes);
      return Promise.resolve();
    },
    remove: (key) => Promise.resolve(void files.delete(key)),
    list: (prefix) =>
      Promise.resolve(
        [...files]
          .filter(([key]) => key.startsWith(prefix))
          .map(([key, bytes]) => ({ key, size: bytes.length })),
      ),
    link: (key, { use, name }) =>
      Promise.resolve(
        `/api/local-files/${key}?${new URLSearchParams({ disposition: dispositionFor(use, name) })}`,
      ),
    pictureLink: (key) => Promise.resolve(`/api/local-files/${key}?picture=1`),
  };
}
