// The syllabus against DynamoDB Local (docs/specs/010-teach-and-weeks/data-model.md).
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

function course() {
  const where = { classId: randomUUID(), yearId: randomUUID() };
  const save = (version: number, words: string, idempotencyKey: string = randomUUID()) =>
    store.saveSyllabus({
      ...where,
      version,
      body: body(words),
      actorId: 'teacher-1',
      idempotencyKey,
    });
  return { where, save };
}

describe('the syllabus', () => {
  it('is nothing until it is written, also in a course with nothing else', async () => {
    const { where, save } = course();
    expect(await store.syllabus(where)).toBeUndefined();
    expect(await save(0, 'First')).toEqual({ version: 1 });
    expect(await store.syllabus(where)).toEqual({ version: 1, body: body('First') });
    expect((await store.outline(where)).version).toBe(0);
  });

  it('is changed only from the version that was read', async () => {
    const { where, save } = course();
    await save(0, 'First');
    expect(await save(1, 'Second')).toEqual({ version: 2 });
    for (const old of [0, 1, 3]) {
      await expect(save(old, 'Mine')).rejects.toMatchObject({ code: 'conflict' });
    }
    expect(await store.syllabus(where)).toEqual({ version: 2, body: body('Second') });
  });

  it('is written once when two people start it together', async () => {
    const { where, save } = course();
    const both = await Promise.allSettled([save(0, 'Mine'), save(0, 'Yours')]);
    expect(both.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await store.syllabus(where))?.version).toBe(1);
  });

  it('does a repeated save once, and refuses its key for other words', async () => {
    const { where, save } = course();
    const key = randomUUID();
    expect(await save(0, 'First', key)).toEqual({ version: 1 });
    expect(await save(0, 'First', key)).toEqual({ version: 1 });
    await expect(save(0, 'Other', key)).rejects.toMatchObject({ code: 'idempotency_key_reused' });
    expect(await store.syllabus(where)).toEqual({ version: 1, body: body('First') });
  });

  it('belongs to one class and year', async () => {
    const one = course();
    const other = course();
    await one.save(0, 'Ours');
    expect(await store.syllabus(other.where)).toBeUndefined();
    expect(
      await store.syllabus({ classId: one.where.classId, yearId: other.where.yearId }),
    ).toBeUndefined();
  });
});
