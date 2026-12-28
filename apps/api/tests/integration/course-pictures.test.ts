// Pictures against DynamoDB Local and an in-memory file store
// (docs/specs/010-teach-and-weeks/data-model.md "Bucket files", research.md R9). The real bucket is
// checked on dev.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { PICTURE_MAX_BYTES, withoutDetails } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCourseStore } from '../../src/data/courses.ts';
import { createMemoryFileStore, fileKey, pendingKey } from '../../src/data/files.ts';
import { DETAILS, FROM_CHROMIUM, jpeg } from '../support/jpeg.ts';

const TABLE = 'hs-ssom-local-courses';
const ENDPOINT = 'http://127.0.0.1:8000';
const TEACHER = 'teacher-1';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);
const START = new Date('2026-12-20T12:00:00Z');
let clock = START;
const files = createMemoryFileStore();
const store = createCourseStore({ client, tableName: TABLE, files, now: () => clock });

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
beforeEach(() => {
  clock = START;
});
afterAll(() => raw.destroy());

const words = { type: 'paragraph', content: [{ type: 'text', text: 'Words' }] };
const shown = (...ids: string[]) => ({
  type: 'doc' as const,
  content: [
    words,
    ...ids.map((id) => ({ type: 'picture', attrs: { id, alt: '', width: 16, height: 8 } })),
  ],
});

async function course() {
  const where = { classId: randomUUID(), yearId: randomUUID() };
  const sectionId = randomUUID();
  const section = { id: sectionId, title: 'One', topic: '', date: null, open: true };
  const outline = (version: number, items: { id: string; title: string }[], keep = true) =>
    store.saveOutline({
      ...where,
      version,
      thisWeek: null,
      syllabusOpen: false,
      sections: keep ? [{ ...section, items }] : [],
      actorId: TEACHER,
      idempotencyKey: randomUUID(),
    });
  await outline(0, []);

  /** Asks for a form, and puts the file where it would send it. */
  async function send(file: Uint8Array | null = jpeg(), actorId = TEACHER) {
    const { id } = await store.startPicture({ ...where, actorId, idempotencyKey: randomUUID() });
    if (file) files.put(pendingKey(id), file);
    return id;
  }
  const add = (body: ReturnType<typeof shown>, idempotencyKey: string = randomUUID()) =>
    store.addText({
      ...where,
      sectionId,
      title: 'Notes',
      body,
      actorId: TEACHER,
      idempotencyKey,
    });
  const save = (
    itemId: string,
    version: number,
    body: ReturnType<typeof shown>,
    idempotencyKey: string = randomUUID(),
  ) => store.saveText({ ...where, itemId, version, body, actorId: TEACHER, idempotencyKey });
  const saveSyllabus = (version: number, body: ReturnType<typeof shown>) =>
    store.saveSyllabus({
      ...where,
      version,
      body,
      actorId: TEACHER,
      idempotencyKey: randomUUID(),
    });
  const kept = (id: string) => files.get(fileKey(where.classId, where.yearId, id));
  const record = async (id: string) =>
    (
      await client.send(
        new GetCommand({
          TableName: TABLE,
          Key: { pk: `COURSE#${where.classId}#${where.yearId}`, sk: `UPLOAD#${id}` },
        }),
      )
    ).Item;
  return { where, sectionId, outline, send, add, save, saveSyllabus, kept, record };
}

describe('asking to send a picture', () => {
  it('remembers who asked, for a day, and gives the same answer again', async () => {
    const { where, record } = await course();
    const ask = { ...where, actorId: TEACHER, idempotencyKey: randomUUID() };
    const form = await store.startPicture(ask);
    expect((await store.startPicture(ask)).id).toBe(form.id);
    expect(form.fields).toEqual({ key: pendingKey(form.id) });
    expect(form.viewUrl).toContain(pendingKey(form.id));
    expect(await record(form.id)).toMatchObject({
      uploaderId: TEACHER,
      fileType: 'jpeg',
      expiresAt: START.getTime() / 1000 + 24 * 60 * 60,
    });
  });
});

describe('saving a text with new pictures', () => {
  it('moves them to the course, and uses up what was sent', async () => {
    const { where, send, add, kept, record } = await course();
    const ids = [await send(), await send(withoutDetails(FROM_CHROMIUM))];
    const { id } = await add(shown(...ids));
    for (const one of ids) {
      expect(kept(one)).toBeDefined();
      expect(files.get(pendingKey(one))).toBeUndefined();
      expect(await record(one)).toBeUndefined();
    }
    const links = await store.pictureLinks(where, [(await store.text(where, id))!.body]);
    expect(Object.keys(links).sort()).toEqual([...ids].sort());
    for (const one of ids) {
      expect(links[one]).toContain(fileKey(where.classId, where.yearId, one));
    }
  });

  it('keeps those it held, adds new ones, and removes those it dropped', async () => {
    const { where, send, add, save, kept } = await course();
    const [one, two, three] = [await send(), await send(), await send()];
    const { id } = await add(shown(one, two));
    expect(await save(id, 1, shown(two, three))).toEqual({ version: 2 });
    expect(kept(one)).toBeUndefined();
    expect(kept(two)).toBeDefined();
    expect(kept(three)).toBeDefined();
    expect((await store.text(where, id))?.body).toEqual(shown(two, three));
    // One that was dropped is gone, and cannot come back.
    await expect(save(id, 2, shown(one, two, three))).rejects.toMatchObject({
      status: 400,
      code: 'picture_missing',
    });
  });

  it('does the same for the syllabus', async () => {
    const { where, send, saveSyllabus, kept } = await course();
    const [one, two] = [await send(), await send()];
    await saveSyllabus(0, shown(one));
    expect(kept(one)).toBeDefined();
    await saveSyllabus(1, shown(two));
    expect(kept(one)).toBeUndefined();
    expect(kept(two)).toBeDefined();
    expect((await store.syllabus(where))?.version).toBe(2);
  });

  it('is done once for a repeated request', async () => {
    const { send, add, save, kept } = await course();
    const key = randomUUID();
    const [one, two] = [await send(), await send()];
    const first = await add(shown(one), key);
    expect(await add(shown(one), key)).toEqual(first);
    const saveKey = randomUUID();
    await save(first.id, 1, shown(one, two), saveKey);
    expect(await save(first.id, 1, shown(one, two), saveKey)).toEqual({ version: 2 });
    expect(kept(one)).toBeDefined();
    expect(kept(two)).toBeDefined();
  });

  it('gives one picture to one text only, also when two ask at once', async () => {
    const { send, add, kept } = await course();
    const id = await send();
    const both = await Promise.allSettled([add(shown(id)), add(shown(id))]);
    expect(both.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    // The one that was refused did not take the file from the one that was saved.
    expect(kept(id)).toBeDefined();
    await expect(add(shown(id))).rejects.toMatchObject({ code: 'picture_missing' });
  });
});

describe('a picture that is refused', () => {
  it.each(DETAILS)('because it holds %s: it is not kept', async (_what, made) => {
    const { where, send, add, kept } = await course();
    const id = await send(jpeg(made));
    await expect(add(shown(id))).rejects.toMatchObject({ status: 400, code: 'not_accepted' });
    expect(kept(id)).toBeUndefined();
    expect(files.get(pendingKey(id))).toBeUndefined();
    expect((await store.outline(where)).sections[0]?.items).toEqual([]);
  });

  it.each<[string, Uint8Array]>([
    ['not a picture', new TextEncoder().encode('<script>')],
    ['another size than it says', jpeg({ width: 17 })],
    ['too large', new Uint8Array(PICTURE_MAX_BYTES + 1)],
  ])('because it is %s', async (_what, file) => {
    const { send, add, kept } = await course();
    const id = await send(file);
    await expect(add(shown(id))).rejects.toMatchObject({ code: 'not_accepted' });
    expect(kept(id)).toBeUndefined();
  });

  it('because it was never sent, was sent too long ago, or by or to someone else', async () => {
    const here = await course();
    const elsewhere = await course();
    const never = await here.send(null);
    const old = await here.send();
    for (const id of [
      never,
      randomUUID(),
      await here.send(jpeg(), 'teacher-2'),
      await elsewhere.send(),
    ]) {
      await expect(here.add(shown(id))).rejects.toMatchObject({ code: 'picture_missing' });
      expect(here.kept(id)).toBeUndefined();
    }
    clock = new Date(START.getTime() + 24 * 60 * 60 * 1000);
    await expect(here.add(shown(old))).rejects.toMatchObject({ code: 'picture_missing' });
  });

  it('because it was sent as a document, and the other way round', async () => {
    const { where, sectionId, send, add } = await course();
    const ask = { ...where, sectionId, actorId: TEACHER };
    const document = await store.startUpload({
      ...ask,
      fileType: 'pdf',
      idempotencyKey: randomUUID(),
    });
    files.put(pendingKey(document.uploadId), jpeg());
    await expect(add(shown(document.uploadId))).rejects.toMatchObject({ code: 'picture_missing' });

    const picture = await send(new TextEncoder().encode('%PDF-1.7'));
    const asDocument = { ...ask, uploadId: picture, title: 'Plan', idempotencyKey: randomUUID() };
    await expect(store.addDocument(asDocument)).rejects.toMatchObject({ code: 'not_accepted' });
  });

  it('leaves the other pictures to be saved without it', async () => {
    const { send, add, kept } = await course();
    const [good, bad] = [await send(), await send(new Uint8Array([1, 2, 3]))];
    await expect(add(shown(good, bad))).rejects.toMatchObject({ code: 'not_accepted' });
    expect(kept(good)).toBeUndefined();
    await add(shown(good));
    expect(kept(good)).toBeDefined();
  });

  it('because the words changed meanwhile: nothing is moved, and it can be saved again', async () => {
    const { send, add, save, kept } = await course();
    const { id } = await add(shown());
    const one = await send();
    await save(id, 1, shown());
    await expect(save(id, 1, shown(one))).rejects.toMatchObject({ code: 'conflict' });
    expect(kept(one)).toBeUndefined();
    await save(id, 2, shown(one));
    expect(kept(one)).toBeDefined();
  });

  it('takes back the copies when the words change at the last moment', async () => {
    const { send, add, save, kept } = await course();
    const { id } = await add(shown());
    const one = await send();
    const copy = files.copy;
    const copying = vi.spyOn(files, 'copy').mockImplementationOnce(async (from, to) => {
      await copy(from, to);
      await save(id, 1, shown());
    });
    await expect(save(id, 1, shown(one))).rejects.toMatchObject({ code: 'conflict' });
    copying.mockRestore();
    expect(kept(one)).toBeUndefined();
    expect(files.get(pendingKey(one))).toBeDefined();
  });
});

describe('deleting', () => {
  it('a text takes its pictures with it, and no others', async () => {
    const { send, add, outline, kept } = await course();
    const [one, two] = [await send(), await send()];
    const first = await add(shown(one));
    const second = await add(shown(two));
    await outline(3, [{ id: second.id, title: 'Notes' }]);
    expect(kept(one)).toBeUndefined();
    expect(kept(two)).toBeDefined();
    expect(first.id).not.toBe(second.id);
  });

  it('a week takes the pictures of all its texts with it', async () => {
    const { where, send, add, outline, kept } = await course();
    const [one, two] = [await send(), await send()];
    const { id } = await add(shown(one));
    await add(shown(two));
    await outline(3, [], false);
    expect(kept(one)).toBeUndefined();
    expect(kept(two)).toBeUndefined();
    expect(await store.text(where, id)).toBeUndefined();
  });
});
