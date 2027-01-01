// Built classes in the people table (docs/specs/024-class-builder/research.md R2 and R3). In
// code a built class is an "offering".
//
// A class names its values by ID. So that a value cannot be deleted while a class takes it, a
// save puts each one back unchanged in the same transaction, on the condition that it is as
// it was read and not being deleted (a "guard"). Functions have no right to use
// ConditionCheck, so none is used (ADR 0033, 5).
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type PutCommandInput,
} from '@aws-sdk/lib-dynamodb';
import {
  MAX_CLASS_PEOPLE,
  MAX_CLASSES_PER_PERSON,
  type AttachAs,
  type ClassPerson,
  type CopyPreview,
  type CopyResult,
  type LeftOutReason,
  type ListKind,
  type MoveState,
  type Offering,
  type SaveOffering,
} from '@hs-ssom/shared';
import { AppError } from '../lib/errors.ts';
import {
  changedMeanwhile,
  key,
  LIST_KEYS,
  MEMBER_PREFIX,
  memberKey,
  membershipKey,
  membershipsOf,
  noSuchPerson,
  OFFERING_LIST,
  removals,
  tableTools,
  toPerson,
  type Item,
  type Membership,
  type PeopleStoreOptions,
  type Person,
  type Write,
} from './people.ts';

export { OFFERING_LIST };
const MOVE_KEY = { pk: 'SETTING#MOVE', sk: 'MOVE' };
/** Who deleted a term or group, and when. */
const RECORD_KEYS = { term: 'DELETED#TERM', group: 'DELETED#GROUP' } as const;

export type OptionKind = keyof typeof RECORD_KEYS;

/** The fields of a class that hold the ID of a value, and the list each is from. */
export const CHOSEN = {
  programId: 'class',
  yearId: 'year',
  termId: 'term',
  groupId: 'group',
} as const satisfies Record<string, ListKind>;
type Field = keyof typeof CHOSEN;

const noSuchClass = () => new AppError(404, 'not_found', 'There is no such class.');
const noSuchEntry = () => new AppError(404, 'not_found', 'There is no such entry.');
const notRetired = () => new AppError(409, 'not_retired', 'Only a retired entry can be deleted.');
export const inUse = () => new AppError(409, 'in_use', 'A class uses this. It cannot be deleted.');
const notOffered = () =>
  new AppError(
    400,
    'invalid_request',
    'Choose a program, year level, term, and group that are in use.',
  );

/** How many people are added in each transaction of a copy (ADR 0033, 7). */
const COPY_GROUP = 20;
/** How many people are read at the same time. */
const AT_ONCE = 25;

const noRole = () =>
  new AppError(400, 'invalid_request', 'This person cannot be added to a class this way.');
const tooManyClasses = () =>
  new AppError(
    409,
    'too_many_classes',
    `A person can be in at most ${MAX_CLASSES_PER_PERSON} classes.`,
  );
const classFull = () =>
  new AppError(409, 'class_full', `A class can have at most ${MAX_CLASS_PEOPLE} people.`);

/** A change to one person in one class. */
export interface AttachmentChange {
  offeringId: string;
  userId: string;
  /** The person's version, as the administrator saw it. */
  version: number;
  actorId: string;
  idempotencyKey: string;
}

export type ClassMember = Person & { as: AttachAs };

export interface OfferingStore {
  /** Where the move of the old courses stands. */
  move(): Promise<MoveState>;
  /** One class that may be shown, or nothing when it is hidden or not there. */
  find(id: string): Promise<Offering | undefined>;
  /** How a person is attached to one class, or nothing. */
  attachment(userId: string, offeringId: string): Promise<AttachAs | undefined>;
  /** A person's classes. */
  attachments(userId: string): Promise<Membership[]>;
  /** A class's people, by name. */
  people(offeringId: string): Promise<ClassMember[]>;
  /** Adds a person, or changes how they are in the class. The same again changes nothing. */
  attach(input: AttachmentChange & { as: AttachAs }): Promise<Person>;
  /** Takes a person out of a class. One who is not in it stays as they are. */
  detach(input: AttachmentChange): Promise<Person>;
  /** What copying the people of one class into another would do. Writes nothing. */
  previewCopy(offeringId: string, from: string): Promise<CopyPreview>;
  /** Adds the shown people of one class to another, each as before (research R4). */
  copy(input: {
    offeringId: string;
    from: string;
    userIds: string[];
    actorId: string;
    idempotencyKey: string;
  }): Promise<CopyResult>;
  /** Classes that may be shown, and where the move stands. */
  list(): Promise<{ move: MoveState; offerings: Offering[] }>;
  /** One class, hidden or not, for naming it. Nothing once it is deleted. */
  get(id: string): Promise<Offering | undefined>;
  /** Creates (version 0) or changes a class. Repeating a request with its key changes nothing. */
  save(
    input: SaveOffering & { id: string; actorId: string; idempotencyKey: string },
  ): Promise<Offering>;
  /** Deletes a retired term or group that no class has. */
  deleteEntry(input: {
    kind: OptionKind;
    id: string;
    actorId: string;
    idempotencyKey: string;
  }): Promise<void>;
}

const optional = ['groupId', 'title', 'description', 'notes'] as const;

export function toOffering(item: Item): Offering {
  return {
    id: String(item.sk),
    programId: String(item.programId),
    yearId: String(item.yearId),
    termId: String(item.termId),
    ...Object.fromEntries(
      optional.flatMap((field) =>
        item[field] === undefined ? [] : [[field, String(item[field])]],
      ),
    ),
    closed: item.closed === true,
    version: Number(item.version),
    ...(item.deleting === undefined ? {} : { deleting: true as const }),
  };
}

/** Every class as stored, including those that the move made and that are still hidden. */
export async function offeringItems({
  client,
  tableName,
}: Pick<PeopleStoreOptions, 'client' | 'tableName'>): Promise<Item[]> {
  const items: Item[] = [];
  let from: Item | undefined;
  do {
    const page = await client.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': OFFERING_LIST },
        ConsistentRead: true,
        ExclusiveStartKey: from,
      }),
    );
    items.push(...(page.Items ?? []));
    from = page.LastEvaluatedKey;
  } while (from);
  return items;
}

export function createOfferingStore(options: PeopleStoreOptions): OfferingStore {
  const { client, tableName: TableName } = options;
  const now = options.now ?? (() => new Date());
  const tools = tableTools(options);
  const { alreadyDone, fingerprintOf, rememberRequest, transact } = tools;
  const { read: readPerson, unchanged, changeRecord } = tools;

  async function read(pk: string, sk: string): Promise<Item | undefined> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: { pk, sk }, ConsistentRead: true }),
    );
    return Item;
  }

  async function moveState(): Promise<MoveState> {
    const state = (await read(MOVE_KEY.pk, MOVE_KEY.sk))?.state;
    return state === 'moving' || state === 'moved' ? state : 'none';
  }

  /** A class that the move made is not there until the move is done (research R7). */
  const hidden = (item: Item, move: MoveState) => item.from !== undefined && move !== 'moved';

  /** A class that a person can be added to, as stored: not hidden, and not being deleted. */
  async function openClass(id: string): Promise<Item> {
    const [item, move] = await Promise.all([read(OFFERING_LIST, id), moveState()]);
    if (!item || hidden(item, move)) throw noSuchClass();
    if (item.deleting) throw changedMeanwhile();
    return item;
  }

  /** Puts a class back as it was read, if it has not changed and is not being deleted. */
  const classGuard = (item: Item): PutCommandInput => ({
    TableName,
    Item: item,
    ConditionExpression: '#version = :version AND attribute_not_exists(deleting)',
    ExpressionAttributeNames: { '#version': 'version' },
    ExpressionAttributeValues: { ':version': item.version },
  });

  async function members(offeringId: string): Promise<{ userId: string; as: AttachAs }[]> {
    const found: { userId: string; as: AttachAs }[] = [];
    let from: Item | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName,
          KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: {
            ':pk': memberKey(offeringId, '').pk,
            ':prefix': MEMBER_PREFIX,
          },
          ConsistentRead: true,
          ExclusiveStartKey: from,
        }),
      );
      for (const item of page.Items ?? []) {
        found.push({
          userId: String(item.sk).slice(MEMBER_PREFIX.length),
          as: item.as as AttachAs,
        });
      }
      from = page.LastEvaluatedKey;
    } while (from);
    return found;
  }

  /** Runs `work` for each one, a few at a time, and keeps the order. */
  async function each<T, R>(all: T[], work: (one: T) => Promise<R>): Promise<R[]> {
    const done: R[] = [];
    for (let from = 0; from < all.length; from += AT_ONCE) {
      done.push(...(await Promise.all(all.slice(from, from + AT_ONCE).map(work))));
    }
    return done;
  }

  const byName = (a: { name?: string | null | undefined; email: string }, b: typeof a) =>
    (a.name ?? a.email).localeCompare(b.name ?? b.email);

  /** The two items of an attachment, both saying the same. */
  const attachmentItems = (
    offeringId: string,
    userId: string,
    as: AttachAs,
    actorId: string,
  ): Write[] => {
    const kept = { as, addedAt: now().toISOString(), addedBy: actorId };
    return [
      { TableName, Item: { ...membershipKey(userId, offeringId), ...kept } },
      { TableName, Item: { ...memberKey(offeringId, userId), ...kept } },
    ];
  };

  const toClassPerson = (person: Person, as: AttachAs): ClassPerson => ({
    userId: person.userId,
    name: person.name ?? null,
    email: person.email,
    as,
  });

  /** One of a copy's source, as it can be treated now: read again, never from the preview. */
  interface Candidate {
    item: Item;
    as: AttachAs;
    already: boolean;
    reason?: LeftOutReason | undefined;
  }

  /**
   * Who of the source would be added, is there already, or is left out, worked out from each
   * record as it is now. Only those in `only`, when given.
   */
  async function candidates(offeringId: string, from: string, only?: Set<string>) {
    const [source, target] = await Promise.all([members(from), members(offeringId)]);
    const there = new Set(target.map((one) => one.userId));
    const wanted = only ? source.filter((one) => only.has(one.userId)) : source;
    const read = await each(wanted, async ({ userId, as }) => {
      const item = await readPerson(userId);
      if (!item) return undefined;
      const already = there.has(userId);
      const person = toPerson(item);
      let reason: LeftOutReason | undefined;
      if (!already) {
        if (person.status !== 'approved') reason = 'not_approved';
        else if (!person.roles.includes(as)) reason = 'role_lost';
        else if ((await membershipsOf(options, userId)).length >= MAX_CLASSES_PER_PERSON) {
          reason = 'too_many_classes';
        }
      }
      return { item, as, already, reason };
    });
    const found = read.filter((one): one is NonNullable<typeof one> => one !== undefined);
    found.sort((a, b) => byName(toPerson(a.item), toPerson(b.item)));
    // The places that are left go to the first by name.
    let room = MAX_CLASS_PEOPLE - target.length;
    return found.map((one): Candidate => {
      if (one.already || one.reason) return one;
      room -= 1;
      return room < 0 ? { ...one, reason: 'class_full' } : one;
    });
  }

  const shownAs = (one: Candidate) => toClassPerson(toPerson(one.item), one.as);
  const leftOutOf = (all: Candidate[]) =>
    all.flatMap((one) => (one.reason ? [{ ...shownAs(one), reason: one.reason }] : []));

  /** What the person is read again for, before and after a change to one attachment. */
  async function personNow(userId: string): Promise<Item> {
    const item = await readPerson(userId);
    if (!item) throw noSuchPerson();
    return item;
  }

  /**
   * One change to one person's attachment: the record's new version, its history entry, both
   * sides, and the request key, all or nothing (research R3).
   */
  async function change(
    { offeringId, userId, version, actorId, idempotencyKey }: AttachmentChange,
    as: AttachAs | undefined,
  ): Promise<Person> {
    const fingerprint = fingerprintOf('attachment', offeringId, userId, version, as ?? null);
    const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
    if (await repeated()) return toPerson(await personNow(userId));

    const offering = await openClass(offeringId);
    const item = await personNow(userId);
    if (item.version !== version) throw changedMeanwhile();
    const person = toPerson(item);
    // Read after the record: a change since then has raised its version, which fails below.
    const held = await membershipsOf(options, userId);
    const current = held.find((one) => one.offeringId === offeringId);
    if (current?.as === as) return person;
    if (as !== undefined) {
      if (person.status !== 'approved' || !person.roles.includes(as)) throw noRole();
      if (!current) {
        if (held.length >= MAX_CLASSES_PER_PERSON) throw tooManyClasses();
        // The guard does not count, so two at once can pass this by one or two (plan 8).
        if ((await members(offeringId)).length >= MAX_CLASS_PEOPLE) throw classFull();
      }
    }

    const next: Item = { ...item, version: version + 1 };
    const written = await transact([
      unchanged(next, version),
      changeRecord(item, next, actorId, as ? 'class-add' : 'class-remove', {
        id: offeringId,
        as: (as ?? current?.as)!,
      }),
      ...(as === undefined
        ? removals(TableName, userId, offeringId)
        : [...attachmentItems(offeringId, userId, as, actorId), classGuard(offering)]),
      rememberRequest(actorId, idempotencyKey, fingerprint),
    ]);
    if (!written) {
      // The same request may have been sent twice at once.
      if (await repeated()) return toPerson(await personNow(userId));
      throw changedMeanwhile();
    }
    return toPerson(next);
  }

  /** Puts an entry back as it was read, if it still is so and is not being deleted. */
  const guard = (item: Item): PutCommandInput => ({
    TableName,
    Item: item,
    ConditionExpression: [
      '#name = :name',
      'retired = :retired',
      item.order === undefined ? 'attribute_not_exists(#order)' : '#order = :order',
      'attribute_not_exists(deleting)',
    ].join(' AND '),
    ExpressionAttributeNames: { '#name': 'name', '#order': 'order' },
    ExpressionAttributeValues: {
      ':name': item.name,
      ':retired': item.retired,
      ...(item.order === undefined ? {} : { ':order': item.order }),
    },
  });

  /** The guards of the values a class takes. A retired one is allowed only if it is kept. */
  async function guards(chosen: SaveOffering, held: Item | undefined) {
    const fields = (Object.keys(CHOSEN) as Field[]).filter((field) => chosen[field] !== undefined);
    return Promise.all(
      fields.map(async (field) => {
        const item = await read(LIST_KEYS[CHOSEN[field]], String(chosen[field]));
        const usable =
          item && !item.deleting && (item.retired !== true || held?.[field] === chosen[field]);
        if (!usable) throw notOffered();
        return guard(item);
      }),
    );
  }

  async function used(field: 'termId' | 'groupId', id: string): Promise<boolean> {
    const items = await offeringItems({ client, tableName: TableName });
    return items.some((item) => item[field] === id);
  }

  /** Takes off the mark that was read, so that a later one is never removed. */
  async function unmark(entry: Item): Promise<void> {
    const mark = entry.deleting as { requestKey: string; at: string };
    const kept = { ...entry };
    delete kept.deleting;
    await transact([
      {
        TableName,
        Item: kept,
        ConditionExpression: 'deleting.requestKey = :key AND deleting.#at = :at',
        ExpressionAttributeNames: { '#at': 'at' },
        ExpressionAttributeValues: { ':key': mark.requestKey, ':at': mark.at },
      },
    ]);
  }

  return {
    move: moveState,

    async find(id) {
      const [item, move] = await Promise.all([read(OFFERING_LIST, id), moveState()]);
      return item && !hidden(item, move) ? toOffering(item) : undefined;
    },

    async attachment(userId, offeringId) {
      const { pk, sk } = membershipKey(userId, offeringId);
      const item = await read(pk, sk);
      return item ? (item.as as AttachAs) : undefined;
    },

    attachments: (userId) => membershipsOf(options, userId),

    async people(offeringId) {
      await openClass(offeringId);
      const found = await each(await members(offeringId), async ({ userId, as }) => {
        const { Item } = await client.send(
          new GetCommand({ TableName, Key: key(userId), ConsistentRead: true }),
        );
        return Item ? { ...toPerson(Item), as } : undefined;
      });
      return found.filter((one): one is ClassMember => one !== undefined).sort(byName);
    },

    attach: ({ as, ...input }) => change(input, as),
    detach: (input) => change(input, undefined),

    async previewCopy(offeringId, from) {
      await Promise.all([openClass(offeringId), openClass(from)]);
      const all = await candidates(offeringId, from);
      return {
        add: all.filter((one) => !one.already && !one.reason).map(shownAs),
        already: all.filter((one) => one.already).map(shownAs),
        leftOut: leftOutOf(all),
      };
    },

    async copy({ offeringId, from, userIds, actorId, idempotencyKey }) {
      const fingerprint = fingerprintOf('copy', offeringId, from, [...userIds].sort());
      const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
      const shown = new Set(userIds);
      if (await repeated()) {
        // Answered from what is there now: those shown who are in the class.
        const all = await candidates(offeringId, from, shown);
        return { added: all.filter((one) => one.already).map(shownAs), leftOut: leftOutOf(all) };
      }

      const offering = await openClass(offeringId);
      await openClass(from);
      const all = await candidates(offeringId, from, shown);
      const add = all.filter((one) => !one.already && !one.reason);
      // With nobody to add, the key is still kept.
      let start = 0;
      do {
        const group = add.slice(start, start + COPY_GROUP);
        start += COPY_GROUP;
        const last = start >= add.length;
        const writes: Write[] = group.flatMap(({ item, as }) => {
          const next: Item = { ...item, version: Number(item.version) + 1 };
          const userId = String(item.userId);
          return [
            unchanged(next, item.version),
            changeRecord(item, next, actorId, 'class-add', { id: offeringId, as }),
            ...attachmentItems(offeringId, userId, as, actorId),
          ];
        });
        if (group.length > 0) writes.push(classGuard(offering));
        if (last) writes.push(rememberRequest(actorId, idempotencyKey, fingerprint));
        if (!(await transact(writes))) {
          // Earlier groups stand, each person complete. Pressing again adds only the rest.
          if (!(await repeated())) throw changedMeanwhile();
        }
      } while (start < add.length);
      return { added: add.map(shownAs), leftOut: leftOutOf(all) };
    },

    async list() {
      const [move, items] = await Promise.all([
        moveState(),
        offeringItems({ client, tableName: TableName }),
      ]);
      return { move, offerings: items.filter((item) => !hidden(item, move)).map(toOffering) };
    },

    async get(id) {
      const item = await read(OFFERING_LIST, id);
      return item ? toOffering(item) : undefined;
    },

    async save({ id, actorId, idempotencyKey, version, ...chosen }) {
      const fingerprint = fingerprintOf('offering', id, version, chosen);
      const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
      const current = async () => {
        const item = await read(OFFERING_LIST, id);
        if (!item) throw noSuchClass();
        return toOffering(item);
      };
      if (await repeated()) return current();

      const [held, move] = await Promise.all([read(OFFERING_LIST, id), moveState()]);
      if (held && hidden(held, move)) throw noSuchClass();
      if (!held && version > 0) throw noSuchClass();
      if (held && (held.version !== version || held.deleting)) throw changedMeanwhile();

      // A program's files are under "files/<its ID>/", where a class keeps its own. With the
      // same ID, deleting the class would delete the program's files.
      if (!held && (await read(LIST_KEYS.class, id))) {
        throw new AppError(400, 'invalid_request', 'This ID is already in use.');
      }

      // Built anew, so that an optional field that was left out is gone. What the move wrote
      // stays.
      const next: Item = {
        pk: OFFERING_LIST,
        sk: id,
        ...(held?.from === undefined ? {} : { from: held.from }),
        ...Object.fromEntries(Object.entries(chosen).filter(([, value]) => value !== undefined)),
        version: version + 1,
      };
      const written = await transact([
        {
          TableName,
          Item: next,
          ...(held
            ? {
                ConditionExpression: '#version = :previous AND attribute_not_exists(deleting)',
                ExpressionAttributeNames: { '#version': 'version' },
                ExpressionAttributeValues: { ':previous': version },
              }
            : { ConditionExpression: 'attribute_not_exists(pk)' }),
        },
        ...(await guards({ ...chosen, version }, held)),
        rememberRequest(actorId, idempotencyKey, fingerprint),
      ]);
      if (!written) {
        // The same request may have been sent twice at once.
        if (await repeated()) return current();
        throw changedMeanwhile();
      }
      return toOffering(next);
    },

    async deleteEntry({ kind, id, actorId, idempotencyKey }) {
      const fingerprint = fingerprintOf('delete', kind, id);
      const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
      if (await repeated()) return;
      const pk = LIST_KEYS[kind];
      let entry = await read(pk, id);
      if (!entry) throw noSuchEntry();
      if (entry.retired !== true) throw notRetired();

      // Marked first, which closes it to a class. One that a stopped delete left is used.
      if (!entry.deleting) {
        const marked: Item = {
          ...entry,
          deleting: { requestKey: idempotencyKey, by: actorId, at: now().toISOString() },
        };
        const done = await transact([
          {
            TableName,
            Item: marked,
            ConditionExpression:
              'retired = :yes AND #name = :name AND attribute_not_exists(deleting)',
            ExpressionAttributeNames: { '#name': 'name' },
            ExpressionAttributeValues: { ':yes': true, ':name': entry.name },
          },
        ]);
        if (!done) throw changedMeanwhile();
        entry = marked;
      }

      // After the mark, so that no class can take it between this look and the delete.
      if (await used(kind === 'term' ? 'termId' : 'groupId', id)) {
        await unmark(entry);
        throw inUse();
      }

      const mark = entry.deleting as { requestKey: string; by: string; at: string };
      try {
        await client.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Delete: {
                  TableName,
                  Key: { pk, sk: id },
                  ConditionExpression: 'deleting.requestKey = :key AND deleting.#at = :at',
                  ExpressionAttributeNames: { '#at': 'at' },
                  ExpressionAttributeValues: { ':key': mark.requestKey, ':at': mark.at },
                },
              },
              {
                Put: {
                  TableName,
                  Item: {
                    pk: RECORD_KEYS[kind],
                    sk: id,
                    startedBy: mark.by,
                    startedAt: mark.at,
                    finishedBy: actorId,
                    finishedAt: now().toISOString(),
                  },
                },
              },
              { Put: rememberRequest(actorId, idempotencyKey, fingerprint) },
            ],
          }),
        );
      } catch (error) {
        if (!(error instanceof TransactionCanceledException)) throw error;
        if (await repeated()) return;
        throw changedMeanwhile();
      }
    },
  };
}
