// Course outlines against DynamoDB Local (specs/005-course-management/data-model.md).
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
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
const client = DynamoDBDocumentClient.from(raw);
const store = createCourseStore({ client, tableName: TABLE, files: createMemoryFileStore() });

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});
afterAll(() => raw.destroy());

// A course of its own for each test.
const course = () => ({ classId: randomUUID(), yearId: randomUUID() });
const section = (title: string, id: string = randomUUID()) => ({ id, title, items: [] });
const save = (
  where: ReturnType<typeof course>,
  version: number,
  sections: Parameters<typeof store.saveOutline>[0]['sections'],
  idempotencyKey: string = randomUUID(),
) => store.saveOutline({ ...where, version, sections, actorId: 'teacher-1', idempotencyKey });

describe('a course outline', () => {
  it('is empty until something is added', async () => {
    expect(await store.outline(course())).toEqual({ version: 0, sections: [] });
  });

  it('keeps sections in the order given, and renames, reorders, and deletes them', async () => {
    const where = course();
    const [one, two] = [section('One'), section('Two')];
    await save(where, 0, [one, two]);
    await save(where, 1, [{ ...two, title: 'Second' }, one]);
    expect((await store.outline(where)).sections.map((s) => s.title)).toEqual(['Second', 'One']);
    await save(where, 2, [one]);
    expect(await store.outline(where)).toEqual({ version: 3, sections: [one] });
  });

  it('refuses a change made from an old view', async () => {
    const where = course();
    await save(where, 0, [section('One')]);
    await expect(save(where, 0, [section('Mine')])).rejects.toMatchObject({ code: 'conflict' });
    expect((await store.outline(where)).sections[0]?.title).toBe('One');
  });

  it('lets only one of two changes at once through', async () => {
    const where = course();
    const results = await Promise.allSettled([
      save(where, 0, [section('A')]),
      save(where, 0, [section('B')]),
    ]);
    expect(results.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    expect((await store.outline(where)).version).toBe(1);
  });

  it('does a repeated request once, and refuses its key for another', async () => {
    const where = course();
    const sections = [section('One')];
    const key = randomUUID();
    await save(where, 0, sections, key);
    expect(await save(where, 0, sections, key)).toEqual({ version: 1, sections });
    await expect(save(where, 1, [], key)).rejects.toMatchObject({
      code: 'idempotency_key_reused',
    });
  });

  it('keeps items as they are, and never creates or moves one', async () => {
    const where = course();
    const [sectionId, itemId, otherId] = [randomUUID(), randomUUID(), randomUUID()];
    const item = { id: itemId, kind: 'document', title: 'Plan', fileType: 'pdf', size: 10 };
    // Items are added by later routes, so this one is put there directly.
    await client.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          pk: `COURSE#${where.classId}#${where.yearId}`,
          sk: 'OUTLINE',
          version: 1,
          sections: [
            { id: sectionId, title: 'One', items: [item] },
            { id: otherId, title: 'Two', items: [] },
          ],
        },
      }),
    );
    const saved = await save(where, 1, [
      { id: sectionId, title: 'One', items: [{ id: itemId, title: 'Lesson plan' }] },
      section('Two', otherId),
    ]);
    expect(saved.sections[0]?.items).toEqual([{ ...item, title: 'Lesson plan' }]);

    const moved = [
      section('One', sectionId),
      { id: otherId, title: 'Two', items: [{ id: itemId, title: 'Plan' }] },
    ];
    await expect(save(where, 2, moved)).rejects.toMatchObject({ code: 'invalid_request' });
    const invented = [{ id: sectionId, title: 'One', items: [{ id: randomUUID(), title: 'New' }] }];
    await expect(save(where, 2, invented)).rejects.toMatchObject({ code: 'invalid_request' });
  });
});
