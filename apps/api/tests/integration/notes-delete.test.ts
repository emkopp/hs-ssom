// Deleting notes against DynamoDB Local (data-model.md "Table notes", AP-3).
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNotesStore } from '../../src/data/notes.ts';

const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const store = createNotesStore({
  client: DynamoDBDocumentClient.from(raw),
  tableName: 'hs-ssom-local-notes',
});

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});

afterAll(() => raw.destroy());

const newUser = () => `test-user-${randomUUID()}`;
const add = (userId: string, text: string, idempotencyKey: string = randomUUID()) =>
  store.create(userId, { idempotencyKey, text });
const textsOf = async (userId: string) =>
  (await store.list(userId, { limit: 100 })).notes.map((note) => note.text).sort();

describe('deleting a note', () => {
  it('removes that note and no other', async () => {
    const user = newUser();
    const first = await add(user, 'first');
    await add(user, 'second');
    await store.delete(user, first.id);
    expect(await textsOf(user)).toEqual(['second']);
  });

  it('succeeds again for a note already deleted', async () => {
    const user = newUser();
    const note = await add(user, 'once');
    await store.delete(user, note.id);
    await expect(store.delete(user, note.id)).resolves.toBeUndefined();
    expect(await textsOf(user)).toEqual([]);
  });

  it("cannot remove another user's note", async () => {
    const [alice, bob] = [newUser(), newUser()];
    const note = await add(alice, 'private');
    // The same answer as for a note that never existed.
    await expect(store.delete(bob, note.id)).resolves.toBeUndefined();
    expect(await textsOf(alice)).toEqual(['private']);
  });

  it('does not bring a deleted note back when its create is repeated', async () => {
    const user = newUser();
    const key = randomUUID();
    const note = await add(user, 'gone', key);
    await store.delete(user, note.id);
    expect(await add(user, 'gone', key)).toEqual(note);
    expect(await textsOf(user)).toEqual([]);
  });

  it('lets the list continue after the note a page ended on is deleted', async () => {
    const user = newUser();
    for (const text of ['1', '2', '3']) {
      await add(user, text);
      // IDs made in the same millisecond have no fixed order.
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    const page = await store.list(user, { limit: 2 });
    await store.delete(user, page.lastNoteId!);
    const next = await store.list(user, { limit: 2, afterNoteId: page.lastNoteId });
    expect(next.notes.map((n) => n.text)).toEqual(['1']);
  });
});
