// The approved email list against DynamoDB Local (data-model.md "approved-emails"). Start
// it first with "docker compose up -d", then run "npm run test:integration".
//
// The table is shared by every test, so each test uses its own addresses and looks only
// at them.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

interface ApprovedEmail {
  email: string;
  addedAt: string;
}

interface ApprovedEmailsStore {
  isApproved(email: string): Promise<boolean>;
  /** Returns the entry as stored. */
  add(email: string): Promise<ApprovedEmail>;
  /** Returns false when the address was not on the list. */
  remove(email: string): Promise<boolean>;
  /** Sorted by address. */
  list(): Promise<ApprovedEmail[]>;
}

interface ApprovedEmailsModule {
  createApprovedEmailsStore(options: {
    client: DynamoDBDocumentClient;
    tableName: string;
    now?: () => Date;
  }): ApprovedEmailsStore;
}

const TABLE = 'hs-ssom-local-approved-emails';
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const config = {
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
};
const raw = new DynamoDBClient(config);

type Sent = { command: string; input: Record<string, unknown> };

/** A client that records its requests, and can change them first. */
function recordingClient(change?: (sent: Sent) => void) {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient(config));
  const sent: Sent[] = [];
  client.middlewareStack.add(
    (next, context) => (args) => {
      const request = {
        command: String(context.commandName),
        input: args.input as Record<string, unknown>,
      };
      change?.(request);
      sent.push(request);
      return next(args);
    },
    { step: 'initialize', name: 'recordRequests' },
  );
  return { client, sent };
}

const { client, sent } = recordingClient();

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const tables = (await import(/* @vite-ignore */ modulePath)) as {
    createLocalTables(endpoint: string): Promise<void>;
  };
  await tables.createLocalTables(ENDPOINT);
});

const used: string[] = [];
const reader = DynamoDBDocumentClient.from(raw);

afterAll(async () => {
  for (const email of used) {
    await reader.send(new DeleteCommand({ TableName: TABLE, Key: { email } }));
  }
  raw.destroy();
});

async function createStore(
  options: { now?: () => Date; client?: DynamoDBDocumentClient; tableName?: string } = {},
) {
  // A variable keeps the typecheck passing until T057 creates the module.
  const modulePath = '../../src/data/approved-emails.ts';
  const { createApprovedEmailsStore } = (await import(
    /* @vite-ignore */ modulePath
  )) as ApprovedEmailsModule;
  return createApprovedEmailsStore({ client, tableName: TABLE, ...options });
}

/** A new address, written the way it should be stored. */
function newEmail(name = 'person') {
  const email = `${name}.${randomUUID()}@example.com`;
  used.push(email);
  return email;
}

const storedItem = async (email: string) =>
  (await reader.send(new GetCommand({ TableName: TABLE, Key: { email }, ConsistentRead: true })))
    .Item;

describe('adding an address', () => {
  it('stores exactly the address and the time it was added', async () => {
    const now = new Date('2026-11-30T12:00:00.123Z');
    const store = await createStore({ now: () => now });
    const email = newEmail();
    const expected = { email, addedAt: now.toISOString() };
    expect(await store.add(email)).toEqual(expected);
    expect(await storedItem(email)).toEqual(expected);
  });

  it('stores it trimmed and lower-cased', async () => {
    const store = await createStore();
    const email = newEmail();
    const typed = `  ${email.toUpperCase()} `;
    expect((await store.add(typed)).email).toBe(email);
    expect(await storedItem(email)).toBeDefined();
    expect(await storedItem(typed)).toBeUndefined();
  });

  it('keeps one entry when added again in another spelling', async () => {
    const store = await createStore();
    const email = newEmail();
    await store.add(email);
    await store.add(`${email.toUpperCase()} `);
    expect((await store.list()).filter((entry) => entry.email === email)).toHaveLength(1);
  });

  it.each(['', '   '])('refuses %j and writes nothing', async (blank) => {
    const store = await createStore();
    sent.length = 0;
    await expect(store.add(blank)).rejects.toThrow(/email address/i);
    expect(sent).toEqual([]);
  });
});

describe('checking an address', () => {
  it('finds it in any letter case and with surrounding spaces', async () => {
    const store = await createStore();
    const email = newEmail();
    await store.add(email.toUpperCase());
    for (const spelling of [
      email,
      email.toUpperCase(),
      `  ${email}  `,
      `\t${email.toUpperCase()}\n`,
    ]) {
      expect(await store.isApproved(spelling), JSON.stringify(spelling)).toBe(true);
    }
  });

  it('refuses other addresses, including ones that only look similar', async () => {
    const store = await createStore();
    const email = newEmail();
    await store.add(email);
    const [name, domain] = email.split('@') as [string, string];
    for (const other of [
      newEmail(),
      `x${email}`,
      `${email}x`,
      `${name}+tag@${domain}`,
      `${name.replace('.', '')}@${domain}`,
      `${name}@sub.${domain}`,
    ]) {
      expect(await store.isApproved(other), other).toBe(false);
    }
  });

  it.each(['', '   '])('refuses %j without reading', async (blank) => {
    const store = await createStore();
    sent.length = 0;
    expect(await store.isApproved(blank)).toBe(false);
    expect(sent).toEqual([]);
  });

  // So an address works as soon as it is added, and stops as soon as it is removed.
  it('is one strongly consistent read of that address', async () => {
    const store = await createStore();
    const email = newEmail();
    sent.length = 0;
    await store.isApproved(email.toUpperCase());
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      command: 'GetItemCommand',
      input: { TableName: TABLE, Key: { email }, ConsistentRead: true },
    });
  });

  // A failure must never look like an answer.
  it('fails, rather than answering, when the table cannot be read', async () => {
    const store = await createStore({ tableName: 'hs-ssom-local-no-such-table' });
    await expect(store.isApproved(newEmail())).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
    });
  });
});

describe('removing an address', () => {
  it('removes it, given any spelling, and says it was there', async () => {
    const store = await createStore();
    const email = newEmail();
    await store.add(email);
    expect(await store.remove(`  ${email.toUpperCase()} `)).toBe(true);
    expect(await store.isApproved(email)).toBe(false);
    expect(await storedItem(email)).toBeUndefined();
  });

  it('says when the address was not on the list', async () => {
    const store = await createStore();
    expect(await store.remove(newEmail())).toBe(false);
  });

  it('leaves other addresses alone', async () => {
    const store = await createStore();
    const kept = newEmail('kept');
    const removed = newEmail('removed');
    await store.add(kept);
    await store.add(removed);
    await store.remove(removed);
    expect(await store.isApproved(kept)).toBe(true);
  });
});

describe('listing addresses', () => {
  it('returns each address and its time, sorted by address', async () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    const store = await createStore({ now: () => now });
    const emails = ['c', 'a', 'b'].map((name) => newEmail(name));
    for (const email of emails) await store.add(email);

    const mine = (await store.list()).filter((entry) => emails.includes(entry.email));
    expect(mine).toEqual(
      [...emails].sort().map((email) => ({ email, addedAt: now.toISOString() })),
    );
  });

  // DynamoDB returns a long list in parts. A one-item limit forces that here.
  it('reads every part of the list', async () => {
    const oneAtATime = recordingClient((request) => {
      if (request.command === 'ScanCommand') request.input.Limit = 1;
    });
    const store = await createStore({ client: oneAtATime.client });
    const emails = [newEmail(), newEmail(), newEmail()];
    for (const email of emails) await store.add(email);

    oneAtATime.sent.length = 0;
    const listed = (await store.list()).map((entry) => entry.email);
    expect(listed).toEqual(expect.arrayContaining(emails));
    expect(oneAtATime.sent.filter((r) => r.command === 'ScanCommand').length).toBeGreaterThan(
      emails.length - 1,
    );
    const all = await reader.send(new ScanCommand({ TableName: TABLE, ConsistentRead: true }));
    expect(listed).toHaveLength(all.Count ?? 0);
  });
});
