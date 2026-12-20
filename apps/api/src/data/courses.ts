// Courses in DynamoDB (specs/005-course-management/data-model.md and
// specs/010-teach-and-weeks/data-model.md).
//
// A course's whole outline is one item with a version number, so every change to it is one
// write that succeeds only if nothing changed it since it was read.
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import {
  FILE_MAX_BYTES,
  downloadName,
  MAX_SECTION_ITEMS,
  OUTLINE_MAX_BYTES,
  UPLOAD_VALID_SECONDS,
  storedOutlineSchema,
  type FileType,
  type Item,
  type LinkUse,
  type SaveCourse,
  type SaveSyllabus,
  type Section,
  type StoredOutline,
  type TextBody,
} from '@hs-ssom/shared';
import { createHash } from 'node:crypto';
import { AppError } from '../lib/errors.ts';
import { isAcceptedFile } from '../lib/file-check.ts';
import { fileKey, pendingKey, type FileForm, type FileStore } from './files.ts';

export interface CourseId {
  classId: string;
  yearId: string;
}

export type Outline = StoredOutline;

export interface CourseStore {
  /**
   * Everything, unopened weeks too: whoever asks must pass it through "forReaders" for someone
   * who may only read. Empty, at version 0, until something is added.
   */
  outline(course: CourseId): Promise<Outline>;
  /** Replaces the sections and what is this week. Repeating a request with its key changes nothing. */
  saveOutline(
    input: CourseId & SaveCourse & { actorId: string; idempotencyKey: string },
  ): Promise<Outline>;
  /** The course's syllabus, open or not, or nothing until it is first saved. */
  syllabus(course: CourseId): Promise<StoredText | undefined>;
  /** Replaces a syllabus that has not changed since `version`, or writes the first at 0. */
  saveSyllabus(
    input: CourseId & SaveSyllabus & { actorId: string; idempotencyKey: string },
  ): Promise<{ version: number }>;
  /** A written text, or nothing when there is none. */
  text(course: CourseId, itemId: string): Promise<StoredText | undefined>;
  /** Adds a text to the end of a section, with its item. */
  addText(
    input: CourseId & {
      sectionId: string;
      title: string;
      body: TextBody;
      actorId: string;
      idempotencyKey: string;
    },
  ): Promise<{ id: string; version: number }>;
  /** Replaces the words of a text that has not changed since `version`. */
  saveText(
    input: CourseId & {
      itemId: string;
      version: number;
      body: TextBody;
      actorId: string;
      idempotencyKey: string;
    },
  ): Promise<{ version: number }>;
  /** Makes a signed form for one file to go into a section. Nothing is listed yet. */
  startUpload(
    input: CourseId & {
      sectionId: string;
      fileType: FileType;
      actorId: string;
      idempotencyKey: string;
    },
  ): Promise<FileForm & { uploadId: string }>;
  /** Checks an uploaded file and, if it is what it claims, adds it to the end of a section. */
  addDocument(
    input: CourseId & {
      sectionId: string;
      uploadId: string;
      title: string;
      actorId: string;
      idempotencyKey: string;
    },
  ): Promise<{ id: string; version: number }>;
  /**
   * A short-lived link to a document, or nothing for any other item. The caller must have found
   * the item in what the person may see. Only a PDF can be shown in a page.
   */
  documentLink(course: CourseId, item: Item, use: LinkUse): Promise<string | undefined>;
}

export interface StoredText {
  version: number;
  body: TextBody;
}

/** How long a request key is remembered. */
const IDEMPOTENCY_SECONDS = 24 * 60 * 60;

const changedMeanwhile = () =>
  new AppError(409, 'conflict', 'Something else changed this first. Please try again.');
const keyReused = () =>
  new AppError(409, 'idempotency_key_reused', 'This request key was already used.');
const invalid = () => new AppError(400, 'invalid_request', 'The request is not valid.');
const tooLarge = () =>
  new AppError(400, 'too_large', 'This class has too many long names to save.');

const courseKey = ({ classId, yearId }: CourseId) => `COURSE#${classId}#${yearId}`;
const outlineKey = (course: CourseId) => ({ pk: courseKey(course), sk: 'OUTLINE' });
const textKey = (course: CourseId, itemId: string) => ({
  pk: courseKey(course),
  sk: `TEXT#${itemId}`,
});
const syllabusKey = (course: CourseId) => ({ pk: courseKey(course), sk: 'SYLLABUS' });
const notAccepted = () =>
  new AppError(400, 'not_accepted', 'Only PDF and Word (.docx) files up to 10 MB can be added.');
const uploadKey = (course: CourseId, uploadId: string) => ({
  pk: courseKey(course),
  sk: `UPLOAD#${uploadId}`,
});
const notFound = (what: string) => new AppError(404, 'not_found', `There is no such ${what}.`);

/**
 * An ID that comes from the request's key, so that the same request always makes the same
 * one. Shaped like a random (version 4) UUID.
 */
function idFrom(actorId: string, idempotencyKey: string): string {
  const hex = createHash('sha256').update(`${actorId}\n${idempotencyKey}`).digest('hex');
  const variant = ((parseInt(hex.slice(16, 17), 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Every item that a change takes out of the outline. */
function removedItems(current: Section[], next: Section[]) {
  const kept = new Set(next.flatMap((section) => section.items.map((item) => item.id)));
  return current.flatMap((section) => section.items).filter((item) => !kept.has(item.id));
}

/** The sections to store: as in the request, with what it cannot say about items as it was. */
function merged(current: Section[], wanted: SaveCourse['sections']): Section[] {
  return wanted.map((section) => {
    const held = current.find((one) => one.id === section.id)?.items ?? [];
    return {
      ...section,
      // An item stays in its own section, and none can be made up here.
      items: section.items.map(({ id, title }) => {
        const item = held.find((one) => one.id === id);
        if (!item) throw invalid();
        return { ...item, title };
      }),
    };
  });
}

export function createCourseStore(options: {
  client: DynamoDBDocumentClient;
  tableName: string;
  files: FileStore;
  now?: () => Date;
}): CourseStore {
  const { client, tableName: TableName, files } = options;
  const now = options.now ?? (() => new Date());

  async function read(Key: { pk: string; sk: string }) {
    const { Item } = await client.send(new GetCommand({ TableName, Key, ConsistentRead: true }));
    return Item;
  }

  async function outline(course: CourseId): Promise<Outline> {
    const item = await read(outlineKey(course));
    return item
      ? storedOutlineSchema.parse(item)
      : { version: 0, thisWeek: null, syllabusOpen: false, sections: [] };
  }

  /** The words kept under a key: a text's or the syllabus's. */
  async function written(key: { pk: string; sk: string }): Promise<StoredText | undefined> {
    const item = await read(key);
    // Kept as a string, so that DynamoDB's limit on how deep a map may go does not apply.
    return item
      ? { version: Number(item.version), body: JSON.parse(String(item.body)) as TextBody }
      : undefined;
  }
  const text = (course: CourseId, itemId: string) => written(textKey(course, itemId));
  const syllabus = (course: CourseId) => written(syllabusKey(course));

  /**
   * Remembers a request by its key. `repeated` says whether it was already made, and refuses
   * a key that was used for a different request. `remember` is the write that records it,
   * to go in the same transaction as the change.
   */
  function request(actorId: string, idempotencyKey: string, content: unknown) {
    const key = { pk: `IDEM#${actorId}`, sk: idempotencyKey };
    const fingerprint = createHash('sha256').update(JSON.stringify(content)).digest('hex');
    const seconds = Math.floor(now().getTime() / 1000);
    return {
      async repeated() {
        const item = await read(key);
        // DynamoDB removes expired items late, so the time is compared here too.
        if (!item || Number(item.expiresAt) <= now().getTime() / 1000) return false;
        if (item.fingerprint !== fingerprint) throw keyReused();
        return true;
      },
      remember: {
        Put: {
          TableName,
          Item: { ...key, fingerprint, expiresAt: seconds + IDEMPOTENCY_SECONDS },
          ConditionExpression: 'attribute_not_exists(pk) OR expiresAt <= :now',
          ExpressionAttributeValues: { ':now': seconds },
        },
      },
    };
  }

  /** Writes the items together. A refusal means someone else changed one of them first. */
  async function transact(
    items: NonNullable<ConstructorParameters<typeof TransactWriteCommand>[0]['TransactItems']>,
  ): Promise<boolean> {
    try {
      await client.send(new TransactWriteCommand({ TransactItems: items }));
      return true;
    } catch (error) {
      if (error instanceof TransactionCanceledException) return false;
      throw error;
    }
  }

  /** A write's condition: that the item is still at `version`, where 0 is not there yet. */
  const stillAt = (version: number) =>
    version === 0
      ? { ConditionExpression: 'attribute_not_exists(pk)' }
      : {
          ConditionExpression: '#version = :previous',
          ExpressionAttributeNames: { '#version': 'version' },
          ExpressionAttributeValues: { ':previous': version },
        };

  /** Replaces the words kept under a key, if they are still at `version`. */
  async function saveWritten(
    key: { pk: string; sk: string },
    version: number,
    body: TextBody,
    asked: ReturnType<typeof request>,
  ): Promise<{ version: number }> {
    const done = async () => ({ version: (await written(key))?.version ?? version + 1 });
    const saved = await transact([
      {
        Put: {
          TableName,
          Item: { ...key, version: version + 1, body: JSON.stringify(body) },
          ...stillAt(version),
        },
      },
      asked.remember,
    ]);
    if (saved) return { version: version + 1 };
    // The same request may have been sent before, or twice at once.
    if (await asked.repeated()) return done();
    throw changedMeanwhile();
  }

  /** The write that replaces an outline, if it is not too large and still at `version`. */
  function putOutline(course: CourseId, version: number, next: Outline) {
    // As JSON it is a little larger than DynamoDB counts it, so this limit comes first.
    if (Buffer.byteLength(JSON.stringify(next)) > OUTLINE_MAX_BYTES) throw tooLarge();
    return {
      Put: {
        TableName,
        Item: { ...outlineKey(course), ...next },
        ...stillAt(version),
      },
    };
  }

  /**
   * Removes the texts and files of items that are gone. Nothing can reach them, so a failure
   * only leaves them behind. One delete each, because functions may not use batch writes.
   */
  async function removeContent(course: CourseId, gone: Section['items']) {
    const removals = gone.map(
      (item) => () =>
        item.kind === 'text'
          ? client.send(new DeleteCommand({ TableName, Key: textKey(course, item.id) }))
          : files.remove(fileKey(course.classId, course.yearId, item.id)),
    );
    for (let from = 0; from < removals.length; from += 25) {
      try {
        await Promise.all(removals.slice(from, from + 25).map((remove) => remove()));
      } catch {
        return;
      }
    }
  }

  /** The outline with one item added to the end of a section, or the reason it cannot be. */
  function withItem(current: Outline, sectionId: string, item: Section['items'][number]) {
    const section = current.sections.find((one) => one.id === sectionId);
    if (!section) throw notFound('section');
    if (section.items.length >= MAX_SECTION_ITEMS) throw invalid();
    return {
      ...current,
      version: current.version + 1,
      sections: current.sections.map((one) =>
        one === section ? { ...one, items: [...one.items, item] } : one,
      ),
    };
  }

  return {
    outline,
    syllabus,
    text,

    async saveSyllabus({ classId, yearId, version, body, actorId, idempotencyKey }) {
      const key = syllabusKey({ classId, yearId });
      const asked = request(actorId, idempotencyKey, [key.pk, key.sk, version, body]);
      return saveWritten(key, version, body, asked);
    },

    async saveOutline({ classId, yearId, actorId, idempotencyKey, ...change }) {
      const course = { classId, yearId };
      const { version, thisWeek, syllabusOpen, sections } = change;
      const asked = request(actorId, idempotencyKey, [classId, yearId, change]);
      if (await asked.repeated()) return outline(course);

      const current = await outline(course);
      if (current.version !== version) throw changedMeanwhile();
      const next = {
        version: version + 1,
        thisWeek,
        syllabusOpen,
        sections: merged(current.sections, sections),
      };
      if (!(await transact([putOutline(course, version, next), asked.remember]))) {
        // The same request may have been sent twice at once.
        if (await asked.repeated()) return outline(course);
        throw changedMeanwhile();
      }
      await removeContent(course, removedItems(current.sections, next.sections));
      return next;
    },

    async addText({ classId, yearId, sectionId, title, body, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const id = idFrom(actorId, idempotencyKey);
      const asked = request(actorId, idempotencyKey, [classId, yearId, sectionId, title, body]);
      const done = async () => ({ id, version: (await text(course, id))?.version ?? 1 });
      if (await asked.repeated()) return done();

      const current = await outline(course);
      const next = withItem(current, sectionId, { id, kind: 'text', title });
      const written = await transact([
        putOutline(course, current.version, next),
        {
          Put: {
            TableName,
            Item: { ...textKey(course, id), version: 1, body: JSON.stringify(body) },
            ConditionExpression: 'attribute_not_exists(pk)',
          },
        },
        asked.remember,
      ]);
      if (!written) {
        if (await asked.repeated()) return done();
        throw changedMeanwhile();
      }
      return { id, version: 1 };
    },

    async saveText({ classId, yearId, itemId, version, body, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const asked = request(actorId, idempotencyKey, [classId, yearId, itemId, version, body]);
      if (!(await asked.repeated()) && !(await text(course, itemId))) throw notFound('text');
      return saveWritten(textKey(course, itemId), version, body, asked);
    },

    async startUpload({ classId, yearId, sectionId, fileType, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const current = await outline(course);
      const section = current.sections.find((one) => one.id === sectionId);
      if (!section) throw notFound('section');
      if (section.items.length >= MAX_SECTION_ITEMS) throw invalid();

      // The same request key gives the same ID, so a retry does not leave two uploads.
      const uploadId = idFrom(actorId, idempotencyKey);
      const form = await files.uploadForm(pendingKey(uploadId), fileType);
      await client.send(
        new PutCommand({
          TableName,
          Item: {
            ...uploadKey(course, uploadId),
            uploaderId: actorId,
            sectionId,
            fileType,
            expiresAt: Math.floor(now().getTime() / 1000) + UPLOAD_VALID_SECONDS,
          },
        }),
      );
      return { uploadId, ...form };
    },

    async addDocument({ classId, yearId, sectionId, uploadId, title, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const id = idFrom(actorId, idempotencyKey);
      const asked = request(actorId, idempotencyKey, [classId, yearId, sectionId, uploadId, title]);
      const done = async () => ({ id, version: (await outline(course)).version });
      if (await asked.repeated()) return done();

      const current = await outline(course);
      // Refuses a full or missing section before any file is touched.
      withItem(current, sectionId, { id, kind: 'document', title });

      // Only the person who started the upload, for this section, within the hour.
      const upload = await read(uploadKey(course, uploadId));
      if (
        !upload ||
        upload.uploaderId !== actorId ||
        upload.sectionId !== sectionId ||
        Number(upload.expiresAt) <= now().getTime() / 1000
      ) {
        throw notAccepted();
      }
      const fileType = upload.fileType as FileType;
      const from = pendingKey(uploadId);
      const size = await files.size(from);
      if (
        size === undefined ||
        size > FILE_MAX_BYTES ||
        !(await isAcceptedFile(fileType, size, (start, end) => files.read(from, start, end)))
      ) {
        await files.remove(from).catch(() => undefined);
        throw notAccepted();
      }

      // A copy, so that a form that is still valid cannot change the file once it is checked.
      const to = fileKey(classId, yearId, id);
      await files.copy(from, to);
      const next = withItem(current, sectionId, { id, kind: 'document', title, fileType, size });
      const written = await transact([
        putOutline(course, current.version, next),
        { Delete: { TableName, Key: uploadKey(course, uploadId) } },
        asked.remember,
      ]);
      if (!written) {
        if (await asked.repeated()) return done();
        await files.remove(to).catch(() => undefined);
        throw changedMeanwhile();
      }
      await files.remove(from).catch(() => undefined);
      return { id, version: next.version };
    },

    async documentLink(course, item, use) {
      if (item.kind !== 'document' || !item.fileType) return undefined;
      if (use === 'view' && item.fileType !== 'pdf') throw invalid();
      return files.link(fileKey(course.classId, course.yearId, item.id), {
        use,
        name: downloadName(item.title, item.fileType),
        type: item.fileType,
      });
    },
  };
}
