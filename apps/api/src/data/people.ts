// People in DynamoDB (specs/004-roles-and-admin/data-model.md).
//
// Each change is written with a condition on the item's "version" (an optimistic lock): it
// succeeds only if nothing changed the item since it was read. Only PutItem is used for
// writes, which is all the functions' permissions allow.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import type { Placement, Role, Status } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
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

export interface PeopleStore {
  /** Returns false when the account already has a record, which is left as it is. */
  createIfAbsent(person: NewPerson): Promise<boolean>;
  get(userId: string): Promise<Person | undefined>;
  findByEmail(email: string): Promise<Person | undefined>;
  /** In name order. Eventually consistent: a change may take a moment to show. */
  listByStatus(status: Status): Promise<Person[]>;
  /** A new person moves into the approval queue. */
  setName(userId: string, name: string): Promise<Person>;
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

type Item = Record<string, unknown>;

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

  return {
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

    async setName(userId, name) {
      const item = await read(userId);
      if (!item) throw noSuchPerson();
      const joining = item.status === 'new';
      const next: Item = {
        ...item,
        name,
        nameKey: name.toLowerCase(),
        version: Number(item.version) + 1,
        // "queue" exists only while waiting, so only waiting people are in that index.
        ...(joining ? { status: 'waiting', queue: 'waiting', queuedAt: now().toISOString() } : {}),
      };
      try {
        await client.send(new PutCommand(unchanged(next, item.version)));
      } catch (error) {
        if (error instanceof ConditionalCheckFailedException) throw changedMeanwhile();
        throw error;
      }
      return toPerson(next);
    },

    async makeAdministrator(userId, actor) {
      const item = await read(userId);
      if (!item) throw noSuchPerson();
      const roles = item.roles as Role[];
      if (item.status === 'approved' && roles.includes('administrator')) return false;

      const { Item: counter } = await client.send(
        new GetCommand({ TableName, Key: ADMIN_COUNT, ConsistentRead: true }),
      );
      const total = Number(counter?.total ?? 0);
      const at = now().toISOString();
      const next: Item = {
        ...item,
        status: 'approved',
        roles: roles.includes('administrator') ? roles : [...roles, 'administrator'],
        version: Number(item.version) + 1,
      };
      delete next.queue;
      delete next.queuedAt;

      // A transaction: the person, the count, and the record are written together or not
      // at all.
      await client.send(
        new TransactWriteCommand({
          TransactItems: [
            { Put: unchanged(next, item.version) },
            {
              Put: {
                TableName,
                Item: { ...ADMIN_COUNT, total: total + 1 },
                ...(counter
                  ? {
                      ConditionExpression: '#total = :total',
                      ExpressionAttributeNames: { '#total': 'total' },
                      ExpressionAttributeValues: { ':total': total },
                    }
                  : { ConditionExpression: 'attribute_not_exists(pk)' }),
              },
            },
            {
              Put: {
                TableName,
                Item: {
                  pk: key(userId).pk,
                  sk: `${CHANGE_PREFIX}${at}#${randomUUID()}`,
                  actor,
                  action: 'make-administrator',
                  before: { status: item.status, roles },
                  after: { status: next.status, roles: next.roles },
                  at,
                },
              },
            },
          ],
        }),
      );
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
