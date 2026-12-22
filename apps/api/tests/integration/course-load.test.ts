// "npm run course" against DynamoDB Local and an in-memory file store: what it adds, and that
// running it again neither repeats nor overwrites anything. The real bucket is checked on dev.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createCourseStore } from '../../src/data/courses.ts';
import { createMemoryFileStore, fileKey } from '../../src/data/files.ts';
import { createPeopleStore } from '../../src/data/people.ts';

const ENDPOINT = 'http://127.0.0.1:8000';
// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);
const files = createMemoryFileStore();
const courses = createCourseStore({ client, tableName: 'hs-ssom-local-courses', files });
const people = createPeopleStore({ client, tableName: 'hs-ssom-local-people' });

type Body =
  Awaited<ReturnType<typeof courses.text>> extends { body: infer B } | undefined ? B : never;
interface Script {
  loadCourse(
    file: unknown,
    stores: unknown,
    options: { update: boolean; log: (line: string) => void },
  ): Promise<{ classId: string; yearId: string }>;
}
let script: Script;

beforeAll(async () => {
  // Named at run time, because the API's own project does not include the scripts.
  const load = (name: string) => import(/* @vite-ignore */ `../../../../scripts/${name}.ts`);
  const tables = (await load('local-tables')) as { createLocalTables(at: string): Promise<void> };
  await tables.createLocalTables(ENDPOINT);
  script = (await load('course')) as Script;
});
afterAll(() => raw.destroy());

const body = (text: string): Body => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});
const PDF = new TextEncoder().encode('%PDF-1.7 pages');

function setup() {
  const file = {
    className: `Class ${randomUUID()}`,
    yearName: `Year ${randomUUID()}`,
    every: '2-weeks',
    thisWeek: 'Week 1',
    syllabusOpen: true,
    syllabus: body('Welcome'),
    weeks: [
      {
        title: 'Week 1',
        topic: 'Beginnings',
        date: '2026-08-24',
        open: true,
        items: [
          { kind: 'text', title: 'This week', body: body('Read') },
          { kind: 'document', title: 'Plan', file: 'plan.pdf', fileType: 'pdf', bytes: PDF },
        ],
      },
      { title: 'Week 2', topic: '', date: '2026-09-07', open: false, items: [] },
    ],
  };
  const sendFile = vi.fn(async (form: { fields: Record<string, string> }, sent: Blob) => {
    files.put(form.fields.key ?? '', new Uint8Array(await sent.arrayBuffer()));
  });
  const run = (update = false) =>
    script.loadCourse(file, { courses, people, sendFile }, { update, log: () => undefined });
  return { file, run, sendFile };
}

it('adds the class, its weeks, texts, documents, and syllabus, and opens them', async () => {
  const { file, run } = setup();
  const course = await run();

  expect((await people.entry('class', course.classId))?.name).toBe(file.className);
  const outline = await courses.outline(course);
  expect(outline).toMatchObject({ every: '2-weeks', syllabusOpen: true });
  expect(outline.sections).toMatchObject([
    { title: 'Week 1', topic: 'Beginnings', date: '2026-08-24', open: true },
    { title: 'Week 2', date: '2026-09-07', open: false, items: [] },
  ]);
  expect(outline.thisWeek).toBe(outline.sections[0]?.id);
  const [text, plan] = outline.sections[0]?.items ?? [];
  expect((await courses.text(course, text?.id ?? ''))?.body).toEqual(body('Read'));
  expect(plan).toMatchObject({ kind: 'document', title: 'Plan', size: PDF.length });
  expect(files.get(fileKey(course.classId, course.yearId, plan?.id ?? ''))).toEqual(PDF);
  expect((await courses.syllabus(course))?.body).toEqual(body('Welcome'));
});

it('changes nothing the second time', async () => {
  const { run, sendFile } = setup();
  const course = await run();
  const before = await courses.outline(course);
  expect(await run()).toEqual(course);
  expect(await courses.outline(course)).toEqual(before);
  expect(sendFile).toHaveBeenCalledTimes(1);
});

it('goes on after a failure, and shows students nothing until it is done', async () => {
  const { run, sendFile, file } = setup();
  sendFile.mockRejectedValueOnce(new Error('offline'));
  await expect(run()).rejects.toThrow('offline');
  const id = async (kind: 'class' | 'year', name: string) =>
    (await people.entries(kind)).find((one) => one.name === name)?.id ?? '';
  const course = {
    classId: await id('class', file.className),
    yearId: await id('year', file.yearName),
  };
  expect((await courses.outline(course)).sections.some((one) => one.open)).toBe(false);

  await run();
  const [week] = (await courses.outline(course)).sections;
  expect(week?.open).toBe(true);
  expect(week?.items.map((one) => one.title)).toEqual(['This week', 'Plan']);
});

it('keeps what was changed on the site, unless told to update', async () => {
  const { file, run } = setup();
  const course = await run();
  const itemId = (await courses.outline(course)).sections[0]?.items[0]?.id ?? '';
  const words = async () => (await courses.text(course, itemId))?.body;
  const week = file.weeks[0];
  if (week) {
    week.date = '2026-08-10';
    week.items[0] = { kind: 'text', title: 'This week', body: body('New words') };
  }
  await run();
  expect(await words()).toEqual(body('Read'));
  expect((await courses.outline(course)).sections[0]?.date).toBe('2026-08-24');
  await run(true);
  expect(await words()).toEqual(body('New words'));
  expect((await courses.outline(course)).sections[0]?.date).toBe('2026-08-10');
});

it('fills in a syllabus that has only headings, and keeps one with words', async () => {
  const { run } = setup();
  const course = await run();
  const write = async (content: Body['content']) =>
    courses.saveSyllabus({
      ...course,
      version: (await courses.syllabus(course))?.version ?? 0,
      body: { type: 'doc', content },
      actorId: 'teacher-1',
      idempotencyKey: randomUUID(),
    });
  const heading = { ...body('About')['content'][0], type: 'heading', attrs: { level: 2 } };

  await write([heading, { type: 'paragraph' }]);
  await run();
  expect((await courses.syllabus(course))?.body).toEqual(body('Welcome'));

  await write([heading, ...body('Mine').content]);
  await run();
  expect((await courses.syllabus(course))?.body.content).toHaveLength(2);
});
