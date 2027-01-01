// A person's links and picture, against DynamoDB Local (docs/specs/023-account-and-navigation,
// plan-parts-2-and-3.md D1 to D7 and D11; contracts/pictures.md "The Order of Writing";
// FR-011, FR-017, FR-029). The routes run over the real stores.
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  type GetCommand,
} from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMemoryFileStore } from '../../src/data/files.ts';
import { createPeopleStore } from '../../src/data/people.ts';
import {
  createMemoryPictureFiles,
  createPictureStore,
  pictureKey,
  type PictureFiles,
} from '../../src/data/person-pictures.ts';
import { createLinkStore } from '../../src/data/profile-links.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createOfferingStore } from '../../src/data/offerings.ts';
import { createAdminApp } from '../../src/routes/admin/app.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { jpeg } from '../support/jpeg.ts';

const TABLE = `hs-ssom-test-people-${randomUUID()}`;
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);

let clock = Date.parse('2026-12-08T12:00:00.000Z');
const table = { client, tableName: TABLE, now: () => new Date((clock += 1000)) };
const people = createPeopleStore(table);
const links = createLinkStore(table);
const memory = createMemoryFileStore();
const files = createMemoryPictureFiles(memory);
const pictures = createPictureStore({ ...table, files });

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const { localTables } = (await import(/* @vite-ignore */ modulePath)) as {
    localTables: CreateTableCommandInput[];
  };
  const made = localTables.find((one) => one.TableName === 'hs-ssom-local-people');
  await raw.send(new CreateTableCommand({ ...made!, TableName: TABLE }));
  await waitUntilTableExists({ client: raw, maxWaitTime: 30 }, { TableName: TABLE });
});
afterAll(async () => {
  await raw.send(new DeleteTableCommand({ TableName: TABLE }));
  raw.destroy();
});

async function newPerson(roles: ('student' | 'administrator')[] = ['student']): Promise<string> {
  const userId = randomUUID();
  await people.createIfAbsent({
    userId,
    email: `person.${userId}@example.com`,
    status: 'approved',
    roles,
  });
  return userId;
}

const recordOf = async (userId: string) => (await people.get(userId))!;

/** Every item of a person, as kept: record, history, links, and so on. */
async function itemsOf(userId: string) {
  const { Items } = await client.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': `PERSON#${userId}` },
      ConsistentRead: true,
    }),
  );
  return Items ?? [];
}
const notLinks = async (userId: string) =>
  (await itemsOf(userId)).filter((item) => item.sk !== 'LINKS');
const changesOf = async (userId: string) =>
  (await people.changes(userId)).map(({ action, actor }) => ({ action, actor }));

const X = 'https://x.com/made_up';
const LINKEDIN = 'https://www.linkedin.com/in/made-up';

/** The routes as one signed-in person sees them. */
function as(userId: string) {
  const options = {
    authenticate: () => ({ userId }),
    store: people,
    links,
    pictures,
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId: string) =>
      createLogger({ functionName: 'test', correlationId, write: () => undefined }),
  };
  const me = createMeApp({
    ...options,
    offerings: createOfferingStore({ client, tableName: TABLE }),
  });
  const admin = createAdminApp({
    ...options,
    offerings: createOfferingStore({ client, tableName: TABLE }),
  });
  const send = (app: typeof me, method: string, path: string, body?: unknown, key?: string) =>
    app.request(path, {
      method,
      headers: {
        'content-type': 'application/json',
        'idempotency-key': key ?? randomUUID(),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return {
    me: (method: string, path: string, body?: unknown, key?: string) =>
      send(me, method, path, body, key),
    admin: (method: string, path: string, body?: unknown, key?: string) =>
      send(admin, method, path, body, key),
  };
}

const administrator = () => newPerson(['administrator']);

/** An answer as sent, so that not even the order of its fields can differ. */
const answer = async (response: Response) => ({
  status: response.status,
  // Every request has its own ID, which is all that may differ.
  body: (await response.text()).replace(/,"correlationId":"[^"]*"/, ''),
});

describe('links', () => {
  const save = (userId: string, over: object, key?: string) =>
    as(userId).me(
      'PUT',
      '/api/me/links',
      { links: { x: X }, private: true, version: 0, ...over },
      key,
    );

  it('are private and empty until saved, and leave the record and history alone', async () => {
    const userId = await newPerson();
    const before = await notLinks(userId);
    expect(await (await as(userId).me('GET', '/api/me/links')).json()).toEqual({
      links: {},
      private: true,
      version: 0,
    });
    expect(await itemsOf(userId)).toEqual(before);

    const saved = await save(userId, { links: { x: 'twitter.com/made_up', facebook: '  ' } });
    expect(await saved.json()).toEqual({ links: { x: X }, private: true, version: 1 });
    const added = await save(userId, { links: { x: X, linkedin: LINKEDIN }, version: 1 });
    expect(await added.json()).toMatchObject({ version: 2 });
    // Saving the same again changes nothing.
    const same = await save(userId, { links: { x: X, linkedin: LINKEDIN }, version: 2 });
    expect(await same.json()).toMatchObject({ version: 2 });
    await as(userId).me('PUT', '/api/me/links/private', { private: false });
    await as(userId).me('DELETE', '/api/me/links/x');
    await as(userId).me('DELETE', '/api/me/links/instagram');

    expect(await links.get(userId)).toEqual({
      links: { linkedin: LINKEDIN },
      private: false,
      version: 3,
    });
    expect(await notLinks(userId)).toEqual(before.filter((item) => item.sk !== 'LINKS'));
  });

  it('refuse a wrong address by the name of its site, and save nothing', async () => {
    const userId = await newPerson();
    const response = await save(userId, {
      links: { x: X, linkedin: 'https://linkedin.com.example/in/secret-name' },
    });
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(text).toContain('LinkedIn');
    expect(text).not.toContain('secret-name');
    expect(await links.get(userId)).toMatchObject({ version: 0, links: {} });
  });

  it('answer a repeated save with what is kept, and refuse its key for another', async () => {
    const userId = await newPerson();
    const key = randomUUID();
    expect((await save(userId, {}, key)).status).toBe(200);
    const again = await save(userId, {}, key);
    expect(await again.json()).toEqual({ links: { x: X }, private: true, version: 1 });
    expect((await save(userId, { links: {} }, key)).status).toBe(409);
  });

  it('are not written over from a second window that saw older ones', async () => {
    const userId = await newPerson();
    await save(userId, {});
    const second = await save(userId, { links: { linkedin: LINKEDIN } });
    expect(second.status).toBe(409);
    expect((await links.get(userId)).links).toEqual({ x: X });
  });

  it('are not saved as private after private was turned off elsewhere, and the reverse', async () => {
    const userId = await newPerson();
    await save(userId, {});
    await as(userId).me('PUT', '/api/me/links/private', { private: false });
    expect((await save(userId, { links: { linkedin: LINKEDIN }, version: 1 })).status).toBe(409);
    expect((await links.get(userId)).links).toEqual({ x: X });
    // The box itself gives no new version, so a page does not get one for links it never saw.
    expect(await links.get(userId)).toMatchObject({ version: 1, private: false });
  });

  it('keep the box working when a save happens at the same moment', async () => {
    for (let round = 0; round < 10; round += 1) {
      const userId = await newPerson();
      await links.save(userId, { links: { x: X }, private: true, version: 0 }, randomUUID());
      await links.setPrivate(userId, false, randomUUID());
      const [box, saved] = await Promise.all([
        as(userId).me('PUT', '/api/me/links/private', { private: true }),
        save(userId, { links: { linkedin: LINKEDIN }, private: false, version: 1 }),
      ]);
      expect(box.status).toBe(200);
      expect([200, 409]).toContain(saved.status);
      const kept = await links.get(userId);
      expect(kept.private).toBe(true);
      expect(kept.links).toEqual(saved.status === 200 ? { linkedin: LINKEDIN } : { x: X });
    }
  });

  it('give staff the same answer for no links, none left, and private ones', async () => {
    const admin = await administrator();
    const userId = await newPerson();
    const view = () => as(admin).admin('GET', `/api/admin/people/${userId}`);
    const remove = () => as(admin).admin('DELETE', `/api/admin/people/${userId}/links/x`);
    const support = await newPerson();
    await client.send(
      new PutCommand({
        TableName: TABLE,
        Item: { ...(await itemsOf(support))[0], roles: ['support'] },
      }),
    );
    await people.startSession({
      supportId: support,
      target: { userId },
      idempotencyKey: randomUUID(),
    });
    const inView = () => as(support).me('GET', '/api/me/links');
    const all = async () => [
      await answer(await view()),
      await answer(await inView()),
      await answer(await remove()),
    ];

    const none = await all();
    expect(none[1]).toEqual({ status: 200, body: '{"links":{}}' });
    expect(none[2]?.status).toBe(409);
    expect(JSON.parse(none[0]!.body)).not.toHaveProperty('links');

    await save(userId, {});
    const hidden = await all();
    await save(userId, { links: {}, version: 1 });
    const emptied = await all();
    expect(hidden).toEqual(none);
    expect(emptied).toEqual(none);
    expect(await changesOf(userId)).toEqual([{ action: 'impersonate-start', actor: support }]);

    // Once the person lets them be seen, they are.
    await save(userId, { version: 2 });
    await as(userId).me('PUT', '/api/me/links/private', { private: false });
    expect(await (await view()).json()).toMatchObject({ links: { x: X } });
    expect((await answer(await inView())).body).toBe(`{"links":{"x":"${X}"}}`);
  });

  it('let an administrator remove one that is not private, with a record', async () => {
    const admin = await administrator();
    const userId = await newPerson();
    await save(userId, { links: { x: X, linkedin: LINKEDIN } });
    await as(userId).me('PUT', '/api/me/links/private', { private: false });
    const { version } = await recordOf(userId);
    const key = randomUUID();
    const path = `/api/admin/people/${userId}/links/x`;
    expect((await as(admin).admin('DELETE', path, undefined, key)).status).toBe(204);
    expect((await as(admin).admin('DELETE', path, undefined, key)).status).toBe(204);
    expect((await as(admin).admin('DELETE', path)).status).toBe(409);
    expect((await links.get(userId)).links).toEqual({ linkedin: LINKEDIN });
    expect(await changesOf(userId)).toEqual([{ action: 'link-remove', actor: admin }]);
    expect((await recordOf(userId)).version).toBe(version);
  });
});

const picture = (width = 128) => jpeg({ width, height: width });
const send = (bytes: Uint8Array) => ({ jpeg: Buffer.from(bytes).toString('base64') });
const stored = (userId: string) => {
  const bytes = memory.get(pictureKey(userId));
  return bytes && Uint8Array.from(bytes);
};

describe('a picture', () => {
  it('is saved for its owner, shown to staff, and removed', async () => {
    const admin = await administrator();
    const userId = await newPerson();
    const { version } = await recordOf(userId);
    const saved = await as(userId).me('PUT', '/api/me/picture', send(picture()));
    expect(saved.status).toBe(200);
    const { url } = (await saved.json()) as { url: string };
    expect(url).toContain(pictureKey(userId));
    expect(stored(userId)).toEqual(picture());
    expect(await recordOf(userId)).toMatchObject({ version: version + 1 });
    expect(await (await as(userId).me('GET', '/api/me')).json()).toMatchObject({
      picture: { url },
    });
    expect(
      await (await as(admin).admin('GET', `/api/admin/people/${userId}`)).json(),
    ).toMatchObject({ picture: { url } });

    expect((await as(userId).me('DELETE', '/api/me/picture')).status).toBe(204);
    expect((await as(userId).me('DELETE', '/api/me/picture')).status).toBe(204);
    expect(stored(userId)).toBeUndefined();
    expect((await recordOf(userId)).picture).toBeUndefined();
    expect(await (await as(userId).me('GET', '/api/me')).json()).not.toHaveProperty('picture');
    expect(await changesOf(userId)).toEqual([]);
  });

  it('is removed by an administrator with a record, once', async () => {
    const admin = await administrator();
    const userId = await newPerson();
    await as(userId).me('PUT', '/api/me/picture', send(picture()));
    const key = randomUUID();
    const path = `/api/admin/people/${userId}/picture`;
    expect((await as(admin).admin('DELETE', path, undefined, key)).status).toBe(204);
    expect(stored(userId)).toBeUndefined();
    expect(await changesOf(userId)).toEqual([{ action: 'picture-remove', actor: admin }]);
    // A repeat does not remove a picture that was saved since.
    await as(userId).me('PUT', '/api/me/picture', send(picture(64)));
    expect((await as(admin).admin('DELETE', path, undefined, key)).status).toBe(204);
    expect(stored(userId)).toEqual(picture(64));
    expect((await recordOf(userId)).picture).toBeDefined();
  });

  it('answers a repeated save once, and refuses its key for another picture', async () => {
    const userId = await newPerson();
    const key = randomUUID();
    await as(userId).me('PUT', '/api/me/picture', send(picture()), key);
    const { version } = await recordOf(userId);
    expect((await as(userId).me('PUT', '/api/me/picture', send(picture()), key)).status).toBe(200);
    expect((await recordOf(userId)).version).toBe(version);
    expect((await as(userId).me('PUT', '/api/me/picture', send(picture(64)), key)).status).toBe(
      409,
    );
    expect(stored(userId)).toEqual(picture());
  });

  /** A save with something going wrong between writing the object and the record. */
  const saving = (userId: string, between: () => Promise<unknown>, over: Partial<PictureFiles>) => {
    const failed: string[] = [];
    const store = createPictureStore({
      ...table,
      files: {
        ...files,
        put: async (id, bytes) => {
          await files.put(id, bytes);
          await between();
        },
        ...over,
      },
    });
    return {
      failed,
      done: store.save({
        userId,
        jpeg: picture(),
        idempotencyKey: randomUUID(),
        onCleanupFailed: () => failed.push('cleanup'),
      }),
    };
  };
  const rewrite = async (userId: string, over: object) => {
    const record = (await itemsOf(userId)).find((item) => item.sk === 'PROFILE')!;
    await client.send(
      new PutCommand({
        TableName: TABLE,
        Item: { ...record, version: Number(record.version) + 1, ...over },
      }),
    );
  };

  it('is saved when something else changes the record at the same moment', async () => {
    const userId = await newPerson();
    await saving(userId, () => rewrite(userId, { name: 'Changed' }), {}).done;
    expect(await recordOf(userId)).toMatchObject({ name: 'Changed' });
    expect((await recordOf(userId)).picture).toBeDefined();
    expect(stored(userId)).toBeDefined();
  });

  it('leaves no object when the record was closed meanwhile', async () => {
    const userId = await newPerson();
    const { done } = saving(userId, () => rewrite(userId, { status: 'suspended' }), {});
    await expect(done).rejects.toMatchObject({ status: 403 });
    expect(stored(userId)).toBeUndefined();
    expect((await recordOf(userId)).picture).toBeUndefined();
  });

  it('leaves no object when the record cannot be written', async () => {
    const userId = await newPerson();
    const failing = {
      send: (command: unknown) =>
        command instanceof TransactWriteCommand
          ? Promise.reject(new Error('Database down.'))
          : client.send(command as GetCommand),
    } as unknown as DynamoDBDocumentClient;
    const done = createPictureStore({ ...table, client: failing, files }).save({
      userId,
      jpeg: picture(),
      idempotencyKey: randomUUID(),
      onCleanupFailed: () => undefined,
    });
    await expect(done).rejects.toThrow('Database down.');
    expect(stored(userId)).toBeUndefined();
    expect((await recordOf(userId)).picture).toBeUndefined();
  });

  it('leaves no object when writing the object fails', async () => {
    const userId = await newPerson();
    const broken = saving(userId, () => Promise.reject(new Error('Down.')), {});
    await expect(broken.done).rejects.toThrow('Down.');
    expect(stored(userId)).toBeUndefined();

    const refused = saving(userId, () => Promise.resolve(), {
      put: () => Promise.reject(new Error('No.')),
    });
    await expect(refused.done).rejects.toThrow('No.');
    expect((await recordOf(userId)).picture).toBeUndefined();
  });

  it('says so when the object of a failed save cannot be removed', async () => {
    const userId = await newPerson();
    const { done, failed } = saving(userId, () => rewrite(userId, { status: 'suspended' }), {
      remove: () => Promise.reject(new Error('Down.')),
    });
    await expect(done).rejects.toMatchObject({ status: 403 });
    expect(failed).toEqual(['cleanup']);
  });

  it('keeps the object of an earlier picture when a later save fails', async () => {
    const userId = await newPerson();
    await as(userId).me('PUT', '/api/me/picture', send(picture(64)));
    const { done } = saving(userId, () => Promise.reject(new Error('Down.')), {});
    await expect(done).rejects.toThrow('Down.');
    // The record still names a picture, so the object stays.
    expect(stored(userId)).toBeDefined();
  });

  it('is finished by a second try when removing stopped half way', async () => {
    const userId = await newPerson();
    await as(userId).me('PUT', '/api/me/picture', send(picture()));
    const stopping = createPictureStore({
      ...table,
      files: {
        ...files,
        remove: async (id) => {
          await files.remove(id);
          throw new Error('Stopped.');
        },
      },
    });
    const key = randomUUID();
    await expect(stopping.removeOwn(userId, key)).rejects.toThrow('Stopped.');
    expect((await recordOf(userId)).picture).toBeDefined();
    await pictures.removeOwn(userId, key);
    expect((await recordOf(userId)).picture).toBeUndefined();
  });
});
