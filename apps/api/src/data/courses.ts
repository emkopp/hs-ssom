// Courses in DynamoDB (docs/specs/005-course-management/data-model.md and
// docs/specs/010-teach-and-weeks/data-model.md).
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
  PICTURE_MAX_BYTES,
  PICTURE_VALID_SECONDS,
  UPLOAD_VALID_SECONDS,
  picturesIn,
  storedOutlineSchema,
  storedPictureSize,
  type FileType,
  type Item,
  type LinkUse,
  type PictureAttrs,
  type PictureForm,
  type PictureLinks,
  type SaveCourse,
  type SaveSyllabus,
  type Section,
  type StoredOutline,
  type TextBody,
} from '@hs-ssom/shared';
import { createHash } from 'node:crypto';
import { AppError } from '../lib/errors.ts';
import { isAcceptedFile } from '../lib/file-check.ts';
import {
  classFileKey,
  fileKey,
  pendingKey,
  type FileForm,
  type FileStore,
  type StoredType,
} from './files.ts';

/** A course is that of a class and year level, or that of a built class (an offering). */
export type CourseId = { classId: string; yearId: string } | { offeringId: string };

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
  /** Makes a signed form for one picture, and a link to show it. No text holds it yet. */
  startPicture(input: CourseId & { actorId: string; idempotencyKey: string }): Promise<PictureForm>;
  /**
   * Short-lived links to the pictures of these texts. The caller must have found the texts in
   * what the person may see.
   */
  pictureLinks(course: CourseId, bodies: TextBody[]): Promise<PictureLinks>;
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

/** The IDs that name a course, and nothing else that came with them. */
const idsOf = (course: CourseId): string[] =>
  'offeringId' in course ? [course.offeringId] : [course.classId, course.yearId];
const courseOf = (input: CourseId): CourseId =>
  'offeringId' in input
    ? { offeringId: input.offeringId }
    : { classId: input.classId, yearId: input.yearId };
const courseKey = (course: CourseId) => `COURSE#${idsOf(course).join('#')}`;
const storedFile = (course: CourseId, itemId: string) =>
  'offeringId' in course
    ? classFileKey(course.offeringId, itemId)
    : fileKey(course.classId, course.yearId, itemId);
const outlineKey = (course: CourseId) => ({ pk: courseKey(course), sk: 'OUTLINE' });
const textKey = (course: CourseId, itemId: string) => ({
  pk: courseKey(course),
  sk: `TEXT#${itemId}`,
});
const syllabusKey = (course: CourseId) => ({ pk: courseKey(course), sk: 'SYLLABUS' });
const notAccepted = () =>
  new AppError(400, 'not_accepted', 'Only PDF and Word (.docx) files up to 10 MB can be added.');
const pictureNotAccepted = () =>
  new AppError(400, 'not_accepted', 'A picture in this text is not one that can be kept.');
const pictureMissing = () =>
  new AppError(400, 'picture_missing', 'A picture in this text is no longer available.');
const uploadKey = (course: CourseId, uploadId: string) => ({
  pk: courseKey(course),
  sk: `UPLOAD#${uploadId}`,
});
const notFound = (what: string) => new AppError(404, 'not_found', `There is no such ${what}.`);

/**
 * An ID that comes from the request's key, so that the same request always makes the same
 * one. Shaped like a random (version 4) UUID. A seed that differs gives another ID.
 */
function idFrom(actorId: string, idempotencyKey: string, ...seed: string[]): string {
  const from = [actorId, idempotencyKey, ...seed].join('\n');
  const hex = createHash('sha256').update(from).digest('hex');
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
      : { version: 0, thisWeek: null, syllabusOpen: false, every: 'week', sections: [] };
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

  const pictureKey = storedFile;
  /**
   * An upload's ID. It waits in one place for every course, so for a built class the class is
   * part of it: the same key on two classes must not be one upload.
   */
  const uploadIdFrom = (course: CourseId, actorId: string, idempotencyKey: string) =>
    idFrom(actorId, idempotencyKey, ...('offeringId' in course ? [course.offeringId] : []));

  /** The record of a file that this person may still add here, or nothing. */
  async function uploadOf(course: CourseId, uploadId: string, actorId: string) {
    const upload = await read(uploadKey(course, uploadId));
    return upload?.uploaderId === actorId && Number(upload.expiresAt) > now().getTime() / 1000
      ? { sectionId: upload.sectionId, fileType: upload.fileType as StoredType }
      : undefined;
  }

  /** Copies a new picture to the course's files, and refuses it if the copy is not as it must be. */
  async function movePicture(course: CourseId, { id, width, height }: PictureAttrs) {
    const [from, to] = [pendingKey(id), pictureKey(course, id)];
    if ((await files.size(from)) === undefined) throw pictureMissing();
    await files.copy(from, to);
    // The copy is checked, so that a form that is still valid cannot change it afterwards. One
    // byte over the limit is enough to see that it is too large.
    const size = storedPictureSize(await files.read(to, 0, PICTURE_MAX_BYTES + 1));
    if (size?.width === width && size.height === height) return;
    await Promise.allSettled([files.remove(to), files.remove(from)]);
    throw pictureNotAccepted();
  }

  /**
   * Gets the pictures of a text ready to be saved with it: moves those that are new, and gives
   * what is left to do. A text may only hold pictures that it held before, or that its writer
   * sent to this course within the day and has used nowhere else.
   */
  async function movePictures(
    course: CourseId,
    actorId: string,
    before: TextBody | undefined,
    after: TextBody,
  ) {
    const held = before ? picturesIn(before).map(({ id }) => id) : [];
    const wanted = picturesIn(after);
    const added = wanted.filter(({ id }) => !held.includes(id));
    const uploads = await Promise.all(added.map(({ id }) => uploadOf(course, id, actorId)));
    if (!uploads.every((upload) => upload?.fileType === 'jpeg')) throw pictureMissing();

    const moves = await Promise.allSettled(added.map((one) => movePicture(course, one)));
    const refused = moves.find((move) => move.status === 'rejected');
    if (refused) {
      await undo();
      throw refused.reason;
    }

    /** Takes back the copies. One whose upload is gone was just saved by another request. */
    async function undo() {
      await Promise.allSettled(
        added.map(async ({ id }) => {
          if (await read(uploadKey(course, id))) await files.remove(pictureKey(course, id));
        }),
      );
    }
    return {
      /** For the transaction that saves the text: each upload can be used only once. */
      use: added.map(({ id }) => ({
        Delete: {
          TableName,
          Key: uploadKey(course, id),
          ConditionExpression: 'attribute_exists(pk)',
        },
      })),
      undo,
      /** Nothing shows what is removed here, so a failure only leaves it behind. */
      async finish() {
        const dropped = held.filter((id) => !wanted.some((one) => one.id === id));
        await Promise.allSettled([
          ...added.map(({ id }) => files.remove(pendingKey(id))),
          ...dropped.map((id) => files.remove(pictureKey(course, id))),
        ]);
      },
    };
  }

  /** Replaces the words kept under a key, if they are still at `version`. */
  async function saveWritten(
    {
      course,
      key,
      actorId,
    }: { course: CourseId; key: { pk: string; sk: string }; actorId: string },
    version: number,
    body: TextBody,
    asked: ReturnType<typeof request>,
  ): Promise<{ version: number }> {
    const done = async () => ({ version: (await written(key))?.version ?? version + 1 });
    if (await asked.repeated()) return done();
    const before = await written(key);
    if ((before?.version ?? 0) !== version) throw changedMeanwhile();

    const pictures = await movePictures(course, actorId, before?.body, body);
    const saved = await transact([
      {
        Put: {
          TableName,
          Item: { ...key, version: version + 1, body: JSON.stringify(body) },
          ...stillAt(version),
        },
      },
      ...pictures.use,
      asked.remember,
    ]);
    if (!saved) {
      // The same request may have been sent twice at once.
      if (await asked.repeated()) return done();
      await pictures.undo();
      throw changedMeanwhile();
    }
    await pictures.finish();
    return { version: version + 1 };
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
    async function removeText(id: string) {
      const held = await text(course, id);
      await client.send(new DeleteCommand({ TableName, Key: textKey(course, id) }));
      const pictures = held ? picturesIn(held.body) : [];
      await Promise.all(pictures.map((one) => files.remove(pictureKey(course, one.id))));
    }
    const removals = gone.map(
      ({ kind, id }) =>
        () =>
          kind === 'text' ? removeText(id) : files.remove(pictureKey(course, id)),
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

    async saveSyllabus(input) {
      const { version, body, actorId, idempotencyKey } = input;
      const course = courseOf(input);
      const key = syllabusKey(course);
      const asked = request(actorId, idempotencyKey, [key.pk, key.sk, version, body]);
      return saveWritten({ course, key, actorId }, version, body, asked);
    },

    async saveOutline(input) {
      const { version, thisWeek, syllabusOpen, every, sections, actorId, idempotencyKey } = input;
      const course = courseOf(input);
      // The order of these fields is that of the request, which the fingerprint covers.
      const change: Record<string, unknown> = { ...input };
      for (const name of ['classId', 'yearId', 'offeringId', 'actorId', 'idempotencyKey']) {
        delete change[name];
      }
      const asked = request(actorId, idempotencyKey, [...idsOf(course), change]);
      if (await asked.repeated()) return outline(course);

      const current = await outline(course);
      if (current.version !== version) throw changedMeanwhile();
      const next = {
        version: version + 1,
        thisWeek,
        syllabusOpen,
        // Left out by every change but adding weeks, and by pages from before it existed.
        every: every ?? current.every,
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

    async addText(input) {
      const { sectionId, title, body, actorId, idempotencyKey } = input;
      const course = courseOf(input);
      const id = idFrom(actorId, idempotencyKey);
      const content = [...idsOf(course), sectionId, title, body];
      const asked = request(actorId, idempotencyKey, content);
      const done = async () => ({ id, version: (await text(course, id))?.version ?? 1 });
      if (await asked.repeated()) return done();

      const current = await outline(course);
      const next = withItem(current, sectionId, { id, kind: 'text', title });
      const outlinePut = putOutline(course, current.version, next);
      const pictures = await movePictures(course, actorId, undefined, body);
      const written = await transact([
        outlinePut,
        {
          Put: {
            TableName,
            Item: { ...textKey(course, id), version: 1, body: JSON.stringify(body) },
            ConditionExpression: 'attribute_not_exists(pk)',
          },
        },
        ...pictures.use,
        asked.remember,
      ]);
      if (!written) {
        if (await asked.repeated()) return done();
        await pictures.undo();
        throw changedMeanwhile();
      }
      await pictures.finish();
      return { id, version: 1 };
    },

    async saveText(input) {
      const { itemId, version, body, actorId, idempotencyKey } = input;
      const course = courseOf(input);
      const content = [...idsOf(course), itemId, version, body];
      const asked = request(actorId, idempotencyKey, content);
      if (!(await asked.repeated()) && !(await text(course, itemId))) throw notFound('text');
      const key = textKey(course, itemId);
      return saveWritten({ course, key, actorId }, version, body, asked);
    },

    async startUpload(input) {
      const { sectionId, fileType, actorId, idempotencyKey } = input;
      const course = courseOf(input);
      const current = await outline(course);
      const section = current.sections.find((one) => one.id === sectionId);
      if (!section) throw notFound('section');
      if (section.items.length >= MAX_SECTION_ITEMS) throw invalid();

      // The same request key gives the same ID, so a retry does not leave two uploads.
      const uploadId = uploadIdFrom(course, actorId, idempotencyKey);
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

    async addDocument(input) {
      const { sectionId, uploadId, title, actorId, idempotencyKey } = input;
      const course = courseOf(input);
      const id = idFrom(actorId, idempotencyKey);
      const content = [...idsOf(course), sectionId, uploadId, title];
      const asked = request(actorId, idempotencyKey, content);
      const done = async () => ({ id, version: (await outline(course)).version });
      if (await asked.repeated()) return done();

      const current = await outline(course);
      // Refuses a full or missing section before any file is touched.
      withItem(current, sectionId, { id, kind: 'document', title });

      // Only the person who started the upload, for this section, within the hour.
      const upload = await uploadOf(course, uploadId, actorId);
      if (!upload || upload.sectionId !== sectionId || upload.fileType === 'jpeg') {
        throw notAccepted();
      }
      const { fileType } = upload;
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
      const to = storedFile(course, id);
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
      return files.link(storedFile(course, item.id), {
        use,
        name: downloadName(item.title, item.fileType),
        type: item.fileType,
      });
    },

    async startPicture(input) {
      const { actorId, idempotencyKey } = input;
      const course = courseOf(input);
      const id = uploadIdFrom(course, actorId, idempotencyKey);
      const form = await files.uploadForm(pendingKey(id), 'jpeg');
      await client.send(
        new PutCommand({
          TableName,
          Item: {
            ...uploadKey(course, id),
            uploaderId: actorId,
            fileType: 'jpeg' satisfies StoredType,
            expiresAt: Math.floor(now().getTime() / 1000) + PICTURE_VALID_SECONDS,
          },
        }),
      );
      return { id, ...form, viewUrl: await files.pictureLink(pendingKey(id)) };
    },

    async pictureLinks(course, bodies) {
      const ids = bodies.flatMap(picturesIn).map(({ id }) => id);
      const link = async (id: string) => [id, await files.pictureLink(pictureKey(course, id))];
      return Object.fromEntries(await Promise.all(ids.map(link))) as PictureLinks;
    },
  };
}
