// People in DynamoDB (docs/specs/004-roles-and-admin/data-model.md).
//
// Each change is written with a condition on the item's "version" (an optimistic lock): it
// succeeds only if nothing changed the item since it was read. Writes are PutItem, except
// that ending a support session deletes its item, which only the admin function may do.
import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  type DeleteCommandInput,
  type DynamoDBDocumentClient,
  type PutCommandInput,
} from '@aws-sdk/lib-dynamodb';
import {
  COMPLETIONS_MAX,
  isStaff,
  MEMBER_PAGE_SIZE,
  placementLimit,
  QUEUE_PAGE_SIZE,
  SUPPORT_SESSION_MINUTES,
  supportTarget,
  type AttachAs,
  type ChangeAction,
  type Completion,
  type Decision,
  type ListEntry,
  type ListKind,
  type MemberList,
  type Placement,
  type Queue,
  type Role,
  type SessionTarget,
  type Status,
} from '@hs-ssom/shared';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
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
  /** When their picture was saved. Missing when they have none (person-pictures.ts). */
  picture?: string | undefined;
}

export interface Standing {
  status: Status;
  roles: Role[];
  placements?: Placement[];
}

export interface ChangeRecord {
  actor: string;
  /** The class that was added or removed (spec 024). Named when read, never copied. */
  offering?: { id: string; as: AttachAs } | undefined;
  action: ChangeAction;
  at: string;
  before: Standing;
  after: Standing;
}

/** A change an administrator makes to one member. */
export interface MemberChange {
  actorId: string;
  userId: string;
  version: number;
  idempotencyKey: string;
}

/** A completion as it is kept: what is shown, and what tells two apart and who made it. */
export interface KeptCompletion extends Completion {
  classId: string;
  yearId: string;
  recordedBy: string;
  recordedAt: string;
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

/** Remembers which provider sign-in asked to be connected to a password account. */
export interface LinkRequest {
  providerUserId: string;
  providerUsername: string;
  /** The address the provider gave. */
  email: string;
  /** The account it was connected to, once used. */
  usedBy?: string | undefined;
}

/** A support session that has not ended. */
export type SupportSession = SessionTarget & { expiresAt: string };

export interface PeopleStore {
  /** The support person's running session. One whose time has passed is not returned. */
  session(supportId: string): Promise<SupportSession | undefined>;
  /** Refused while another runs, and for members who may not be impersonated. */
  startSession(input: {
    supportId: string;
    target: SessionTarget;
    idempotencyKey: string;
  }): Promise<SupportSession>;
  /** Does nothing when no session is running. */
  endSession(supportId: string): Promise<void>;
  /** Classes by name, or year levels in their order, including retired ones. */
  entries(kind: ListKind): Promise<ListEntry[]>;
  entry(kind: ListKind, id: string): Promise<ListEntry | undefined>;
  /** Adds, renames, or retires one. Refused while it is being deleted (class-delete.ts). */
  saveEntry(
    input: ListEntry & { kind: ListKind; actorId: string; idempotencyKey: string },
  ): Promise<void>;
  /** Replaces the class and year placements of an approved or suspended person. */
  changePlacements(input: MemberChange & { placements: Placement[] }): Promise<Person>;
  /** People with a status, in name order. Eventually consistent. */
  members(options: {
    status: Status;
    role?: Role | undefined;
    classId?: string | undefined;
    yearId?: string | undefined;
    cursor?: string | undefined;
    pageSize?: number | undefined;
  }): Promise<MemberList>;
  /** Replaces the roles of an approved or suspended person. */
  changeRoles(input: MemberChange & { roles: Role[] }): Promise<Person>;
  /** A person's completions, newest first. */
  completions(userId: string): Promise<KeptCompletion[]>;
  /** For an approved person. The class and year level may be retired ones. */
  addCompletion(
    input: MemberChange & {
      classId: string;
      yearId: string;
      date: string;
      semester?: string | undefined;
    },
  ): Promise<Person>;
  /** Whatever the person's status. */
  removeCompletion(input: MemberChange & { completionId: string }): Promise<Person>;
  /** Suspends or restores. */
  changeStatus(input: MemberChange & { status: 'approved' | 'suspended' }): Promise<Person>;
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
  /** The account with no password that an address belongs to. */
  reservedBy(email: string): Promise<string | undefined>;
  /**
   * Records someone who joined with a provider, once their address is proven, and reserves
   * the address. With a name they wait for approval. Asking again changes nothing.
   */
  joinWithProvider(input: { userId: string; email: string; name?: string }): Promise<Person>;
  /** Returns a new token, good for 10 minutes. Only its hash is kept. */
  startLink(input: Omit<LinkRequest, 'usedBy'>): Promise<string>;
  /** Nothing when there is no such token, or its time has passed. */
  linkRequest(token: string): Promise<LinkRequest | undefined>;
  /** Marks a token used and records the connection. Refuses one used by another account. */
  completeLink(token: string, userId: string): Promise<void>;
  /**
   * Lets one new account with this address be made in the next 15 minutes, while sign-up is
   * closed. Writing it again starts over.
   */
  allowSignUp(email: string): Promise<void>;
  /** Uses the permit for an address. False without one that is unused and still in time. */
  usePermit(email: string): Promise<boolean>;
}

/** What only the owner's commands ask of the table (docs/specs/014-production). */
export interface OwnerPeopleStore extends PeopleStore {
  /** Every record with the address. There is more than one after an account was made again. */
  allByEmail(email: string): Promise<Person[]>;
  /**
   * For a record whose account is gone, or that is about to be deleted: suspends it and takes
   * its roles and placements. Returns false when that is done already. It may take the last
   * administrator, unless it is told to refuse staff. That is decided on the same read as the
   * write, so a role given meanwhile makes the write fail.
   */
  retire(userId: string, actor: string, options?: { refuseStaff?: boolean }): Promise<boolean>;
  /** Whether there is a permit for the address that is unused and still in time. */
  permitValid(email: string): Promise<boolean>;
}

export interface PeopleStoreOptions {
  client: DynamoDBDocumentClient;
  tableName: string;
  now?: () => Date;
}

export const key = (userId: string) => ({ pk: `PERSON#${userId}`, sk: 'PROFILE' });
export const LIST_KEYS: Record<ListKind, string> = {
  class: 'LIST#CLASS',
  year: 'LIST#YEAR',
  term: 'LIST#TERM',
  group: 'LIST#GROUP',
};
export const OFFERING_LIST = 'LIST#OFFERING';
const ADMIN_COUNT = { pk: 'COUNT#ADMIN', sk: 'COUNT' };

// An attachment of a person to a built class is two items, one under each, written and removed
// together (ADR 0033, 3).
export const MEMBERSHIP_PREFIX = 'OFFERING#';
export const MEMBER_PREFIX = 'MEMBER#';
export const membershipKey = (userId: string, offeringId: string) => ({
  pk: `PERSON#${userId}`,
  sk: `${MEMBERSHIP_PREFIX}${offeringId}`,
});
export const memberKey = (offeringId: string, userId: string) => ({
  pk: `${MEMBERSHIP_PREFIX}${offeringId}`,
  sk: `${MEMBER_PREFIX}${userId}`,
});

export interface Membership {
  offeringId: string;
  as: AttachAs;
}

/** A person's classes, whatever their status. */
export async function membershipsOf(
  { client, tableName }: Pick<PeopleStoreOptions, 'client' | 'tableName'>,
  userId: string,
): Promise<Membership[]> {
  const found: Membership[] = [];
  let from: Item | undefined;
  do {
    const page = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
        ExpressionAttributeValues: { ':pk': key(userId).pk, ':prefix': MEMBERSHIP_PREFIX },
        ConsistentRead: true,
        ExclusiveStartKey: from,
      }),
    );
    for (const item of page.Items ?? []) {
      const offeringId = String(item.sk).slice(MEMBERSHIP_PREFIX.length);
      found.push({ offeringId, as: item.as as AttachAs });
    }
    from = page.LastEvaluatedKey;
  } while (from);
  return found;
}

/** The two deletes that take a person out of a class. */
export const removals = (TableName: string, userId: string, offeringId: string): Write[] => [
  { Delete: { TableName, Key: membershipKey(userId, offeringId) } },
  { Delete: { TableName, Key: memberKey(offeringId, userId) } },
];
const CHANGE_PREFIX = 'CHANGE#';
const completionsKey = (userId: string) => ({ pk: `PERSON#${userId}`, sk: 'COMPLETIONS' });
const sessionKey = (supportId: string) => ({ pk: `PERSON#${supportId}`, sk: 'SESSION' });
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
// Hashed, so that no address or token can be read from a key.
export const reservationKey = (email: string) => ({
  pk: `ADDRESS#${sha256(normalizeEmail(email))}`,
  sk: 'RESERVED',
});
const linkKey = (token: string) => ({ pk: `LINK#${sha256(token)}`, sk: 'LINK' });
export const permitKey = (email: string) => ({
  pk: `PERMIT#${sha256(normalizeEmail(email))}`,
  sk: 'PERMIT',
});

/** How long a permit to sign up lasts (docs/specs/014-production/data-model.md). */
const PERMIT_SECONDS = 15 * 60;

/** How long a person has to sign in with their password and connect. */
const LINK_SECONDS = 10 * 60;

const linkExpired = () =>
  new AppError(410, 'link_expired', 'That took too long. Choose Continue with Amazon again.');

export const noSuchPerson = () => new AppError(404, 'not_found', 'There is no such person.');
export const changedMeanwhile = () =>
  new AppError(409, 'conflict', 'Something else changed this first. Please try again.');

const keyReused = () =>
  new AppError(409, 'idempotency_key_reused', 'This request key was already used.');
const badCursor = () => new AppError(400, 'invalid_request', 'The request is not valid.');
const lastAdministrator = () =>
  new AppError(409, 'last_administrator', 'The last administrator cannot be removed or suspended.');

const staffRefused = () =>
  new AppError(409, 'conflict', 'Refused: take the role away on the site first.');

const isAdministrator = (item: Item) =>
  item.status === 'approved' && (item.roles as Role[]).includes('administrator');

/** How long a request key is remembered. */
const IDEMPOTENCY_SECONDS = 24 * 60 * 60;

export type Item = Record<string, unknown>;
/** One write of a transaction: an item to put, or one to delete. */
export type Write = PutCommandInput | { Delete: DeleteCommandInput };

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

// The same for the member list, whose items differ in their ID and sort name.
const encodeMemberCursor = (key: Item) =>
  Buffer.from(JSON.stringify([key.pk, key.nameKey])).toString('base64url');

function decodeMemberCursor(cursor: string, status: Status): Item {
  try {
    const [pk, nameKey] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown[];
    if (typeof pk === 'string' && pk.startsWith('PERSON#') && typeof nameKey === 'string') {
      return { pk, sk: 'PROFILE', status, nameKey };
    }
  } catch {
    // Falls through to the refusal.
  }
  throw badCursor();
}

export const toEntry = (item: Item): ListEntry => ({
  id: String(item.sk),
  name: String(item.name),
  retired: item.retired === true,
  ...(item.order === undefined ? {} : { order: Number(item.order) }),
  ...(item.deleting === undefined ? {} : { deleting: true as const }),
});

const alreadyRecorded = () =>
  new AppError(409, 'already_recorded', 'This completion is already recorded.');
const completionsFull = () =>
  new AppError(409, 'conflict', 'This person has as many completions as can be kept.');

/** Semesters are the same without regard to capitals and spaces. */
const semesterMark = (semester: string | undefined) =>
  (semester ?? '').replace(/\s+/g, '').toLowerCase();

const notAllowed = () =>
  new AppError(400, 'invalid_request', 'These placements are not allowed for this person.');

const samePlacement = (one: Placement, other: Placement) =>
  one.classId === other.classId && one.yearId === other.yearId;

export function toPerson(item: Item): Person {
  return {
    userId: String(item.userId),
    email: String(item.email),
    ...(item.name === undefined ? {} : { name: String(item.name) }),
    status: item.status as Status,
    roles: item.roles as Role[],
    placements: item.placements as Placement[],
    createdAt: String(item.createdAt),
    version: Number(item.version),
    ...(item.picture === undefined ? {} : { picture: String(item.picture) }),
  };
}

/**
 * What every writer of this table needs: reading a person's record, writing only what is
 * unchanged, remembering requests, and recording who changed what.
 */
export function tableTools(options: PeopleStoreOptions) {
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

  const standingOf = ({ status, roles, placements }: Item) => ({ status, roles, placements });

  const changeRecord = (
    before: Item,
    after: Item,
    actor: string,
    action: ChangeAction,
    offering?: ChangeRecord['offering'],
  ) => {
    const at = now().toISOString();
    return {
      TableName,
      Item: {
        pk: before.pk,
        sk: `${CHANGE_PREFIX}${at}#${randomUUID()}`,
        actor,
        action,
        before: standingOf(before),
        after: standingOf(after),
        at,
        ...(offering ? { offering } : {}),
      },
    };
  };

  /** Writes all or nothing. Returns false when a condition was not met. */
  async function transact(items: Write[]): Promise<boolean> {
    try {
      await client.send(new TransactWriteCommand({ TransactItems: items.map(put) }));
      return true;
    } catch (error) {
      if (error instanceof TransactionCanceledException) return false;
      throw error;
    }
  }

  const put = (write: Write) => ('Delete' in write ? write : { Put: write });

  return {
    read,
    unchanged,
    alreadyDone,
    fingerprintOf,
    rememberRequest,
    changeRecord,
    transact,
  };
}

export function createPeopleStore(options: PeopleStoreOptions): OwnerPeopleStore {
  const { client, tableName: TableName } = options;
  const now = options.now ?? (() => new Date());
  const tools = tableTools(options);
  const { read, unchanged, alreadyDone, fingerprintOf, rememberRequest } = tools;
  const { changeRecord, transact } = tools;

  /**
   * The write that adds or takes away one administrator. Refuses to take the last one. Its
   * condition makes two changes at once safe: only one finds the number it read.
   */
  async function countAdministrators(change: 1 | -1, mayBeNone = false) {
    const { Item: counter } = await client.send(
      new GetCommand({ TableName, Key: ADMIN_COUNT, ConsistentRead: true }),
    );
    const total = Number(counter?.total ?? 0);
    if (change < 0 && total <= 1 && !mayBeNone) throw lastAdministrator();
    return {
      TableName,
      Item: { ...ADMIN_COUNT, total: total + change },
      ...(counter
        ? {
            ConditionExpression: '#total = :total',
            ExpressionAttributeNames: { '#total': 'total' },
            ExpressionAttributeValues: { ':total': total },
          }
        : { ConditionExpression: 'attribute_not_exists(pk)' }),
    };
  }

  const isMember = (item: Item) => item.status === 'approved' || item.status === 'suspended';

  /**
   * A change to an approved or suspended person, with its record, all or nothing. What is kept
   * beside the record is written in the same transaction: the record's new version then also
   * stands for it, so two changes at once cannot mix.
   */
  async function changeMember(
    { actorId, userId, version, idempotencyKey }: MemberChange,
    fingerprint: string,
    action: ChangeAction,
    changed: (item: Item) => { status?: Status; roles?: Role[]; placements?: Placement[] },
    {
      allowed = isMember,
      beside,
    }: { allowed?: (item: Item) => boolean; beside?: () => Promise<Write[]> } = {},
  ): Promise<Person> {
    const current = async () => {
      const item = await read(userId);
      if (!item) throw noSuchPerson();
      return item;
    };
    const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
    if (await repeated()) return toPerson(await current());

    const item = await current();
    if (item.version !== version || !allowed(item)) throw changedMeanwhile();
    // Read after the record: a change since then has raised its version, which fails below.
    const others = (await beside?.()) ?? [];

    const next: Item = { ...item, ...changed(item), version: version + 1 };
    const difference = Number(isAdministrator(next)) - Number(isAdministrator(item));
    const written = await transact([
      unchanged(next, version),
      changeRecord(item, next, actorId, action),
      rememberRequest(actorId, idempotencyKey, fingerprint),
      ...others,
      ...(difference === 0 ? [] : [await countAdministrators(difference > 0 ? 1 : -1)]),
    ]);
    if (!written) {
      // The same request may have been sent twice at once.
      if (await repeated()) return toPerson(await current());
      throw changedMeanwhile();
    }
    return toPerson(next);
  }

  /** As kept: in the order in which they were recorded. */
  async function keptCompletions(userId: string): Promise<KeptCompletion[]> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: completionsKey(userId), ConsistentRead: true }),
    );
    return (Item?.completions as KeptCompletion[] | undefined) ?? [];
  }

  /** The item stays when the last one goes: deletion then still finds that there was one. */
  const completionsItem = (userId: string, completions: KeptCompletion[]) => ({
    TableName,
    Item: { ...completionsKey(userId), completions },
  });

  async function entry(kind: ListKind, id: string): Promise<ListEntry | undefined> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: { pk: LIST_KEYS[kind], sk: id }, ConsistentRead: true }),
    );
    return Item ? toEntry(Item) : undefined;
  }

  async function entries(kind: ListKind): Promise<ListEntry[]> {
    const items: Item[] = [];
    let from: Item | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': LIST_KEYS[kind] },
          ConsistentRead: true,
          ExclusiveStartKey: from,
        }),
      );
      items.push(...(page.Items ?? []));
      from = page.LastEvaluatedKey;
    } while (from);
    return items
      .map(toEntry)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  }

  async function reservedBy(email: string): Promise<string | undefined> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: reservationKey(email), ConsistentRead: true }),
    );
    return Item ? String(Item.userId) : undefined;
  }

  async function allByEmail(email: string): Promise<Person[]> {
    const people: Person[] = [];
    let from: Item | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName,
          IndexName: 'byEmail',
          KeyConditionExpression: 'email = :email',
          ExpressionAttributeValues: { ':email': normalizeEmail(email) },
          ExclusiveStartKey: from,
        }),
      );
      // The index also holds link requests, which have the address too but are no record.
      people.push(...(page.Items ?? []).filter((item) => item.sk === 'PROFILE').map(toPerson));
      from = page.LastEvaluatedKey;
    } while (from);
    return people;
  }

  /** The item of a link request that is still in time. */
  async function readLink(token: string): Promise<Item | undefined> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: linkKey(token), ConsistentRead: true }),
    );
    // DynamoDB removes expired items late, so the time is compared here too.
    return Item && Number(Item.expiresAt) > now().getTime() / 1000 ? Item : undefined;
  }

  async function session(supportId: string): Promise<SupportSession | undefined> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: sessionKey(supportId), ConsistentRead: true }),
    );
    // DynamoDB removes expired items late, so the time is compared here too.
    if (!Item || Number(Item.expiresAt) <= now().getTime() / 1000) return undefined;
    const expiresAt = new Date(Number(Item.expiresAt) * 1000).toISOString();
    return Item.targetId === undefined
      ? { role: Item.targetRole as Role, expiresAt }
      : { userId: String(Item.targetId), expiresAt };
  }

  return {
    entries,
    entry,
    session,
    reservedBy,
    allByEmail,

    async retire(userId, actor, { refuseStaff = false } = {}) {
      const item = await read(userId);
      if (!item) throw noSuchPerson();
      if (refuseStaff && isStaff(item.roles as Role[])) throw staffRefused();
      if (item.status === 'suspended' && (item.roles as Role[]).length === 0) return false;
      const next: Item = {
        ...item,
        status: 'suspended',
        roles: [],
        placements: [],
        version: Number(item.version) + 1,
      };
      delete next.queue;
      // At most 40 classes, so this stays under the 100 items of one transaction. One added
      // meanwhile raises the version, which refuses the whole.
      const classes = await membershipsOf({ client, tableName: TableName }, userId);
      const written = await transact([
        unchanged(next, item.version),
        changeRecord(item, next, actor, 'suspend'),
        ...classes.flatMap((one) => removals(TableName, userId, one.offeringId)),
        ...(isAdministrator(item) ? [await countAdministrators(-1, true)] : []),
      ]);
      if (!written) throw changedMeanwhile();
      return true;
    },

    async permitValid(email) {
      const { Item } = await client.send(
        new GetCommand({ TableName, Key: permitKey(email), ConsistentRead: true }),
      );
      return (
        Item !== undefined &&
        Item.usedAt === undefined &&
        // DynamoDB removes expired items late, so the time is compared here.
        Number(Item.expiresAt) > now().getTime() / 1000
      );
    },

    async joinWithProvider({ userId, email, name }) {
      const existing = await read(userId);
      if (existing) return toPerson(existing);
      const address = normalizeEmail(email);
      const createdAt = now().toISOString();
      const person: Item = {
        ...key(userId),
        userId,
        email: address,
        nameKey: name === undefined ? address : name.toLowerCase(),
        status: name === undefined ? 'new' : 'waiting',
        roles: [],
        placements: [],
        createdAt,
        version: 1,
        // "queue" exists only while waiting, so only waiting people are in that index.
        ...(name === undefined ? {} : { name, queue: 'waiting', queuedAt: createdAt }),
      };
      const onlyNew = 'attribute_not_exists(pk)';
      const written = await transact([
        { TableName, Item: person, ConditionExpression: onlyNew },
        {
          TableName,
          Item: { ...reservationKey(address), userId, createdAt },
          ConditionExpression: onlyNew,
        },
        changeRecord(person, person, userId, 'joined-with-provider'),
      ]);
      if (written) return toPerson(person);
      // The same request may have been sent twice at once.
      const made = await read(userId);
      if (made) return toPerson(made);
      throw changedMeanwhile();
    },

    async startLink({ providerUserId, providerUsername, email }) {
      const token = randomBytes(32).toString('base64url');
      await client.send(
        new PutCommand({
          TableName,
          Item: {
            ...linkKey(token),
            providerUserId,
            providerUsername,
            email: normalizeEmail(email),
            expiresAt: Math.floor(now().getTime() / 1000) + LINK_SECONDS,
          },
          ConditionExpression: 'attribute_not_exists(pk)',
        }),
      );
      return token;
    },

    async linkRequest(token) {
      const item = await readLink(token);
      if (!item) return undefined;
      return {
        providerUserId: String(item.providerUserId),
        providerUsername: String(item.providerUsername),
        email: String(item.email),
        ...(item.usedBy === undefined ? {} : { usedBy: String(item.usedBy) }),
      };
    },

    async completeLink(token, userId) {
      const link = await readLink(token);
      if (!link) throw linkExpired();
      if (link.usedBy === userId) return;
      const person = await read(userId);
      if (!person) throw noSuchPerson();
      const written = await transact([
        {
          TableName,
          Item: { ...link, usedBy: userId },
          ConditionExpression: 'attribute_not_exists(usedBy)',
        },
        changeRecord(person, person, userId, 'link-provider'),
      ]);
      // The same request may have been sent twice at once.
      if (!written && (await readLink(token))?.usedBy !== userId) throw linkExpired();
    },

    async allowSignUp(email) {
      await client.send(
        new PutCommand({
          TableName,
          Item: {
            ...permitKey(email),
            expiresAt: Math.floor(now().getTime() / 1000) + PERMIT_SECONDS,
          },
        }),
      );
    },

    async usePermit(email) {
      const permit = permitKey(email);
      const { Item } = await client.send(
        new GetCommand({ TableName, Key: permit, ConsistentRead: true }),
      );
      if (!Item) return false;
      try {
        await client.send(
          new PutCommand({
            TableName,
            // It keeps its time, so that DynamoDB still removes it.
            Item: { ...Item, usedAt: now().toISOString() },
            // The one write decides: of two uses at once, one finds it used. DynamoDB
            // removes expired items late, so the time is compared here too.
            ConditionExpression:
              'expiresAt = :read AND expiresAt > :now AND attribute_not_exists(usedAt)',
            ExpressionAttributeValues: {
              ':read': Item.expiresAt,
              ':now': Math.floor(now().getTime() / 1000),
            },
          }),
        );
        return true;
      } catch (error) {
        if (error instanceof ConditionalCheckFailedException) return false;
        throw error;
      }
    },

    async startSession({ supportId, target, idempotencyKey }) {
      const fingerprint = fingerprintOf('session', target);
      const repeated = async () =>
        (await alreadyDone(supportId, idempotencyKey, fingerprint))
          ? await session(supportId)
          : undefined;
      const earlier = await repeated();
      if (earlier) return earlier;
      const refused = () => new AppError(403, 'forbidden', 'You do not have access to this.');
      if (await session(supportId)) throw refused();

      // The record goes on the member's history, or on the support person's for a role.
      const subject = await read('userId' in target ? target.userId : supportId);
      if (!subject) throw noSuchPerson();
      if ('userId' in target && !supportTarget(toPerson(subject))) throw refused();

      const seconds = Math.floor(now().getTime() / 1000);
      const expiresAt = seconds + SUPPORT_SESSION_MINUTES * 60;
      const action = 'userId' in target ? 'impersonate-start' : 'view-start';
      const written = await transact([
        {
          TableName,
          Item: {
            ...sessionKey(supportId),
            ...('userId' in target ? { targetId: target.userId } : { targetRole: target.role }),
            startedAt: now().toISOString(),
            expiresAt,
          },
          ConditionExpression: 'attribute_not_exists(pk) OR expiresAt <= :now',
          ExpressionAttributeValues: { ':now': seconds },
        },
        changeRecord(subject, subject, supportId, action),
        rememberRequest(supportId, idempotencyKey, fingerprint),
      ]);
      if (!written) {
        const same = await repeated();
        if (same) return same;
        throw changedMeanwhile();
      }
      return { ...target, expiresAt: new Date(expiresAt * 1000).toISOString() };
    },

    async endSession(supportId) {
      const running = await session(supportId);
      if (!running) return;
      const subject = await read('userId' in running ? running.userId : supportId);
      const action = 'userId' in running ? 'impersonate-end' : 'view-end';
      const record = subject ? changeRecord(subject, subject, supportId, action) : undefined;
      try {
        await client.send(
          new TransactWriteCommand({
            TransactItems: [
              // The condition makes two stops at once write one record.
              {
                Delete: {
                  TableName,
                  Key: sessionKey(supportId),
                  ConditionExpression: 'attribute_exists(pk)',
                },
              },
              ...(record ? [{ Put: record }] : []),
            ],
          }),
        );
      } catch (error) {
        if (!(error instanceof TransactionCanceledException)) throw error;
        if (await session(supportId)) throw changedMeanwhile();
      }
    },

    async saveEntry({ kind, id, name, retired, order, actorId, idempotencyKey }) {
      const fingerprint = fingerprintOf(kind, id, name, retired, order);
      const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
      if (await repeated()) return;
      // A program's files are under "files/<its ID>/", where a built class keeps its own. With
      // the same ID, deleting the one would delete the other's.
      if (kind === 'class') {
        const { Item: built } = await client.send(
          new GetCommand({
            TableName,
            Key: { pk: OFFERING_LIST, sk: id },
            ConsistentRead: true,
          }),
        );
        if (built) throw new AppError(400, 'invalid_request', 'This ID is already in use.');
      }
      // A page that does not send the place in the order keeps the stored one (D7).
      const kept = order ?? (await entry(kind, id))?.order;
      const written = await transact([
        {
          TableName,
          Item: {
            pk: LIST_KEYS[kind],
            sk: id,
            name,
            retired,
            ...(kept === undefined ? {} : { order: kept }),
          },
          ConditionExpression: 'attribute_not_exists(deleting)',
        },
        rememberRequest(actorId, idempotencyKey, fingerprint),
      ]);
      if (!written && !(await repeated())) throw changedMeanwhile();
    },

    async changePlacements({ placements, ...input }) {
      const fingerprint = fingerprintOf('placements', input.userId, input.version, placements);
      const [classes, years] = await Promise.all([entries('class'), entries('year')]);
      const open = (list: ListEntry[], id: string) =>
        list.some((one) => one.id === id && !one.retired);
      return changeMember(input, fingerprint, 'placements', (item) => {
        if (placements.length > placementLimit(item.roles as Role[])) throw notAllowed();
        const held = item.placements as Placement[];
        for (const one of placements) {
          // One already held stays allowed after its class or year is retired.
          const kept = held.some((other) => samePlacement(one, other));
          if (!kept && !(open(classes, one.classId) && open(years, one.yearId))) {
            throw notAllowed();
          }
        }
        return { placements };
      });
    },

    async members({ status, role, classId, yearId, cursor, pageSize = MEMBER_PAGE_SIZE }) {
      const people: MemberList['people'] = [];
      let from = cursor === undefined ? undefined : decodeMemberCursor(cursor, status);
      // DynamoDB applies the role filter after reading a page, so a page can come back
      // short or empty. Read on until there is enough to show.
      do {
        const page = await client.send(
          new QueryCommand({
            TableName,
            IndexName: 'byStatus',
            KeyConditionExpression: '#status = :status',
            ...(role === undefined ? {} : { FilterExpression: 'contains(#roles, :role)' }),
            ExpressionAttributeNames: {
              '#status': 'status',
              ...(role === undefined ? {} : { '#roles': 'roles' }),
            },
            ExpressionAttributeValues: {
              ':status': status,
              ...(role === undefined ? {} : { ':role': role }),
            },
            Limit: pageSize,
            ExclusiveStartKey: from,
          }),
        );
        for (const item of page.Items ?? []) {
          // A filter on part of a placement cannot be written in the query, and class and
          // year must match in the same one. Fine for hundreds of people.
          const placed =
            (!classId && !yearId) ||
            (item.placements as Placement[]).some(
              (one) => (!classId || one.classId === classId) && (!yearId || one.yearId === yearId),
            );
          if (!placed) continue;
          const { userId, name = null, email, roles, version } = toPerson(item);
          people.push({ userId, name, email, status, roles, version });
        }
        from = page.LastEvaluatedKey;
      } while (from && people.length < pageSize);
      return { people, nextCursor: from ? encodeMemberCursor(from) : null };
    },

    async changeRoles({ roles, ...input }) {
      const fingerprint = fingerprintOf('roles', input.userId, input.version, roles);
      return changeMember(
        input,
        fingerprint,
        'roles',
        (item) => {
          // Placements go when the new roles no longer have room for them.
          const held = item.placements as Placement[];
          return { roles, placements: held.length > placementLimit(roles) ? [] : held };
        },
        {
          // Attachments as a role that is no longer held go too, both sides of each (R3).
          beside: async () => {
            const classes = await membershipsOf({ client, tableName: TableName }, input.userId);
            return classes
              .filter((one) => !roles.includes(one.as))
              .flatMap((one) => removals(TableName, input.userId, one.offeringId));
          },
        },
      );
    },

    async completions(userId) {
      // Newest first by the date completed, and then by when it was recorded.
      return (await keptCompletions(userId)).sort(
        (a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt),
      );
    },

    async addCompletion({ classId, yearId, date, semester, ...input }) {
      const { actorId, userId, version } = input;
      const fingerprint = fingerprintOf(
        'completion-add',
        userId,
        version,
        classId,
        yearId,
        date,
        semester,
      );
      return changeMember(input, fingerprint, 'completion-add', () => ({}), {
        allowed: (item) => item.status === 'approved',
        beside: async () => {
          const [kept, inClass, year] = await Promise.all([
            keptCompletions(userId),
            entry('class', classId),
            entry('year', yearId),
          ]);
          if (!inClass || !year) {
            throw new AppError(400, 'invalid_request', 'There is no such program or year level.');
          }
          const there = kept.some(
            (one) =>
              one.classId === classId &&
              one.yearId === yearId &&
              semesterMark(one.semester) === semesterMark(semester),
          );
          if (there) throw alreadyRecorded();
          if (kept.length >= COMPLETIONS_MAX) throw completionsFull();
          const completion: KeptCompletion = {
            id: randomUUID(),
            classId,
            className: inClass.name,
            yearId,
            yearName: year.name,
            date,
            ...(semester === undefined ? {} : { semester }),
            recordedBy: actorId,
            recordedAt: now().toISOString(),
          };
          return [completionsItem(userId, [...kept, completion])];
        },
      });
    },

    async removeCompletion({ completionId, ...input }) {
      const { userId, version } = input;
      const fingerprint = fingerprintOf('completion-remove', userId, version, completionId);
      return changeMember(input, fingerprint, 'completion-remove', () => ({}), {
        allowed: () => true,
        beside: async () => {
          const kept = await keptCompletions(userId);
          const left = kept.filter((one) => one.id !== completionId);
          if (left.length === kept.length) {
            throw new AppError(404, 'not_found', 'There is no such completion.');
          }
          return [completionsItem(userId, left)];
        },
      });
    },

    async changeStatus({ status, ...input }) {
      const fingerprint = fingerprintOf('status', input.userId, input.version, status);
      const action = status === 'suspended' ? 'suspend' : 'restore';
      return changeMember(input, fingerprint, action, () => ({ status }));
    },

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
        ...(role === 'administrator' ? [await countAdministrators(1)] : []),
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
      // An older record whose account is gone is suspended, so the other one is found.
      const all = await allByEmail(email);
      return all.find((person) => person.status !== 'suspended') ?? all[0];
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
        await countAdministrators(1),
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
        ...(item.offering === undefined
          ? {}
          : { offering: item.offering as NonNullable<ChangeRecord['offering']> }),
        action: item.action as ChangeAction,
        at: String(item.at),
        before: item.before as Standing,
        after: item.after as Standing,
      }));
    },
  };
}
