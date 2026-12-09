// Courses in DynamoDB (specs/005-course-management/data-model.md).
//
// A course's whole outline is one item with a version number, so every change to it is one
// write that succeeds only if nothing changed it since it was read.
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import type { SaveCourse, Section } from '@hs-ssom/shared';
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
}

/** How long a request key is remembered. */
const IDEMPOTENCY_SECONDS = 24 * 60 * 60;

const changedMeanwhile = () =>
  new AppError(409, 'conflict', 'Something else changed this first. Please try again.');
const keyReused = () =>
  new AppError(409, 'idempotency_key_reused', 'This request key was already used.');
const invalid = () => new AppError(400, 'invalid_request', 'The request is not valid.');

const outlineKey = ({ classId, yearId }: CourseId) => ({
  pk: `COURSE#${classId}#${yearId}`,
  sk: 'OUTLINE',
});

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

  return {
    outline,

    async saveOutline({ classId, yearId, version, sections, actorId, idempotencyKey }) {
      const course = { classId, yearId };
      const requestKey = { pk: `IDEM#${actorId}`, sk: idempotencyKey };
      const fingerprint = createHash('sha256')
        .update(JSON.stringify([classId, yearId, version, sections]))
        .digest('hex');
      /** Whether this request was already made. Refuses a key used for another one. */
      const repeated = async () => {
        const item = await read(requestKey);
        // DynamoDB removes expired items late, so the time is compared here too.
        if (!item || Number(item.expiresAt) <= now().getTime() / 1000) return false;
        if (item.fingerprint !== fingerprint) throw keyReused();
        return true;
      };
      if (await repeated()) return outline(course);

      const current = await outline(course);
      if (current.version !== version) throw changedMeanwhile();
      const next = { version: version + 1, sections: merged(current.sections, sections) };
      const seconds = Math.floor(now().getTime() / 1000);
      try {
        await client.send(
          new TransactWriteCommand({
            TransactItems: [
              {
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
              },
              {
                Put: {
                  TableName,
                  Item: { ...requestKey, fingerprint, expiresAt: seconds + IDEMPOTENCY_SECONDS },
                  ConditionExpression: 'attribute_not_exists(pk) OR expiresAt <= :now',
                  ExpressionAttributeValues: { ':now': seconds },
                },
              },
            ],
          }),
        );
      } catch (error) {
        if (!(error instanceof TransactionCanceledException)) throw error;
        // The same request may have been sent twice at once.
        if (await repeated()) return outline(course);
        throw changedMeanwhile();
      }
      return next;
    },
  };
}
