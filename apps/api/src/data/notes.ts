// Note storage in DynamoDB (docs/specs/001-walking-skeleton/data-model.md "Table notes").
//
// One table holds two kinds of item for each user: notes ("NOTE#<noteId>") and idempotency
// records ("IDEM#<key>"). An idempotency record remembers that a request was already
// handled, so repeating it does not create a second note.
//
// Every key starts with the caller's user ID, so one user cannot address another's items.
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import type { Note } from '@hs-ssom/shared';
import { createHash } from 'node:crypto';
import { v7 as uuidv7 } from 'uuid';
import { AppError } from '../lib/errors.ts';

const NOTE_PREFIX = 'NOTE#';
const IDEMPOTENCY_PREFIX = 'IDEM#';
const KEY_LIFETIME_SECONDS = 24 * 60 * 60;

export interface NotesStoreOptions {
  client: DynamoDBDocumentClient;
  tableName: string;
  now?: () => Date;
}

export interface NotesPage {
  /** Newest first. */
  notes: Note[];
  /** Set only when more notes follow this page. */
  lastNoteId?: string | undefined;
}

export interface NotesStore {
  create(userId: string, input: { idempotencyKey: string; text: string }): Promise<Note>;
  list(
    userId: string,
    page: { limit: number; afterNoteId?: string | undefined },
  ): Promise<NotesPage>;
  /** Succeeds whether or not the user has the note. */
  delete(userId: string, noteId: string): Promise<void>;
}

const retryLater = () => new AppError(503, 'retry_later', 'Please try again.');

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex');

export function createNotesStore(options: NotesStoreOptions): NotesStore {
  const { client, tableName } = options;
  const now = options.now ?? (() => new Date());

  /** Answers a create whose idempotency key was used before. */
  async function originalOf(
    userId: string,
    idempotencyKey: string,
    text: string,
    textHash: string,
  ): Promise<Note> {
    const { Item } = await client.send(
      new GetCommand({
        TableName: tableName,
        Key: { userId, sk: `${IDEMPOTENCY_PREFIX}${idempotencyKey}` },
        ConsistentRead: true,
      }),
    );
    // Removed between the two requests, which expiry could do. A retry creates the note.
    if (!Item) throw retryLater();
    // An expired record that DynamoDB has not removed yet still counts.
    if (Item.textHash !== textHash) {
      throw new AppError(
        409,
        'idempotency_key_reused',
        'That key was already used for another note.',
      );
    }
    // The note itself is not read, so a deleted note is not brought back.
    return { id: String(Item.noteId), text, createdAt: String(Item.createdAt) };
  }

  return {
    async create(userId, { idempotencyKey, text }) {
      // One instant for both, so sorting by ID is sorting by creation time.
      const instant = now();
      const note: Note = {
        // A UUIDv7 starts with the time, so IDs sort in the order they were made.
        id: uuidv7({ msecs: instant.getTime() }),
        text,
        createdAt: instant.toISOString(),
      };
      const textHash = hashOf(text);
      // "Only if absent": a put fails when an item already has this key.
      const putNew = (item: Record<string, unknown>) => ({
        Put: {
          TableName: tableName,
          Item: item,
          ConditionExpression: 'attribute_not_exists(sk)',
        },
      });

      try {
        // A transaction: both items are written, or neither.
        await client.send(
          new TransactWriteCommand({
            TransactItems: [
              putNew({
                userId,
                sk: `${IDEMPOTENCY_PREFIX}${idempotencyKey}`,
                noteId: note.id,
                createdAt: note.createdAt,
                textHash,
                expiresAt: Math.floor(instant.getTime() / 1000) + KEY_LIFETIME_SECONDS,
              }),
              putNew({
                userId,
                sk: `${NOTE_PREFIX}${note.id}`,
                noteId: note.id,
                text,
                createdAt: note.createdAt,
              }),
            ],
          }),
        );
        return note;
      } catch (error) {
        // The same request is still being processed.
        if (error instanceof Error && error.name === 'TransactionInProgressException') {
          throw retryLater();
        }
        if (!(error instanceof TransactionCanceledException)) throw error;

        // One reason per item, in the order they were sent.
        const codes = (error.CancellationReasons ?? []).map((reason) => reason.Code);
        if (codes[0] === 'ConditionalCheckFailed') {
          return originalOf(userId, idempotencyKey, text, textHash);
        }
        if (codes.includes('TransactionConflict') || codes.includes('ConditionalCheckFailed')) {
          throw retryLater();
        }
        throw error;
      }
    },

    async delete(userId, noteId) {
      // The key starts with the caller's ID, so another user's note cannot be reached. The
      // idempotency record stays, so repeating the create does not bring the note back.
      await client.send(
        new DeleteCommand({ TableName: tableName, Key: { userId, sk: `${NOTE_PREFIX}${noteId}` } }),
      );
    },

    async list(userId, { limit, afterNoteId }) {
      const { Items = [], LastEvaluatedKey } = await client.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: 'userId = :userId AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: { ':userId': userId, ':prefix': NOTE_PREFIX },
          ScanIndexForward: false,
          // So a list right after a save includes the new note.
          ConsistentRead: true,
          // One extra shows whether another page follows (ADR 0013).
          Limit: limit + 1,
          // The page position holds only a note ID. The user ID always comes from the caller.
          ...(afterNoteId
            ? { ExclusiveStartKey: { userId, sk: `${NOTE_PREFIX}${afterNoteId}` } }
            : {}),
        }),
      );

      const notes = Items.slice(0, limit).map((item) => ({
        id: String(item.noteId),
        text: String(item.text),
        createdAt: String(item.createdAt),
      }));
      // DynamoDB can also stop early, at 1 MB of data, and say where it stopped.
      const more = Items.length > limit || (Items.length > 0 && LastEvaluatedKey !== undefined);
      return { notes, lastNoteId: more ? notes.at(-1)?.id : undefined };
    },
  };
}
