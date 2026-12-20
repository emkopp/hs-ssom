// Note storage against DynamoDB Local (data-model.md "Table notes"). Start it first with
// "docker compose up -d", then run "npm run test:integration". DynamoDB Local does not
// reproduce permissions, throttling, or every transaction conflict.
import { DynamoDBClient, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { noteSchema } from '@hs-ssom/shared';
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createNotesStore, type NotesStore } from '../../src/data/notes.ts';
import { AppError } from '../../src/lib/errors.ts';
import { postNote, setupNotesApp } from '../support/notes-app.ts';

// Both states of the switch that hides notes (spec 011). The store itself never reads it.
const notes = vi.hoisted(() => ({ shown: false }));
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({
  get NOTES_SHOWN() {
    return notes.shown;
  },
}));

const TABLE = 'hs-ssom-local-notes';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);

/** Every request sent through the shared client, to check how the store reads. */
const sent: { command: string; input: Record<string, unknown> }[] = [];
client.middlewareStack.add(
  (next, context) => (args) => {
    sent.push({
      command: String(context.commandName),
      input: args.input as Record<string, unknown>,
    });
    return next(args);
  },
  { step: 'initialize', name: 'recordRequests' },
);

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});

afterAll(() => raw.destroy());

async function createStore(
  options: { now?: () => Date; client?: DynamoDBDocumentClient; tableName?: string } = {},
) {
  return createNotesStore({ client, tableName: TABLE, ...options });
}

/** A new user for each test, so tests never see each other's items. */
const newUser = () => `test-user-${randomUUID()}`;

/** A clock that moves one second forward on each reading. */
function clock(start = '2026-11-30T12:00:00.000Z') {
  let time = Date.parse(start);
  return () => new Date((time += 1000));
}

async function itemsOf(userId: string) {
  const result = await client.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'userId = :user',
      ExpressionAttributeValues: { ':user': userId },
      ConsistentRead: true,
    }),
  );
  return (result.Items ?? []) as Record<string, unknown>[];
}

const add = (store: NotesStore, userId: string, text: string, key: string = randomUUID()) =>
  store.create(userId, { idempotencyKey: key, text });

const textsOf = async (store: NotesStore, userId: string) =>
  (await store.list(userId, { limit: 100 })).notes.map((note) => note.text);

describe('creating a note', () => {
  it('stores the note and its key record with exactly the planned attributes', async () => {
    const now = new Date('2026-11-30T12:00:00.123Z');
    const store = await createStore({ now: () => now });
    const userId = newUser();
    const key = randomUUID();
    const note = await add(store, userId, 'buy milk', key);

    expect(noteSchema.parse(note)).toEqual({
      id: note.id,
      text: 'buy milk',
      createdAt: now.toISOString(),
    });
    const items = await itemsOf(userId);
    expect(items).toHaveLength(2);
    expect(items.find((item) => item.sk === `NOTE#${note.id}`)).toEqual({
      userId,
      sk: `NOTE#${note.id}`,
      noteId: note.id,
      text: 'buy milk',
      createdAt: now.toISOString(),
    });
    // The text is not copied into the key record, only its fingerprint.
    expect(items.find((item) => item.sk === `IDEM#${key}`)).toEqual({
      userId,
      sk: `IDEM#${key}`,
      noteId: note.id,
      createdAt: now.toISOString(),
      textHash: createHash('sha256').update('buy milk').digest('hex'),
      expiresAt: Math.floor(now.getTime() / 1000) + 24 * 60 * 60,
    });
  });

  it('makes a UUIDv7 ID from the same instant as the creation time', async () => {
    const now = new Date('2026-11-30T12:00:00.123Z');
    const store = await createStore({ now: () => now });
    const note = await add(store, newUser(), 'a');
    // The first 48 bits of a UUIDv7 are the time in milliseconds.
    expect(parseInt(note.id.replaceAll('-', '').slice(0, 12), 16)).toBe(now.getTime());
  });

  it('keeps emoji and non-Latin text unchanged', async () => {
    const store = await createStore();
    const userId = newUser();
    const text = 'héllo 日本語 \u{1F600} <b>not bold</b>';
    await add(store, userId, text);
    expect(await textsOf(store, userId)).toEqual([text]);
  });
});

describe('listing notes', () => {
  it('returns nothing for a new user', async () => {
    const store = await createStore();
    expect(await store.list(newUser(), { limit: 100 })).toEqual({
      notes: [],
      lastNoteId: undefined,
    });
  });

  it('returns newest first', async () => {
    const store = await createStore({ now: clock() });
    const userId = newUser();
    for (const text of ['first', 'second', 'third']) await add(store, userId, text);
    expect(await textsOf(store, userId)).toEqual(['third', 'second', 'first']);
  });

  it('keeps a stable order for notes added in the same millisecond', async () => {
    const store = await createStore({ now: () => new Date('2026-11-30T12:00:00.000Z') });
    const userId = newUser();
    for (const text of ['a', 'b', 'c']) await add(store, userId, text);
    expect(await textsOf(store, userId)).toEqual(await textsOf(store, userId));
  });

  it('pages through every note once', async () => {
    const store = await createStore({ now: clock() });
    const userId = newUser();
    for (const text of ['1', '2', '3', '4', '5']) await add(store, userId, text);

    const pages: string[][] = [];
    let afterNoteId: string | undefined;
    do {
      const page = await store.list(userId, { limit: 2, afterNoteId });
      pages.push(page.notes.map((note) => note.text));
      afterNoteId = page.lastNoteId;
    } while (afterNoteId && pages.length < 10);

    expect(pages).toEqual([['5', '4'], ['3', '2'], ['1']]);
  });

  // The page offers "Load more" only when there is more to load.
  it('reports no further page when the notes exactly fill one', async () => {
    const store = await createStore({ now: clock() });
    const userId = newUser();
    await add(store, userId, 'a');
    await add(store, userId, 'b');
    const page = await store.list(userId, { limit: 2 });
    expect(page.notes).toHaveLength(2);
    expect(page.lastNoteId).toBeUndefined();
  });

  it('reads with strong consistency, newest first, and never scans', async () => {
    const store = await createStore();
    sent.length = 0;
    await store.list(newUser(), { limit: 100 });
    expect(sent.map((request) => request.command)).toEqual(['QueryCommand']);
    expect(sent[0]?.input).toMatchObject({ ConsistentRead: true, ScanIndexForward: false });
  });
});

// spec 011, SC-004: hiding notes changes nothing that is saved.
describe('hiding notes and showing them again', () => {
  afterAll(() => {
    notes.shown = false;
  });

  it('leaves saved notes unchanged, though every request is refused meanwhile', async () => {
    const userId = newUser();
    const { app } = await setupNotesApp({
      store: await createStore({ now: clock() }),
      authenticate: () => ({ userId }),
    });
    const list = async () => {
      const response = await app.request('/api/notes');
      return { status: response.status, body: (await response.json()) as { notes: unknown[] } };
    };

    notes.shown = true;
    for (const text of ['first', 'second']) {
      expect((await app.request('/api/notes', postNote({ text }))).status).toBe(201);
    }
    const before = await list();
    expect(before.body.notes).toHaveLength(2);
    const stored = await itemsOf(userId);
    const { id } = before.body.notes[0] as { id: string };

    notes.shown = false;
    expect((await list()).status).toBe(403);
    expect((await app.request('/api/notes', postNote({ text: 'third' }))).status).toBe(403);
    expect((await app.request(`/api/notes/${id}`, { method: 'DELETE' })).status).toBe(403);
    expect(await itemsOf(userId)).toEqual(stored);

    notes.shown = true;
    expect(await list()).toEqual(before);
  });
});

describe('two users', () => {
  it('each see only their own notes', async () => {
    const store = await createStore({ now: clock() });
    const [alice, bob] = [newUser(), newUser()];
    await add(store, alice, 'from alice');
    await add(store, bob, 'from bob');
    expect(await textsOf(store, alice)).toEqual(['from alice']);
    expect(await textsOf(store, bob)).toEqual(['from bob']);
  });

  it("cannot reach each other's notes through a page position", async () => {
    const store = await createStore({ now: clock() });
    const [alice, bob] = [newUser(), newUser()];
    await add(store, bob, 'older note of bob');
    const secret = await add(store, alice, 'from alice');
    const page = await store.list(bob, { limit: 100, afterNoteId: secret.id });
    expect(page.notes.map((note) => note.text)).toEqual(['older note of bob']);
  });

  it('can use the same idempotency key independently', async () => {
    const store = await createStore({ now: clock() });
    const [alice, bob] = [newUser(), newUser()];
    const key = randomUUID();
    const first = await add(store, alice, 'same', key);
    const second = await add(store, bob, 'same', key);
    expect(second.id).not.toBe(first.id);
    expect(await textsOf(store, bob)).toEqual(['same']);
  });
});

describe('repeating a create', () => {
  it('returns the original ID and time, and adds nothing', async () => {
    const store = await createStore({ now: clock() });
    const userId = newUser();
    const key = randomUUID();
    const first = await add(store, userId, 'once', key);
    expect(await add(store, userId, 'once', key)).toEqual(first);
    expect(await textsOf(store, userId)).toEqual(['once']);
  });

  it('does not bring back a note that was deleted', async () => {
    const store = await createStore();
    const userId = newUser();
    const key = randomUUID();
    const first = await add(store, userId, 'gone', key);
    await client.send(
      new DeleteCommand({ TableName: TABLE, Key: { userId, sk: `NOTE#${first.id}` } }),
    );
    expect(await add(store, userId, 'gone', key)).toEqual(first);
    expect(await textsOf(store, userId)).toEqual([]);
  });

  // DynamoDB removes expired items some time after they expire, not immediately.
  it('still counts a key that has expired but is not yet removed', async () => {
    const store = await createStore();
    const userId = newUser();
    const key = randomUUID();
    const first = await add(store, userId, 'once', key);
    await client.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { userId, sk: `IDEM#${key}` },
        UpdateExpression: 'SET expiresAt = :past',
        ExpressionAttributeValues: { ':past': 1 },
      }),
    );
    expect(await add(store, userId, 'once', key)).toEqual(first);
  });

  it('refuses the same key with other text, and adds nothing', async () => {
    const store = await createStore();
    const userId = newUser();
    const key = randomUUID();
    await add(store, userId, 'original', key);
    await expect(add(store, userId, 'changed', key)).rejects.toMatchObject({
      status: 409,
      code: 'idempotency_key_reused',
    });
    expect(await textsOf(store, userId)).toEqual(['original']);
  });
});

describe('identical requests that collide', () => {
  it('save one note when sent together; the others get it or are asked to retry', async () => {
    const store = await createStore();
    const userId = newUser();
    const key = randomUUID();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => add(store, userId, 'double click', key)),
    );

    const saved = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value.id] : []));
    expect(new Set(saved).size).toBe(1);
    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ status: 503, code: 'retry_later' });
      }
    }
    expect(await textsOf(store, userId)).toEqual(['double click']);
  });

  // DynamoDB Local may not produce this conflict, so a stand-in client does.
  it('are asked to retry when DynamoDB reports a transaction conflict', async () => {
    const conflicting = {
      send: async () => {
        throw new TransactionCanceledException({
          message: 'Transaction cancelled',
          $metadata: {},
          CancellationReasons: [{ Code: 'TransactionConflict' }, { Code: 'None' }],
        });
      },
    } as unknown as DynamoDBDocumentClient;
    const store = await createStore({ client: conflicting });
    await expect(add(store, newUser(), 'a')).rejects.toMatchObject({
      status: 503,
      code: 'retry_later',
    });
  });

  it('do not turn other database errors into a request to retry', async () => {
    const store = await createStore({ tableName: 'no-such-table' });
    const error: unknown = await add(store, newUser(), 'a').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(AppError);
  });
});
