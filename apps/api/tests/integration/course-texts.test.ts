// Written texts against DynamoDB Local (docs/specs/005-course-management/data-model.md).
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCourseStore } from '../../src/data/courses.ts';
import { createMemoryFileStore } from '../../src/data/files.ts';

const TABLE = 'hs-ssom-local-courses';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const store = createCourseStore({
  client: DynamoDBDocumentClient.from(raw),
  tableName: TABLE,
  files: createMemoryFileStore(),
});

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

const body = (words: string) => ({
  type: 'doc' as const,
  content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }],
});

/** A course with one section, and what is needed to change it. */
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
  const addText = (title: string, words: string, idempotencyKey: string = randomUUID()) =>
    store.addText({
      ...where,
      sectionId,
      title,
      body: body(words),
      actorId: 'teacher-1',
      idempotencyKey,
    });
  return { where, sectionId, addText };
}

describe('a written text', () => {
  it('is added to its section and read back', async () => {
    const { where, sectionId, addText } = await course();
    const added = await addText('Notes', 'First words');
    expect(added.version).toBe(1);
    const outline = await store.outline(where);
    expect(outline.version).toBe(2);
    expect(outline.sections[0]).toEqual({
      id: sectionId,
      title: 'One',
      topic: '',
      date: null,
      open: true,
      items: [{ id: added.id, kind: 'text', title: 'Notes' }],
    });
    expect(await store.text(where, added.id)).toEqual({ version: 1, body: body('First words') });
  });

  it('is nothing before it is added', async () => {
    const { where } = await course();
    expect(await store.text(where, randomUUID())).toBeUndefined();
  });

  it('is changed from the version that was read', async () => {
    const { where, addText } = await course();
    const { id } = await addText('Notes', 'First');
    const change = (version: number, words: string) =>
      store.saveText({
        ...where,
        itemId: id,
        version,
        body: body(words),
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      });
    expect(await change(1, 'Second')).toEqual({ version: 2 });
    await expect(change(1, 'Mine')).rejects.toMatchObject({ code: 'conflict' });
    expect((await store.text(where, id))?.body).toEqual(body('Second'));
  });

  it('cannot be changed when it does not exist', async () => {
    const { where } = await course();
    await expect(
      store.saveText({
        ...where,
        itemId: randomUUID(),
        version: 1,
        body: body('x'),
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('does a repeated add once, and refuses its key for another text', async () => {
    const { where, addText } = await course();
    const key = randomUUID();
    const first = await addText('Notes', 'Words', key);
    expect(await addText('Notes', 'Words', key)).toEqual(first);
    await expect(addText('Other', 'Words', key)).rejects.toMatchObject({
      code: 'idempotency_key_reused',
    });
    expect((await store.outline(where)).sections[0]?.items).toHaveLength(1);
  });

  it('is refused for a section that is not in the course', async () => {
    const { where } = await course();
    await expect(
      store.addText({
        ...where,
        sectionId: randomUUID(),
        title: 'Notes',
        body: body('x'),
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is refused in a section that holds 20 items', async () => {
    const { addText } = await course();
    for (let n = 0; n < 20; n += 1) await addText(`Text ${n}`, 'x');
    await expect(addText('One too many', 'x')).rejects.toMatchObject({
      code: 'invalid_request',
    });
  });

  it('is retitled and reordered with the outline, and removed with its item', async () => {
    const { where, sectionId, addText } = await course();
    const [one, two] = [await addText('One', 'a'), await addText('Two', 'b')];
    const save = async (items: { id: string; title: string }[]) =>
      store.saveOutline({
        ...where,
        thisWeek: null,
        syllabusOpen: false,
        version: (await store.outline(where)).version,
        sections: [{ id: sectionId, title: 'One', topic: '', date: null, open: true, items }],
        actorId: 'teacher-1',
        idempotencyKey: randomUUID(),
      });
    await save([
      { id: two.id, title: 'Second' },
      { id: one.id, title: 'First' },
    ]);
    expect((await store.outline(where)).sections[0]?.items.map((i) => i.title)).toEqual([
      'Second',
      'First',
    ]);
    await save([{ id: two.id, title: 'Second' }]);
    expect(await store.text(where, one.id)).toBeUndefined();
    expect(await store.text(where, two.id)).toBeDefined();
    // A whole section goes with its texts.
    await store.saveOutline({
      ...where,
      thisWeek: null,
      syllabusOpen: false,
      version: (await store.outline(where)).version,
      sections: [],
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    expect(await store.text(where, two.id)).toBeUndefined();
  });
});
