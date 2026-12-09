// Courses in DynamoDB (specs/005-course-management/data-model.md).
//
// A course's whole outline is one item with a version number, so every change to it is one
// write that succeeds only if nothing changed it since it was read.
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import { MAX_SECTION_ITEMS, type SaveCourse, type Section, type TextBody } from '@hs-ssom/shared';
import { createHash } from 'node:crypto';
import { AppError } from '../lib/errors.ts';

export interface CourseId {
  classId: string;
  yearId: string;
}

export interface Outline {
  version: number;
  sections: Section[];
}

export interface CourseStore {
  /** Empty, at version 0, until something is added. */
  outline(course: CourseId): Promise<Outline>;
  /** Replaces the sections. Repeating a request with its key changes nothing. */
  saveOutline(
    input: CourseId & SaveCourse & { actorId: string; idempotencyKey: string },
  ): Promise<Outline>;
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

const courseKey = ({ classId, yearId }: CourseId) => `COURSE#${classId}#${yearId}`;
const outlineKey = (course: CourseId) => ({ pk: courseKey(course), sk: 'OUTLINE' });
const textKey = (course: CourseId, itemId: string) => ({
  pk: courseKey(course),
  sk: `TEXT#${itemId}`,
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
function removedItems(current: Section[], next: Section[]): string[] {
  const kept = new Set(next.flatMap((section) => section.items.map((item) => item.id)));
  return current
    .flatMap((section) => section.items)
    .filter((item) => item.kind === 'text' && !kept.has(item.id))
    .map((item) => item.id);
}

/** The sections to store: titles and order from the request, everything else as it was. */
function merged(current: Section[], wanted: SaveCourse['sections']): Section[] {
  return wanted.map((section) => {
    const held = current.find((one) => one.id === section.id)?.items ?? [];
    return {
      id: section.id,
      title: section.title,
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
  now?: () => Date;
}): CourseStore {
  const { client, tableName: TableName } = options;
  const now = options.now ?? (() => new Date());

  async function read(Key: { pk: string; sk: string }) {
    const { Item } = await client.send(new GetCommand({ TableName, Key, ConsistentRead: true }));
    return Item;
  }

  async function outline(course: CourseId): Promise<Outline> {
    const item = await read(outlineKey(course));
    return item
      ? { version: Number(item.version), sections: item.sections as Section[] }
      : { version: 0, sections: [] };
  }

  async function text(course: CourseId, itemId: string): Promise<StoredText | undefined> {
    const item = await read(textKey(course, itemId));
    // Kept as a string, so that DynamoDB's limit on how deep a map may go does not apply.
    return item
      ? { version: Number(item.version), body: JSON.parse(String(item.body)) as TextBody }
      : undefined;
  }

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

  const putOutline = (course: CourseId, version: number, next: Outline) => ({
    Put: {
      TableName,
      Item: { ...outlineKey(course), ...next },
      ...(version === 0
        ? { ConditionExpression: 'attribute_not_exists(pk)' }
        : {
            ConditionExpression: '#version = :previous',
            ExpressionAttributeNames: { '#version': 'version' },
            ExpressionAttributeValues: { ':previous': version },
          }),
    },
  });

  /**
   * Removes the texts of items that are gone. Nothing can reach them, so a failure only
   * leaves them behind. One delete each, because functions may not use batch writes.
   */
  async function removeTexts(course: CourseId, itemIds: string[]) {
    for (let from = 0; from < itemIds.length; from += 25) {
      const batch = itemIds.slice(from, from + 25);
      try {
        await Promise.all(
          batch.map((id) =>
            client.send(new DeleteCommand({ TableName, Key: textKey(course, id) })),
          ),
        );
      } catch {
        return;
      }
    }
  }

  return {
    outline,
    text,

    async saveOutline({ classId, yearId, version, sections, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const asked = request(actorId, idempotencyKey, [classId, yearId, version, sections]);
      if (await asked.repeated()) return outline(course);

      const current = await outline(course);
      if (current.version !== version) throw changedMeanwhile();
      const next = { version: version + 1, sections: merged(current.sections, sections) };
      if (!(await transact([putOutline(course, version, next), asked.remember]))) {
        // The same request may have been sent twice at once.
        if (await asked.repeated()) return outline(course);
        throw changedMeanwhile();
      }
      await removeTexts(course, removedItems(current.sections, next.sections));
      return next;
    },

    async addText({ classId, yearId, sectionId, title, body, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const id = idFrom(actorId, idempotencyKey);
      const asked = request(actorId, idempotencyKey, [classId, yearId, sectionId, title, body]);
      const done = async () => ({ id, version: (await text(course, id))?.version ?? 1 });
      if (await asked.repeated()) return done();

      const current = await outline(course);
      const section = current.sections.find((one) => one.id === sectionId);
      if (!section) throw notFound('section');
      if (section.items.length >= MAX_SECTION_ITEMS) throw invalid();
      const next = {
        version: current.version + 1,
        sections: current.sections.map((one) =>
          one === section
            ? { ...one, items: [...one.items, { id, kind: 'text' as const, title }] }
            : one,
        ),
      };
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
      const done = async () => ({ version: (await text(course, itemId))?.version ?? version + 1 });
      if (await asked.repeated()) return done();

      const current = await text(course, itemId);
      if (!current) throw notFound('text');
      if (current.version !== version) throw changedMeanwhile();
      const written = await transact([
        {
          Put: {
            TableName,
            Item: { ...textKey(course, itemId), version: version + 1, body: JSON.stringify(body) },
            ConditionExpression: '#version = :previous',
            ExpressionAttributeNames: { '#version': 'version' },
            ExpressionAttributeValues: { ':previous': version },
          },
        },
        asked.remember,
      ]);
      if (!written) {
        if (await asked.repeated()) return done();
        throw changedMeanwhile();
      }
      return { version: version + 1 };
    },
  };
}
