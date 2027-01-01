// Built classes, terms, and groups against DynamoDB Local
// (docs/specs/024-class-builder/research.md R3).
//
// The tables are shared by every test, so each test looks only at its own entries.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import type { ListKind, SaveOffering } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOfferingStore } from '../../src/data/offerings.ts';
import { createPeopleStore, LIST_KEYS } from '../../src/data/people.ts';

const TABLE = 'hs-ssom-local-people';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const real = DynamoDBDocumentClient.from(raw);

/** Run once, just before the next transaction is sent: something that happens meanwhile. */
let meanwhile: (() => Promise<unknown>) | undefined;

/**
 * The client every store here uses. DynamoDB Local does not enforce IAM, so this stands in
 * for the functions' rights: none of them may use ConditionCheck.
 */
const client = {
  send: async (command: object) => {
    if (command instanceof TransactWriteCommand) {
      if (command.input.TransactItems?.some((item) => item.ConditionCheck)) {
        throw new Error('ConditionCheck is not allowed.');
      }
      const first = meanwhile;
      meanwhile = undefined;
      await first?.();
    }
    return real.send(command as never);
  },
} as unknown as DynamoDBDocumentClient;

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

const store = createOfferingStore({ client, tableName: TABLE });
const people = createPeopleStore({ client, tableName: TABLE });
const request = () => ({ actorId: 'admin-1', idempotencyKey: randomUUID() as string });

const put = (Item: Record<string, unknown>) =>
  real.send(new PutCommand({ TableName: TABLE, Item }));
const itemOf = async (pk: string, sk: string) =>
  (await real.send(new GetCommand({ TableName: TABLE, Key: { pk, sk }, ConsistentRead: true })))
    .Item;

async function entry(kind: ListKind, over: Record<string, unknown> = {}) {
  const id: string = randomUUID();
  await put({
    pk: LIST_KEYS[kind],
    sk: id,
    name: `A ${kind}`,
    retired: false,
    ...(kind === 'class' ? {} : { order: 1 }),
    ...over,
  });
  return id;
}

async function values() {
  return {
    programId: await entry('class'),
    yearId: await entry('year'),
    termId: await entry('term'),
    closed: false,
  };
}

/** A class with new values, saved. */
async function built(over: Partial<SaveOffering> = {}) {
  const chosen = { ...(await values()), ...over };
  const id: string = randomUUID();
  const saved = await store.save({ ...chosen, ...request(), id, version: 0 });
  return { id, chosen, saved };
}

const retire = async (kind: ListKind, id: string) => {
  const held = await itemOf(LIST_KEYS[kind], id);
  await put({ ...held, retired: true });
};

const INVALID = { status: 400, code: 'invalid_request' };
const CONFLICT = { status: 409, code: 'conflict' };
const NOT_FOUND = { status: 404, code: 'not_found' };
const IN_USE = { status: 409, code: 'in_use' };

describe('building a class', () => {
  it('saves it, lists it, and leaves its values as they were', async () => {
    const groupId = await entry('group');
    const chosen = { ...(await values()), groupId };
    const before = await itemOf(LIST_KEYS.term, chosen.termId);
    const id: string = randomUUID();
    const words = { title: 'Liturgy', description: 'one\ntwo', notes: 'Room key' };
    const saved = await store.save({ ...chosen, ...words, ...request(), id, version: 0 });
    expect(saved).toEqual({ id, ...chosen, ...words, version: 1 });
    expect((await store.list()).offerings).toContainEqual(saved);
    expect(await store.get(id)).toEqual(saved);
    expect(await itemOf(LIST_KEYS.term, chosen.termId)).toEqual(before);
  });

  it('allows two with the same program, year level, and term', async () => {
    const { chosen, id } = await built();
    const second: string = randomUUID();
    await store.save({ ...chosen, ...request(), id: second, version: 0 });
    const ids = (await store.list()).offerings.map((one) => one.id);
    expect(ids).toEqual(expect.arrayContaining([id, second]));
  });

  it('changes it, and drops what was left out', async () => {
    const { id, chosen } = await built({ title: 'Old', notes: 'Old' });
    const next = { ...chosen, title: undefined, notes: undefined, closed: true };
    const saved = await store.save({ ...next, ...request(), id, version: 1 });
    expect(saved).toMatchObject({ closed: true, version: 2 });
    expect(saved).not.toHaveProperty('title');
    expect(await store.get(id)).not.toHaveProperty('notes');
  });

  it('refuses a change to another version, and one of a class that is not there', async () => {
    const { id, chosen } = await built();
    await expect(store.save({ ...chosen, ...request(), id, version: 2 })).rejects.toMatchObject(
      CONFLICT,
    );
    await expect(store.save({ ...chosen, ...request(), id, version: 0 })).rejects.toMatchObject(
      CONFLICT,
    );
    await expect(
      store.save({ ...chosen, ...request(), id: randomUUID(), version: 1 }),
    ).rejects.toMatchObject(NOT_FOUND);
  });

  it('answers a repeated request with what is stored, and refuses its key for another', async () => {
    const chosen = await values();
    const id: string = randomUUID();
    const input = { ...chosen, ...request(), id, version: 0 };
    await store.save(input);
    await store.save({ ...chosen, title: 'Later', ...request(), id, version: 1 });
    expect(await store.save(input)).toMatchObject({ title: 'Later', version: 2 });
    await expect(store.save({ ...input, title: 'Other' })).rejects.toMatchObject({
      code: 'idempotency_key_reused',
    });
  });

  it.each(['class', 'year', 'term', 'group'] as const)(
    'refuses a retired %s for a new choice, and keeps it on an old one',
    async (kind) => {
      const field = { class: 'programId', year: 'yearId', term: 'termId', group: 'groupId' }[kind];
      const old = await built({ groupId: await entry('group') });
      const value = String(old.saved[field as 'programId']);
      await retire(kind, value);

      const kept = await store.save({ ...old.chosen, ...request(), id: old.id, version: 1 });
      expect(kept).toMatchObject({ [field]: value, version: 2 });

      const chosen = { ...(await values()), [field]: value };
      await expect(
        store.save({ ...chosen, ...request(), id: randomUUID(), version: 0 }),
      ).rejects.toMatchObject(INVALID);
    },
  );

  it.each([
    ['an unknown value', async () => randomUUID()],
    ['a value of another list', () => entry('year')],
    [
      'one that is being deleted',
      () => entry('term', { retired: true, deleting: { requestKey: 'k', by: 'a', at: 'now' } }),
    ],
  ])('refuses %s', async (_what, make) => {
    const chosen = { ...(await values()), termId: await make() };
    await expect(
      store.save({ ...chosen, ...request(), id: randomUUID(), version: 0 }),
    ).rejects.toMatchObject(INVALID);
  });

  it('is refused whole when a value is renamed meanwhile, and the new name stays', async () => {
    const chosen = await values();
    const id: string = randomUUID();
    meanwhile = async () => {
      const held = await itemOf(LIST_KEYS.term, chosen.termId);
      await put({ ...held, name: 'Renamed' });
    };
    await expect(store.save({ ...chosen, ...request(), id, version: 0 })).rejects.toMatchObject(
      CONFLICT,
    );
    expect(await store.get(id)).toBeUndefined();
    expect(await people.entry('term', chosen.termId)).toMatchObject({ name: 'Renamed' });
  });

  it('keeps a program with no place in the order without one', async () => {
    const { chosen } = await built();
    expect(await itemOf(LIST_KEYS.class, chosen.programId)).not.toHaveProperty('order');
  });
});

describe('classes that the move made', () => {
  it('are hidden and not found until the move is done', async () => {
    const id: string = randomUUID();
    const chosen = await values();
    const from = { classId: chosen.programId, yearId: chosen.yearId };
    await put({ pk: 'LIST#OFFERING', sk: id, ...chosen, version: 1, from });
    const listed = async () => (await store.list()).offerings.some((one) => one.id === id);
    const change = () => store.save({ ...chosen, ...request(), id, version: 1 });
    try {
      for (const state of [undefined, 'moving']) {
        if (state) await put({ pk: 'SETTING#MOVE', sk: 'MOVE', state });
        expect((await store.list()).move).toBe(state ?? 'none');
        expect(await listed()).toBe(false);
        await expect(change()).rejects.toMatchObject(NOT_FOUND);
      }
      await put({ pk: 'SETTING#MOVE', sk: 'MOVE', state: 'moved' });
      expect(await listed()).toBe(true);
      expect(await change()).toMatchObject({ version: 2 });
      // What the move wrote stays.
      expect(await itemOf('LIST#OFFERING', id)).toMatchObject({ from });
    } finally {
      await put({ pk: 'SETTING#MOVE', sk: 'MOVE', state: 'none' });
    }
  });
});

describe.each(['term', 'group'] as const)('deleting a %s', (kind) => {
  const gone = (id: string) => itemOf(LIST_KEYS[kind], id);
  const remove = (id: string, who = request()) => store.deleteEntry({ ...who, kind, id });
  const field = kind === 'term' ? 'termId' : 'groupId';

  it('deletes a retired one, records who, and repeats safely', async () => {
    const id = await entry(kind, { retired: true });
    const who = request();
    await remove(id, who);
    expect(await gone(id)).toBeUndefined();
    const record = await itemOf(kind === 'term' ? 'DELETED#TERM' : 'DELETED#GROUP', id);
    expect(record).toMatchObject({ startedBy: 'admin-1', finishedBy: 'admin-1' });
    expect(record).not.toHaveProperty('name');
    await expect(remove(id, who)).resolves.toBeUndefined();
    await expect(remove(id)).rejects.toMatchObject(NOT_FOUND);
  });

  it('refuses one that is not retired, and one that a class has', async () => {
    await expect(remove(await entry(kind))).rejects.toMatchObject({ code: 'not_retired' });
    const id = await entry(kind);
    const { saved } = await built({ [field]: id });
    await retire(kind, id);
    await expect(remove(id)).rejects.toMatchObject(IN_USE);
    expect(await gone(id)).not.toHaveProperty('deleting');
    expect(await store.get(saved.id)).toMatchObject({ [field]: id });
  });

  it('finishes one that stopped after its mark', async () => {
    const id = await entry(kind, {
      retired: true,
      deleting: { requestKey: 'k', by: 'admin-2', at: '2026-12-01T00:00:00.000Z' },
    });
    await remove(id);
    expect(await gone(id)).toBeUndefined();
  });

  it('never loses a value to a save at the same moment', async () => {
    // The delete comes between the save's reading of the value and its write.
    const id = await entry(kind);
    const chosen = { ...(await values()), [field]: id };
    const offeringId: string = randomUUID();
    meanwhile = async () => {
      await retire(kind, id);
      await remove(id);
    };
    await expect(
      store.save({ ...chosen, ...request(), id: offeringId, version: 0 }),
    ).rejects.toMatchObject(CONFLICT);
    expect(await gone(id)).toBeUndefined();
    expect(await store.get(offeringId)).toBeUndefined();
  });

  it('is refused when a class took it just before the mark', async () => {
    const id = await entry(kind);
    const chosen = { ...(await values()), [field]: id };
    const offeringId: string = randomUUID();
    await store.save({ ...chosen, ...request(), id: offeringId, version: 0 });
    await retire(kind, id);
    await expect(remove(id)).rejects.toMatchObject(IN_USE);
    expect(await store.get(offeringId)).toBeDefined();
  });

  it('lets no class take one that is marked', async () => {
    const id = await entry(kind, { retired: true });
    const chosen = { ...(await values()), [field]: id };
    // The save happens after the mark, before the delete itself.
    let refused: unknown;
    meanwhile = async () => {
      meanwhile = async () => {
        refused = await store
          .save({ ...chosen, ...request(), id: randomUUID(), version: 0 })
          .catch((error: unknown) => error);
      };
    };
    await remove(id);
    expect(refused).toMatchObject(INVALID);
    expect(await gone(id)).toBeUndefined();
  });
});

describe('a program’s place in the order', () => {
  it('is kept when a save leaves it out', async () => {
    const id: string = randomUUID();
    const save = (over: { name: string; order?: number }) =>
      people.saveEntry({ ...request(), kind: 'class', id, retired: false, ...over });
    await save({ name: 'AA', order: 3 });
    await save({ name: 'Renamed' });
    expect(await people.entry('class', id)).toEqual({
      id,
      name: 'Renamed',
      retired: false,
      order: 3,
    });
  });
});

describe('a person’s history', () => {
  it('reads back the class of a change', async () => {
    const userId: string = randomUUID();
    const offering = { id: randomUUID(), as: 'teacher' as const };
    const standing = { status: 'approved', roles: ['teacher'] };
    await put({
      pk: `PERSON#${userId}`,
      sk: 'CHANGE#2026-12-08T12:00:00.000Z#a',
      actor: 'admin-1',
      action: 'class-add',
      before: standing,
      after: standing,
      at: '2026-12-08T12:00:00.000Z',
      offering,
    });
    expect(await people.changes(userId)).toMatchObject([{ action: 'class-add', offering }]);
  });
});
