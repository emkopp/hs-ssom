// Documents against DynamoDB Local and an in-memory file store
// (docs/specs/005-course-management/data-model.md). The real bucket is checked on dev.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { MAX_SECTION_ITEMS } from '@hs-ssom/shared';
import { listedItem } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCourseStore } from '../../src/data/courses.ts';
import { createMemoryFileStore, fileKey, pendingKey } from '../../src/data/files.ts';

const TABLE = 'hs-ssom-local-courses';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);
let clock = new Date('2026-12-09T12:00:00Z');
const files = createMemoryFileStore();
const store = createCourseStore({ client, tableName: TABLE, files, now: () => clock });

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

const bytes = (text: string) => new TextEncoder().encode(text);
const PDF = bytes('%PDF-1.7 some pages');

async function course() {
  const where = { classId: randomUUID(), yearId: randomUUID() };
  const sectionId = randomUUID();
  await store.saveOutline({
    ...where,
    thisWeek: null,
    syllabusOpen: false,
    version: 0,
    sections: [{ id: sectionId, title: 'One', topic: '', date: null, open: true, items: [] }],
    actorId: 'teacher-1',
    idempotencyKey: randomUUID(),
  });
  /** Starts an upload and puts the content where the form would send it. */
  async function upload(content: Uint8Array | undefined, fileType: 'pdf' | 'docx' = 'pdf') {
    const key = randomUUID();
    const started = await store.startUpload({
      ...where,
      sectionId,
      fileType,
      actorId: 'teacher-1',
      idempotencyKey: key,
    });
    if (content) files.put(pendingKey(started.uploadId), content);
    return started.uploadId;
  }
  const add = (uploadId: string, title = 'Plan', idempotencyKey: string = randomUUID()) =>
    store.addDocument({
      ...where,
      sectionId,
      uploadId,
      title,
      actorId: 'teacher-1',
      idempotencyKey,
    });
  return { where, sectionId, upload, add };
}

describe('adding a document', () => {
  it('checks the file, copies it, lists it, and clears the upload', async () => {
    const { where, sectionId, upload, add } = await course();
    const uploadId = await upload(PDF);
    const added = await add(uploadId, 'Lesson plan');

    expect(added.version).toBe(2);
    const { sections, version } = await store.outline(where);
    expect(version).toBe(2);
    expect(sections.find((one) => one.id === sectionId)?.items).toEqual([
      { id: added.id, kind: 'document', title: 'Lesson plan', fileType: 'pdf', size: PDF.length },
    ]);
    expect(files.get(fileKey(where.classId, where.yearId, added.id))).toEqual(PDF);
    expect(files.get(pendingKey(uploadId))).toBeUndefined();
    // The upload cannot be used again.
    await expect(add(uploadId)).rejects.toMatchObject({ code: 'not_accepted' });
  });

  it('gives the same document for the same request key', async () => {
    const { where, upload, add } = await course();
    const uploadId = await upload(PDF);
    const key = randomUUID();
    const first = await add(uploadId, 'Plan', key);
    const again = await add(uploadId, 'Plan', key);
    expect(again.id).toBe(first.id);
    const items = (await store.outline(where)).sections.flatMap((one) => one.items);
    expect(items).toHaveLength(1);
  });

  it('refuses a key used for another document', async () => {
    const { upload, add } = await course();
    const key = randomUUID();
    await add(await upload(PDF), 'Plan', key);
    await expect(add(await upload(PDF), 'Other', key)).rejects.toMatchObject({
      code: 'idempotency_key_reused',
    });
  });

  it.each([
    ['text that is not a PDF', bytes('just some words')],
    ['an empty file', new Uint8Array()],
    ['nothing uploaded', undefined],
  ])('refuses %s, and lists nothing', async (_what, content) => {
    const { where, upload, add } = await course();
    const uploadId = await upload(content);
    await expect(add(uploadId)).rejects.toMatchObject({ status: 400, code: 'not_accepted' });
    expect((await store.outline(where)).sections.flatMap((one) => one.items)).toEqual([]);
    expect(files.get(pendingKey(uploadId))).toBeUndefined();
  });

  it('refuses a Word upload that is a PDF', async () => {
    const { upload, add } = await course();
    await expect(add(await upload(PDF, 'docx'))).rejects.toMatchObject({ code: 'not_accepted' });
  });

  it('refuses an upload that is not there, is another person’s, or is for another section', async () => {
    const { where, sectionId, upload, add } = await course();
    await expect(add(randomUUID())).rejects.toMatchObject({ code: 'not_accepted' });

    const uploadId = await upload(PDF);
    await expect(
      store.addDocument({
        ...where,
        sectionId,
        uploadId,
        title: 'Plan',
        actorId: 'teacher-2',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'not_accepted' });

    const otherSection = randomUUID();
    await store.saveOutline({
      ...where,
      thisWeek: null,
      syllabusOpen: false,
      version: 1,
      sections: [
        { id: sectionId, title: 'One', topic: '', date: null, open: true, items: [] },
        { id: otherSection, title: 'Two', topic: '', date: null, open: true, items: [] },
      ],
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    await expect(
      store.addDocument({
        ...where,
        sectionId: otherSection,
        uploadId,
        title: 'Plan',
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'not_accepted' });
  });

  it('refuses an upload after an hour', async () => {
    const { upload, add } = await course();
    const uploadId = await upload(PDF);
    clock = new Date(clock.getTime() + 61 * 60 * 1000);
    try {
      await expect(add(uploadId)).rejects.toMatchObject({ code: 'not_accepted' });
    } finally {
      clock = new Date('2026-12-09T12:00:00Z');
    }
  });

  it('refuses a section that is not there, or is full, before using the file', async () => {
    const { where, sectionId, upload, add } = await course();
    const uploadId = await upload(PDF);
    await expect(
      store.addDocument({
        ...where,
        sectionId: randomUUID(),
        uploadId,
        title: 'Plan',
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 404 });
    // The upload is untouched, so it can still be used.
    expect(files.get(pendingKey(uploadId))).toEqual(PDF);

    // Made while there was room, as the last one cannot be.
    const spare = await upload(PDF);
    for (let one = 0; one < MAX_SECTION_ITEMS; one += 1) await add(await upload(PDF), `D${one}`);
    await expect(add(spare)).rejects.toMatchObject({ status: 400 });
    await expect(
      store.startUpload({
        ...where,
        sectionId,
        fileType: 'pdf',
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('keeps the upload form for a section that is not there from being made', async () => {
    const { where } = await course();
    await expect(
      store.startUpload({
        ...where,
        sectionId: randomUUID(),
        fileType: 'pdf',
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('gives the same upload for the same request key, and expires the record', async () => {
    const { where, sectionId } = await course();
    const key = randomUUID();
    const ask = () =>
      store.startUpload({
        ...where,
        sectionId,
        fileType: 'pdf',
        actorId: 'teacher-1',
        idempotencyKey: key,
      });
    const first = await ask();
    expect((await ask()).uploadId).toBe(first.uploadId);
    const { Item } = await client.send(
      new GetCommand({
        TableName: TABLE,
        Key: { pk: `COURSE#${where.classId}#${where.yearId}`, sk: `UPLOAD#${first.uploadId}` },
      }),
    );
    expect(Item).toMatchObject({ uploaderId: 'teacher-1', sectionId, fileType: 'pdf' });
    expect(Number(Item?.expiresAt)).toBe(Math.floor(clock.getTime() / 1000) + 3600);
    // Names and titles are not kept.
    expect(Object.keys(Item ?? {}).sort()).toEqual(
      ['expiresAt', 'fileType', 'pk', 'sectionId', 'sk', 'uploaderId'].sort(),
    );
  });

  it('adds a Word file that lists its main part', async () => {
    const { where, upload, add } = await course();
    const name = bytes('word/document.xml');
    const entry = new Uint8Array(46 + name.length);
    const view = new DataView(entry.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(28, name.length, true);
    entry.set(name, 46);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, 1, true);
    endView.setUint16(10, 1, true);
    endView.setUint32(12, entry.length, true);
    endView.setUint32(16, 10, true);
    const docx = Uint8Array.from([...bytes('0123456789'), ...entry, ...end]);

    const added = await add(await upload(docx, 'docx'), 'Reading');
    const items = (await store.outline(where)).sections.flatMap((one) => one.items);
    expect(items).toEqual([
      { id: added.id, kind: 'document', title: 'Reading', fileType: 'docx', size: docx.length },
    ]);
  });
});

/** As the route does it: a link to an item that the course lists, or nothing. */
async function linkTo(
  where: { classId: string; yearId: string },
  id: string,
  use: 'view' | 'download',
) {
  const item = listedItem(await store.outline(where), id);
  return item && store.documentLink(where, item, use);
}

describe('a link to a document', () => {
  it('is made only for a listed document, and only a PDF can be shown', async () => {
    const { where, upload, add } = await course();
    const { id } = await add(await upload(PDF), 'Plan');
    const view = await linkTo(where, id, 'view');
    expect(view).toContain(fileKey(where.classId, where.yearId, id));
    expect(view).toContain('inline');
    expect(await linkTo(where, id, 'download')).toContain('attachment');
    expect(await linkTo(where, randomUUID(), 'view')).toBeUndefined();
    // Another course cannot reach it by its ID.
    expect(
      await linkTo({ classId: where.classId, yearId: randomUUID() }, id, 'view'),
    ).toBeUndefined();
  });

  it('is not made for a text', async () => {
    const { where, sectionId } = await course();
    const text = await store.addText({
      ...where,
      sectionId,
      title: 'Notes',
      body: { type: 'doc', content: [{ type: 'paragraph' }] },
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    expect(await linkTo(where, text.id, 'download')).toBeUndefined();
  });
});

describe('removing a document with its section or item', () => {
  it('deletes the file when its item is deleted', async () => {
    const { where, sectionId, upload, add } = await course();
    const { id } = await add(await upload(PDF), 'Plan');
    expect(files.get(fileKey(where.classId, where.yearId, id))).toBeDefined();
    const { version } = await store.outline(where);
    await store.saveOutline({
      ...where,
      thisWeek: null,
      syllabusOpen: false,
      version,
      sections: [{ id: sectionId, title: 'One', topic: '', date: null, open: true, items: [] }],
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    expect(files.get(fileKey(where.classId, where.yearId, id))).toBeUndefined();
    expect(await linkTo(where, id, 'download')).toBeUndefined();
  });

  it('deletes the files of a deleted section', async () => {
    const { where, upload, add } = await course();
    const first = await add(await upload(PDF), 'One');
    const second = await add(await upload(PDF), 'Two');
    const { version } = await store.outline(where);
    await store.saveOutline({
      ...where,
      thisWeek: null,
      syllabusOpen: false,
      version,
      sections: [],
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    for (const { id } of [first, second]) {
      expect(files.get(fileKey(where.classId, where.yearId, id))).toBeUndefined();
    }
  });

  it('keeps the files of items that stay', async () => {
    const { where, sectionId, upload, add } = await course();
    const keep = await add(await upload(PDF), 'Keep');
    const drop = await add(await upload(PDF), 'Drop');
    const { version } = await store.outline(where);
    await store.saveOutline({
      ...where,
      thisWeek: null,
      syllabusOpen: false,
      version,
      sections: [
        {
          id: sectionId,
          title: 'One',
          topic: '',
          date: null,
          open: true,
          items: [{ id: keep.id, title: 'Kept' }],
        },
      ],
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    expect(files.get(fileKey(where.classId, where.yearId, keep.id))).toEqual(PDF);
    expect(files.get(fileKey(where.classId, where.yearId, drop.id))).toBeUndefined();
  });
});
