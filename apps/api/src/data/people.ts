// People in DynamoDB (specs/004-roles-and-admin/data-model.md).
//
// Each change is written with a condition on the item's "version" (an optimistic lock): it
// succeeds only if nothing changed the item since it was read. Only PutItem is used for
// writes, which is all the functions' permissions allow.
import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
  type PutCommandInput,
} from '@aws-sdk/lib-dynamodb';
import {
  QUEUE_PAGE_SIZE,
  type Decision,
  type Placement,
  type Queue,
  type Role,
  type Status,
} from '@hs-ssom/shared';
import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../lib/errors.ts';
import { normalizeEmail } from './approved-emails.ts';

export interface Person {
  userId: string;
  email: string;
  name?: string | undefined;
  status: Status;
  roles: Role[];
  placements: Placement[];
  createdAt: string;
  version: number;
}

export interface ChangeRecord {
  actor: string;
  action: string;
  at: string;
}

export interface NewPerson {
  userId: string;
  email: string;
  status?: Status;
  roles?: Role[];
}

export type DecisionInput = Decision & {
  actorId: string;
  userId: string;
  idempotencyKey: string;
};

export interface PeopleStore {
  /** Waiting people, oldest first. Eventually consistent. */
  queue(options: { cursor?: string | undefined; pageSize?: number | undefined }): Promise<Queue>;
  /** Approves or declines. Repeating a request with its key changes nothing. */
  decide(input: DecisionInput): Promise<Person>;
  /** Returns false when the account already has a record, which is left as it is. */
  createIfAbsent(person: NewPerson): Promise<boolean>;
  get(userId: string): Promise<Person | undefined>;
  findByEmail(email: string): Promise<Person | undefined>;
  /** In name order. Eventually consistent: a change may take a moment to show. */
  listByStatus(status: Status): Promise<Person[]>;
  /** A new person moves into the approval queue. */
  setName(userId: string, name: string, idempotencyKey?: string): Promise<Person>;
  /** Returns false when the person is already an approved administrator. */
  makeAdministrator(userId: string, actor: string): Promise<boolean>;
  /** Newest first. */
  changes(userId: string): Promise<ChangeRecord[]>;
}

export interface PeopleStoreOptions {
  client: DynamoDBDocumentClient;
  tableName: string;
  now?: () => Date;
}

const key = (userId: string) => ({ pk: `PERSON#${userId}`, sk: 'PROFILE' });
const ADMIN_COUNT = { pk: 'COUNT#ADMIN', sk: 'COUNT' };
const CHANGE_PREFIX = 'CHANGE#';

const noSuchPerson = () => new AppError(404, 'not_found', 'There is no such person.');
const changedMeanwhile = () =>
  new AppError(409, 'conflict', 'Something else changed this first. Please try again.');

const keyReused = () =>
  new AppError(409, 'idempotency_key_reused', 'This request key was already used.');
const badCursor = () => new AppError(400, 'invalid_request', 'The request is not valid.');

/** How long a request key is remembered. */
const IDEMPOTENCY_SECONDS = 24 * 60 * 60;

type Item = Record<string, unknown>;

// A cursor holds only the two values that differ between queue items, so that a client
// cannot use one to start a query anywhere else.
const encodeCursor = (key: Item) =>
  Buffer.from(JSON.stringify([key.pk, key.queuedAt])).toString('base64url');

function decodeCursor(cursor: string): Item {
  try {
    const [pk, queuedAt] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown[];
    if (typeof pk === 'string' && pk.startsWith('PERSON#') && typeof queuedAt === 'string') {
      return { pk, sk: 'PROFILE', queue: 'waiting', queuedAt };
    }
  } catch {
    // Falls through to the refusal.
  }
  throw badCursor();
}

function toPerson(item: Item): Person {
  return {
    userId: String(item.userId),
    email: String(item.email),
    ...(item.name === undefined ? {} : { name: String(item.name) }),
    status: item.status as Status,
    roles: item.roles as Role[],
    placements: item.placements as Placement[],
    createdAt: String(item.createdAt),
    version: Number(item.version),
  };
}

export function createPeopleStore(options: PeopleStoreOptions): PeopleStore {
  const { client, tableName: TableName } = options;
  const now = options.now ?? (() => new Date());

  async function read(userId: string): Promise<Item | undefined> {
    // Strongly consistent, so a change to someone's access applies to their next request.
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: key(userId), ConsistentRead: true }),
    );
    return Item;
  }

  /** The write of an item that must still be at the version that was read. */
  const unchanged = (item: Item, previousVersion: unknown) => ({
    TableName,
    Item: item,
    ConditionExpression: '#version = :previous',
    ExpressionAttributeNames: { '#version': 'version' },
    ExpressionAttributeValues: { ':previous': previousVersion },
  });

  /** Whether this actor already made this request. Refuses a key used for another one. */
  async function alreadyDone(actorId: string, requestKey: string, fingerprint: string) {
    const { Item } = await client.send(
      new GetCommand({
        TableName,
        Key: { pk: `IDEM#${actorId}`, sk: requestKey },
        ConsistentRead: true,
      }),
    );
    // DynamoDB removes expired items late, so the time is compared here too.
    if (!Item || Number(Item.expiresAt) <= now().getTime() / 1000) return false;
    if (Item.fingerprint !== fingerprint) throw keyReused();
    return true;
  }

  const fingerprintOf = (...parts: unknown[]) =>
    createHash('sha256').update(JSON.stringify(parts)).digest('hex');

  const rememberRequest = (actorId: string, requestKey: string, fingerprint: string) => {
    const seconds = Math.floor(now().getTime() / 1000);
    return {
      TableName,
      Item: {
        pk: `IDEM#${actorId}`,
        sk: requestKey,
        fingerprint,
        expiresAt: seconds + IDEMPOTENCY_SECONDS,
      },
      ConditionExpression: 'attribute_not_exists(pk) OR expiresAt <= :now',
      ExpressionAttributeValues: { ':now': seconds },
    };
  };

  /** The write that adds one to the number of administrators. */
  async function countOneMoreAdministrator() {
    const { Item: counter } = await client.send(
      new GetCommand({ TableName, Key: ADMIN_COUNT, ConsistentRead: true }),
    );
    const total = Number(counter?.total ?? 0);
    return {
      TableName,
      Item: { ...ADMIN_COUNT, total: total + 1 },
      ...(counter
        ? {
            ConditionExpression: '#total = :total',
            ExpressionAttributeNames: { '#total': 'total' },
            ExpressionAttributeValues: { ':total': total },
          }
        : { ConditionExpression: 'attribute_not_exists(pk)' }),
    };
  }

  const changeRecord = (before: Item, after: Item, actor: string, action: string) => {
    const at = now().toISOString();
    return {
      TableName,
      Item: {
        pk: before.pk,
        sk: `${CHANGE_PREFIX}${at}#${randomUUID()}`,
        actor,
        action,
        before: { status: before.status, roles: before.roles },
        after: { status: after.status, roles: after.roles },
        at,
      },
    };
  };

  /** Writes all or nothing. Returns false when a condition was not met. */
  async function transact(items: PutCommandInput[]): Promise<boolean> {
    try {
      await client.send(new TransactWriteCommand({ TransactItems: items.map(put) }));
      return true;
    } catch (error) {
      if (error instanceof TransactionCanceledException) return false;
      throw error;
    }
  }

  const put = (write: PutCommandInput) => ({ Put: write });

  return {
    async queue({ cursor, pageSize = QUEUE_PAGE_SIZE }) {
      const page = await client.send(
        new QueryCommand({
          TableName,
          IndexName: 'byQueue',
          KeyConditionExpression: '#queue = :waiting',
          ExpressionAttributeNames: { '#queue': 'queue' },
          ExpressionAttributeValues: { ':waiting': 'waiting' },
          Limit: pageSize,
          ...(cursor === undefined ? {} : { ExclusiveStartKey: decodeCursor(cursor) }),
        }),
      );
      return {
        people: (page.Items ?? []).map((item) => ({
          userId: String(item.userId),
          name: String(item.name),
          email: String(item.email),
          queuedAt: String(item.queuedAt),
          version: Number(item.version),
        })),
        nextCursor: page.LastEvaluatedKey ? encodeCursor(page.LastEvaluatedKey) : null,
      };
    },

    async decide(input) {
      const { actorId, userId, idempotencyKey, version, decision } = input;
      const role = input.decision === 'approve' ? input.role : null;
      const fingerprint = fingerprintOf('decision', userId, version, decision, role);
      const current = async () => {
        const item = await read(userId);
        if (!item) throw noSuchPerson();
        return item;
      };
      if (await alreadyDone(actorId, idempotencyKey, fingerprint)) {
        return toPerson(await current());
      }

      const item = await current();
      const allowed =
        item.status === 'waiting' || (item.status === 'declined' && decision === 'approve');
      if (item.version !== version || !allowed) throw changedMeanwhile();

      const next: Item = {
        ...item,
        status: role ? 'approved' : 'declined',
        roles: role ? [role] : [],
        version: version + 1,
      };
      delete next.queue;

      const written = await transact([
        unchanged(next, version),
        changeRecord(item, next, actorId, decision),
        rememberRequest(actorId, idempotencyKey, fingerprint),
        ...(role === 'administrator' ? [await countOneMoreAdministrator()] : []),
      ]);
      if (!written) {
        // The same request may have been sent twice at once.
        if (await alreadyDone(actorId, idempotencyKey, fingerprint)) {
          return toPerson(await current());
        }
        throw changedMeanwhile();
      }
      return toPerson(next);
    },

    async createIfAbsent({ userId, email, status = 'new', roles = [] }) {
      const address = normalizeEmail(email);
      try {
        await client.send(
          new PutCommand({
            TableName,
            Item: {
              ...key(userId),
              userId,
              email: address,
              nameKey: address,
              status,
              roles,
              placements: [],
              createdAt: now().toISOString(),
              version: 1,
            },
            ConditionExpression: 'attribute_not_exists(pk)',
          }),
        );
        return true;
      } catch (error) {
        if (error instanceof ConditionalCheckFailedException) return false;
        throw error;
      }
    },

    async get(userId) {
      const item = await read(userId);
      return item ? toPerson(item) : undefined;
    },

    async findByEmail(email) {
      const { Items = [] } = await client.send(
        new QueryCommand({
          TableName,
          IndexName: 'byEmail',
          KeyConditionExpression: 'email = :email',
          ExpressionAttributeValues: { ':email': normalizeEmail(email) },
          Limit: 1,
        }),
      );
      return Items[0] ? toPerson(Items[0]) : undefined;
    },

    async listByStatus(status) {
      const people: Person[] = [];
      let from: Item | undefined;
      do {
        const page = await client.send(
          new QueryCommand({
            TableName,
            IndexName: 'byStatus',
            // "status" is a word DynamoDB keeps for itself, so it needs a stand-in.
            KeyConditionExpression: '#status = :status',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: { ':status': status },
            ExclusiveStartKey: from,
          }),
        );
        people.push(...(page.Items ?? []).map(toPerson));
        from = page.LastEvaluatedKey;
      } while (from);
      return people;
    },

    async setName(userId, name, idempotencyKey) {
      const fingerprint = fingerprintOf('name', name);
      const done =
        idempotencyKey !== undefined && (await alreadyDone(userId, idempotencyKey, fingerprint));
      const item = await read(userId);
      if (!item) throw noSuchPerson();
      if (done || (item.name === name && item.status !== 'new')) return toPerson(item);
      const joining = item.status === 'new';
      const next: Item = {
        ...item,
        name,
        nameKey: name.toLowerCase(),
        version: Number(item.version) + 1,
        // "queue" exists only while waiting, so only waiting people are in that index.
        ...(joining ? { status: 'waiting', queue: 'waiting', queuedAt: now().toISOString() } : {}),
      };
      const written = await transact([
        unchanged(next, item.version),
        ...(idempotencyKey === undefined
          ? []
          : [rememberRequest(userId, idempotencyKey, fingerprint)]),
      ]);
      if (!written) throw changedMeanwhile();
      return toPerson(next);
    },

    async makeAdministrator(userId, actor) {
      const item = await read(userId);
      if (!item) throw noSuchPerson();
      const roles = item.roles as Role[];
      if (item.status === 'approved' && roles.includes('administrator')) return false;

      const next: Item = {
        ...item,
        status: 'approved',
        roles: roles.includes('administrator') ? roles : [...roles, 'administrator'],
        version: Number(item.version) + 1,
      };
      delete next.queue;

      const written = await transact([
        unchanged(next, item.version),
        await countOneMoreAdministrator(),
        changeRecord(item, next, actor, 'make-administrator'),
      ]);
      if (!written) throw changedMeanwhile();
      return true;
    },

    async changes(userId) {
      const { Items = [] } = await client.send(
        new QueryCommand({
          TableName,
          KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: { ':pk': key(userId).pk, ':prefix': CHANGE_PREFIX },
          ScanIndexForward: false,
          ConsistentRead: true,
        }),
      );
      return Items.map((item) => ({
        actor: String(item.actor),
        action: String(item.action),
        at: String(item.at),
      }));
    },
  };
}
