// "npm run restore" against DynamoDB Local: the real reads and conditional writes, with
// changes on both sides, a stop after each step, and a save made meanwhile. Exports and file
// versions are made up (scripts/tests/fake-recovery.ts), because DynamoDB Local has neither.
import {
  CreateTableCommand,
  DeleteItemCommand,
  DeleteTableCommand,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  ScanCommand,
  TransactWriteItemsCommand,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createCourseStore } from '../../src/data/courses.ts';
import { createMemoryFileStore } from '../../src/data/files.ts';
import { createPeopleStore } from '../../src/data/people.ts';

const ENDPOINT = 'http://127.0.0.1:8000';
// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);

const RUN = randomUUID();
const tables: Record<string, string> = {
  'hs-ssom-prod-people': `restore-people-${RUN}`,
  'hs-ssom-prod-courses': `restore-courses-${RUN}`,
};

/* eslint-disable @typescript-eslint/no-explicit-any -- the scripts and the fake are loaded
   at run time, because the API's own project does not include them */
let fake: any;
let restore: any;

beforeAll(async () => {
  const load = (name: string) => import(/* @vite-ignore */ `../../../../scripts/${name}.ts`);
  const { localTables } = (await load('local-tables')) as {
    localTables: CreateTableCommandInput[];
  };
  fake = await load('tests/fake-recovery');
  restore = await load('restore');
  for (const [prod, name] of Object.entries(tables)) {
    const shape = localTables.find(
      (table) => table.TableName === prod.replace('-prod-', '-local-'),
    );
    await raw.send(new CreateTableCommand({ ...shape!, TableName: name }));
    await waitUntilTableExists({ client: raw, maxWaitTime: 30 }, { TableName: name });
  }
});
afterAll(async () => {
  for (const TableName of Object.values(tables)) {
    await raw.send(new DeleteTableCommand({ TableName }));
  }
  raw.destroy();
});

const backend = {
  async all(table: string) {
    const { Items = [] } = await raw.send(new ScanCommand({ TableName: tables[table] }));
    return Items;
  },
  async get(table: string, Key: any) {
    const { Item } = await raw.send(
      new GetItemCommand({ TableName: tables[table], Key, ConsistentRead: true }),
    );
    return Item;
  },
  async put(table: string, Item: any, condition: any) {
    const { ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues } = condition;
    await raw.send(
      new PutItemCommand({
        TableName: tables[table],
        Item,
        ConditionExpression,
        ExpressionAttributeNames,
        ExpressionAttributeValues,
      }),
    );
  },
  async delete(table: string, Key: any, condition: any) {
    const { ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues } = condition;
    await raw.send(
      new DeleteItemCommand({
        TableName: tables[table],
        Key,
        ConditionExpression,
        ExpressionAttributeNames,
        ExpressionAttributeValues,
      }),
    );
  },
  async transact(writes: any[]) {
    await raw.send(
      new TransactWriteItemsCommand({
        TransactItems: writes.map(({ TableName, ...write }) =>
          write.Item
            ? { Put: { ...write, TableName: tables[TableName] } }
            : { Delete: { ...write, TableName: tables[TableName] } },
        ),
      }),
    );
  },
};

const snapshot = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.keys(tables).map(async (table) => [
        table,
        (await backend.all(table))
          .filter((item) => !item.expiresAt)
          .map((item) => JSON.stringify(item, Object.keys(item).sort()))
          .sort(),
      ]),
    ),
  );

beforeEach(async () => {
  for (const table of Object.keys(tables)) {
    for (const item of await backend.all(table)) {
      await backend.delete(table, { pk: item.pk, sk: item.sk }, {});
    }
  }
});

/** A class with a text and a document, and two people, then changes after the chosen time. */
async function world() {
  const cloud = fake.fakeCloud(backend);
  const people = createPeopleStore({
    client,
    tableName: tables['hs-ssom-prod-people']!,
    now: cloud.now,
  });
  const files = createMemoryFileStore();
  const courses = createCourseStore({
    client,
    tableName: tables['hs-ssom-prod-courses']!,
    files,
    now: cloud.now,
  });
  const course = { classId: randomUUID(), yearId: randomUUID() };
  const by = () => ({ ...course, actorId: 'owner', idempotencyKey: randomUUID() });
  const words = (text: string) => ({
    type: 'doc' as const,
    content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
  });

  const sectionId = randomUUID();
  await courses.saveOutline({
    ...by(),
    version: 0,
    thisWeek: null,
    syllabusOpen: false,
    every: 'week',
    sections: [
      { id: sectionId, title: 'Week 1', topic: '', date: '2027-01-04', open: true, items: [] },
    ],
  });
  const kept = await courses.addText({ ...by(), sectionId, title: 'Kept', body: words('before') });
  const admin = randomUUID();
  await people.createIfAbsent({ userId: admin, email: `${admin}@example.com` });
  await people.makeAdministrator(admin, 'owner');
  const guest = randomUUID();
  await people.createIfAbsent({
    userId: guest,
    email: `${guest}@example.com`,
    status: 'approved',
    roles: ['guest'],
  });

  cloud.advance(60 * 60 * 1000);
  const at = new Date(Math.floor(cloud.now().getTime() / 60_000) * 60_000);
  const fileKey = `files/${course.classId}/${course.yearId}/${randomUUID()}`;
  cloud.addFile(fileKey, 'the plan', new Date(at.getTime() - 60_000));
  await cloud.capture(at);
  const chosenState = await snapshot();

  // After the chosen time: a change, an addition, a removal, and a changed file.
  cloud.advance(60 * 60 * 1000);
  const stored = (await courses.text(course, kept.id))!;
  await courses.saveText({
    ...by(),
    itemId: kept.id,
    version: stored.version,
    body: words('after'),
  });
  await courses.addText({ ...by(), sectionId, title: 'Added', body: words('new') });
  await people.changeStatus({
    actorId: admin,
    userId: guest,
    version: 1,
    status: 'suspended',
    idempotencyKey: randomUUID(),
  });
  cloud.removeFile(fileKey, new Date(cloud.now()));
  cloud.advance(10 * 60 * 1000);

  const lines: string[] = [];
  const deps = {
    env: { AWS_PROFILE: 'example' },
    isTTY: true,
    ask: async (question: string) => (question.includes('Give this back') ? 'yes' : 'prod'),
    log: (line: string) => lines.push(line),
    now: cloud.now,
    sleep: cloud.wait,
    dynamo: cloud.sender,
    s3: cloud.sender,
  };
  const run = () =>
    restore.runRestore(['prod', `${at.toISOString().slice(0, 16)}Z`], deps) as Promise<void>;
  return { cloud, chosenState, run, deps, lines, fileKey, course, kept, courses };
}

const matches = async (t: Awaited<ReturnType<typeof world>>) => {
  expect(await snapshot()).toEqual(t.chosenState);
  expect(t.cloud.file(t.fileKey)).toBe('the plan');
  expect(t.lines.join('\n')).toContain('Matches the chosen time');
};

describe('a restore', () => {
  it('returns both tables and the files to the chosen time', async () => {
    const t = await world();
    await t.run();
    await matches(t);
  });

  it.each(['CopyObject', 'PutItem', 'DeleteItem', 'PutObject'])(
    'stopped at its first "%s", is finished by running it again',
    async (step) => {
      const t = await world();
      t.cloud.hooks.before = async (name: string) => {
        if (name !== step) return;
        t.cloud.hooks.before = undefined;
        throw new Error(`stopped at ${step}`);
      };
      await expect(t.run()).rejects.toThrow(/stopped/);
      await t.run();
      await matches(t);
    },
  );

  it('stopped after the first item was written, is finished too', async () => {
    const t = await world();
    let writes = 0;
    t.cloud.hooks.before = async (name: string) => {
      if (name === 'PutItem' && (writes += 1) === 2) throw new Error('stopped');
    };
    await expect(t.run()).rejects.toThrow(/stopped/);
    t.cloud.hooks.before = undefined;
    await t.run();
    await matches(t);
  });

  it('reports an item saved meanwhile and does not overwrite it', async () => {
    const t = await world();
    t.cloud.hooks.before = async (name: string, input: any) => {
      if (name !== 'PutItem' || input.Item.sk.S !== `TEXT#${t.kept.id}`) return;
      t.cloud.hooks.before = undefined;
      const stored = (await t.courses.text(t.course, t.kept.id))!;
      await t.courses.saveText({
        ...t.course,
        actorId: 'owner',
        idempotencyKey: randomUUID(),
        itemId: t.kept.id,
        version: stored.version,
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'meanwhile' }] }],
        },
      });
    };
    await t.run();
    expect(JSON.stringify(await t.courses.text(t.course, t.kept.id))).toContain('meanwhile');
    expect(t.lines.join('\n')).toMatch(/not overwritten/);
    expect(t.lines.join('\n')).not.toContain('Matches the chosen time');
  });

  it('puts a person back in a built class, both sides together', async () => {
    const t = await world();
    const people = 'hs-ssom-prod-people';
    const guest = (await backend.all(people)).find((item) =>
      item.roles?.L?.some((role: { S?: string }) => role.S === 'guest'),
    )!;
    const userId = String(guest.pk?.S).slice('PERSON#'.length);
    const offeringId = randomUUID();
    const kept = { as: { S: 'student' }, addedBy: { S: 'owner' } };
    const person = { pk: { S: `PERSON#${userId}` }, sk: { S: `OFFERING#${offeringId}` } };
    const member = { pk: { S: `OFFERING#${offeringId}` }, sk: { S: `MEMBER#${userId}` } };
    const offering = { pk: { S: 'LIST#OFFERING' }, sk: { S: offeringId }, version: { N: '1' } };
    for (const item of [offering, { ...person, ...kept }, { ...member, ...kept }]) {
      await backend.put(people, item, {});
    }
    const at = new Date(Math.floor(t.cloud.now().getTime() / 60_000) * 60_000);
    await t.cloud.capture(at);
    const chosen = await snapshot();

    await backend.transact([
      { TableName: people, Key: person },
      { TableName: people, Key: member },
    ]);
    t.cloud.advance(10 * 60 * 1000);
    await restore.runRestore(['prod', `${at.toISOString().slice(0, 16)}Z`], t.deps);
    expect(await snapshot()).toEqual(chosen);
  });

  it('is ended by "confirm", which deletes the exports', async () => {
    const t = await world();
    await t.run();
    expect(t.cloud.held('exports/').length).toBeGreaterThan(0);
    await restore.runRestore(['prod', 'confirm'], t.deps);
    expect(t.cloud.held('exports/')).toEqual([]);
  });
});
