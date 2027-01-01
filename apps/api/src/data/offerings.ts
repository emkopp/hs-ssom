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
import type { ListKind, MoveState, Offering, SaveOffering } from '@hs-ssom/shared';
import { AppError } from '../lib/errors.ts';
import {
  changedMeanwhile,
  LIST_KEYS,
  tableTools,
  type Item,
  type PeopleStoreOptions,
} from './people.ts';

export const OFFERING_LIST = 'LIST#OFFERING';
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

export interface OfferingStore {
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
  const { alreadyDone, fingerprintOf, rememberRequest, transact } = tableTools(options);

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
