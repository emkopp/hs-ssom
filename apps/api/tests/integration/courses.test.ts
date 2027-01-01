// Course outlines against DynamoDB Local (docs/specs/005-course-management/data-model.md and
// docs/specs/010-teach-and-weeks/data-model.md, and how often a class meets in
// docs/specs/012-week-cadence/data-model.md).
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { MAX_SECTION_ITEMS, OUTLINE_MAX_BYTES, type SaveCourse } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCourseStore } from '../../src/data/courses.ts';
import { createMemoryFileStore, pendingKey } from '../../src/data/files.ts';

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
const section = (title: string, id: string = randomUUID()) => ({
  id,
  title,
  topic: '',
  date: null,
  open: true,
  items: [],
});
const rest = { thisWeek: null, syllabusOpen: false };
/** What is read back from a class that was never given a frequency. */
const kept = { ...rest, every: 'week' };
const save = (
  where: ReturnType<typeof course>,
  version: number,
  sections: SaveCourse['sections'],
  idempotencyKey: string = randomUUID(),
  change: Partial<SaveCourse> = {},
) =>
  store.saveOutline({
    ...where,
    ...rest,
    version,
    sections,
    ...change,
    actorId: 'teacher-1',
    idempotencyKey,
  });

describe('a course outline', () => {
  it('is empty until something is added', async () => {
    expect(await store.outline(course())).toEqual({ version: 0, ...kept, sections: [] });
  });

  it('keeps sections in the order given, and renames, reorders, and deletes them', async () => {
    const where = course();
    const [one, two] = [section('One'), section('Two')];
    await save(where, 0, [one, two]);
    await save(where, 1, [{ ...two, title: 'Second' }, one]);
    expect((await store.outline(where)).sections.map((s) => s.title)).toEqual(['Second', 'One']);
    await save(where, 2, [one]);
    expect(await store.outline(where)).toEqual({ version: 3, ...kept, sections: [one] });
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
    expect(await save(where, 0, sections, key)).toEqual({ version: 1, ...kept, sections });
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
      { ...section('One', sectionId), items: [{ id: itemId, title: 'Lesson plan' }] },
      section('Two', otherId),
    ]);
    expect(saved.sections[0]?.items).toEqual([{ ...item, title: 'Lesson plan' }]);

    const moved = [
      section('One', sectionId),
      { ...section('Two', otherId), items: [{ id: itemId, title: 'Plan' }] },
    ];
    await expect(save(where, 2, moved)).rejects.toMatchObject({ code: 'invalid_request' });
    const invented = [
      { ...section('One', sectionId), items: [{ id: randomUUID(), title: 'New' }] },
    ];
    await expect(save(where, 2, invented)).rejects.toMatchObject({ code: 'invalid_request' });
  });

  it('keeps a week’s topic, date, and state, and what is this week', async () => {
    const where = course();
    const week = { ...section('Week 1'), topic: 'Welcome', date: '2026-12-02' };
    const closed = { ...section('Week 2'), open: false };
    const change = { thisWeek: week.id, syllabusOpen: true };
    const saved = await save(where, 0, [week, closed], randomUUID(), change);
    expect(saved).toEqual({ version: 1, ...change, every: 'week', sections: [week, closed] });
    expect(await store.outline(where)).toEqual(saved);
    // The same key with another state is another request.
    const key = randomUUID();
    await save(where, 1, [week, closed], key, change);
    await expect(
      save(where, 1, [week, { ...closed, open: true }], key, change),
    ).rejects.toMatchObject({ code: 'idempotency_key_reused' });
  });

  it('saved before weeks could be opened is open, and stays so when it is saved again', async () => {
    const where = course();
    const Key = { pk: `COURSE#${where.classId}#${where.yearId}`, sk: 'OUTLINE' };
    const old = { id: randomUUID(), title: 'Weeks 1 and 2', items: [] };
    await client.send(
      new PutCommand({ TableName: TABLE, Item: { ...Key, version: 4, sections: [old] } }),
    );
    const read = await store.outline(where);
    expect(read).toEqual({ version: 4, ...kept, sections: [section(old.title, old.id)] });
    await save(where, 4, [section(old.title, old.id)]);
    const { Item } = await client.send(new GetCommand({ TableName: TABLE, Key }));
    expect(Item?.sections[0].open).toBe(true);
  });

  it('keeps how often the class meets, saved with the weeks it was used for', async () => {
    const where = course();
    const Key = { pk: `COURSE#${where.classId}#${where.yearId}`, sk: 'OUTLINE' };
    const one = { ...section('Week 1'), date: '2026-08-10', open: false };
    const two = { ...section('Week 2'), date: '2026-08-24', open: false };
    const saved = await save(where, 0, [one, two], randomUUID(), { every: '2-weeks' });
    expect(saved).toEqual({ version: 1, ...rest, every: '2-weeks', sections: [one, two] });
    const { Item } = await client.send(new GetCommand({ TableName: TABLE, Key }));
    expect(Item).toMatchObject({
      version: 1,
      every: '2-weeks',
      sections: [{ date: '2026-08-10' }, {}],
    });
    // A change without it, as from a page loaded before it existed, keeps it.
    await save(where, 1, [{ ...one, title: 'Welcome' }, two]);
    expect((await store.outline(where)).every).toBe('2-weeks');
    await save(where, 2, [one, two], randomUUID(), { every: 'month' });
    expect((await store.outline(where)).every).toBe('month');
  });

  it('is every week for an outline stored without a frequency', async () => {
    const where = course();
    const Key = { pk: `COURSE#${where.classId}#${where.yearId}`, sk: 'OUTLINE' };
    await client.send(
      new PutCommand({ TableName: TABLE, Item: { ...Key, ...rest, version: 2, sections: [] } }),
    );
    expect((await store.outline(where)).every).toBe('week');
  });

  it('is refused above 350 KB, and nothing is changed', async () => {
    const where = course();
    // The longest names there can be: 100 characters of four bytes each.
    const long = '\u{1F54A}'.repeat(100);
    const items = (n: number) =>
      Array.from({ length: n }, () => ({ id: randomUUID(), kind: 'text', title: long }));
    const sections = (n: number) =>
      Array.from({ length: n }, () => ({
        ...section(long),
        topic: long,
        items: items(MAX_SECTION_ITEMS),
      }));
    // Put there directly, just under the limit: a request this large is refused earlier.
    const held = sections(34);
    expect(Buffer.byteLength(JSON.stringify(held))).toBeLessThan(OUTLINE_MAX_BYTES);
    const Key = { pk: `COURSE#${where.classId}#${where.yearId}`, sk: 'OUTLINE' };
    await client.send(
      new PutCommand({ TableName: TABLE, Item: { ...Key, version: 1, sections: held } }),
    );
    const names = held.map((one) => ({
      ...one,
      items: one.items.map(({ id, title }) => ({ id, title })),
    }));
    await save(where, 1, names);
    const more = Array.from({ length: 6 }, () => ({ ...section(long), topic: long }));
    await expect(save(where, 2, [...names, ...more])).resolves.toBeDefined();
    const [last] = more;
    await expect(
      (async () => {
        for (let n = 0; n < MAX_SECTION_ITEMS; n += 1) {
          await store.addText({
            ...where,
            sectionId: last!.id,
            title: long,
            body: { type: 'doc', content: [{ type: 'paragraph' }] },
            actorId: 'teacher-1',
            idempotencyKey: randomUUID(),
          });
        }
      })(),
    ).rejects.toMatchObject({ code: 'too_large', status: 400 });
    const { version, sections: kept } = await store.outline(where);
    expect(kept).toHaveLength(40);
    expect(version).toBeGreaterThan(2);
  });
});

describe('the course of a built class (spec 024)', () => {
  const files = createMemoryFileStore();
  const classes = createCourseStore({ client, tableName: TABLE, files });
  const words = { type: 'doc' as const, content: [{ type: 'paragraph' as const }] };
  const pdf = new TextEncoder().encode('%PDF-1.7\nmade up\n%%EOF');

  async function offering() {
    const offeringId = randomUUID();
    const sectionId = randomUUID();
    await classes.saveOutline({
      offeringId,
      ...rest,
      version: 0,
      sections: [section('One', sectionId)],
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
    return { offeringId, sectionId };
  }

  it('is kept under the class ID, and its files under files/<the class ID>/', async () => {
    const { offeringId, sectionId } = await offering();
    const by = () => ({ offeringId, actorId: 'teacher-1', idempotencyKey: randomUUID() });
    const { uploadId } = await classes.startUpload({ ...by(), sectionId, fileType: 'pdf' });
    files.put(pendingKey(uploadId), pdf);
    const added = await classes.addDocument({ ...by(), sectionId, uploadId, title: 'Plan' });

    expect(files.keys()).toContain(`files/${offeringId}/${added.id}`);
    const { Item } = await client.send(
      new GetCommand({ TableName: TABLE, Key: { pk: `COURSE#${offeringId}`, sk: 'OUTLINE' } }),
    );
    expect(Item).toBeDefined();
    expect((await classes.outline({ offeringId })).sections[0]?.items).toHaveLength(1);
  });

  it('does not take one request key as the same request on two classes', async () => {
    const [one, two] = [await offering(), await offering()];
    const idempotencyKey = randomUUID();
    const add = (where: typeof one) =>
      classes.addText({
        ...where,
        title: 'Notes',
        body: words,
        actorId: 'teacher-1',
        idempotencyKey,
      });
    await add(one);
    await expect(add(two)).rejects.toMatchObject({ status: 409 });

    const upload = (where: typeof one) =>
      classes.startUpload({ ...where, fileType: 'pdf', actorId: 'teacher-1', idempotencyKey });
    expect((await upload(one)).uploadId).not.toBe((await upload(two)).uploadId);
  });
});
