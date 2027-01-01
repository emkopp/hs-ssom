// Deletes a retired class or year level with all its courses (docs/specs/013-class-cleanup),
// and a closed built class with nobody in it, with all its material (docs/specs/024-class-builder).
// A class or year level that a built class uses is refused.
//
// A placement or a course save that passed its own check just before the delete began can
// still arrive a moment later. So the entry is first marked, which closes it to both. Then
// this waits until none can be left, checks people and material again, and only then deletes.
// The entry goes last: a delete that stops is still in the list, and any request can finish it.
import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import { entryIdSchema, STATUSES, type CourseListKind, type Material } from '@hs-ssom/shared';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { AppError } from '../lib/errors.ts';
import { pendingKey, type FileStore } from './files.ts';
import { inUse, OFFERING_LIST, offeringItems } from './offerings.ts';
import { LIST_KEYS, type PeopleStore, type Person } from './people.ts';

/** Longer than any request that may still place someone or save a course (infra/modules/api). */
export const SETTLE_SECONDS = 10;
/** No new work starts after this long, so that an answer is sent within the gateway's 30. */
export const WORK_SECONDS = 22;
/** How many files, items, or people are handled at the same time. */
const AT_ONCE = 25;

/** What can be deleted here: an entry of the two course lists, or a built class. */
export type DeleteKind = CourseListKind | 'offering';

const RECORD_KEYS: Record<DeleteKind, string> = {
  class: 'DELETED#CLASS',
  year: 'DELETED#YEAR',
  offering: 'DELETED#OFFERING',
};
const PARTITIONS: Record<DeleteKind, string> = {
  class: LIST_KEYS.class,
  year: LIST_KEYS.year,
  offering: OFFERING_LIST,
};
/** The field of a class that names an entry of a course list. */
const FIELDS: Record<CourseListKind, string> = { class: 'programId', year: 'yearId' };
const UPLOAD = 'UPLOAD#';

export interface DeleteStore {
  /** What deleting a retired entry, or a closed class, would lose. */
  material(kind: DeleteKind, id: string): Promise<Material>;
  /**
   * Deletes a retired entry that is still in `state`, or goes on with a delete that was begun,
   * whoever began it. False means that it is going well and needs another request.
   */
  remove(input: {
    kind: DeleteKind;
    id: string;
    state: string;
    actorId: string;
    requestKey: string;
  }): Promise<boolean>;
}

/** What a delete needs to know about an item of a course. */
interface CourseItem {
  pk: string;
  sk: string;
  version?: number;
  sections?: unknown[];
}
type StoredFile = Awaited<ReturnType<FileStore['list']>>[number];

/** On an entry from the start of its delete (data-model.md). */
interface Mark {
  requestKey: string;
  by: string;
  at: string;
  state: string;
  /** Set once people and material were checked again. Things may be lost from here on. */
  checked?: true;
}
type EntryItem = Record<string, unknown> & { deleting?: Mark };

const notFound = () => new AppError(404, 'not_found', 'There is no such entry.');
const notRetired = () => new AppError(409, 'not_retired', 'Only a retired entry can be deleted.');
const notClosed = () => new AppError(409, 'not_closed', 'Only a closed class can be deleted.');
const changed = () =>
  new AppError(409, 'conflict', 'Something else changed this first. Please try again.');
const peoplePlaced = (count: number) =>
  new AppError(
    409,
    'people_placed',
    count === 1 ? '1 person is placed here.' : `${count} people are placed here.`,
  );
const peopleAttached = (count: number) =>
  new AppError(
    409,
    'people_attached',
    count === 1 ? '1 person is in this class.' : `${count} people are in this class.`,
  );

/**
 * Changes whenever something is changed or added that a delete would lose (research R5).
 * Unfinished uploads are left out, because they expire by themselves.
 */
export function stateOf(name: string, items: CourseItem[], files: StoredFile[]): string {
  const kept = items
    .filter(({ sk }) => !sk.startsWith(UPLOAD))
    .map(({ pk, sk, version }) => JSON.stringify([pk, sk, version]))
    .sort();
  const stored = files.map(({ key, size }) => JSON.stringify([key, size])).sort();
  const all = JSON.stringify([name, kept, stored]);
  return createHash('sha256').update(all).digest('hex').slice(0, 32);
}

/** An ID goes into keys and file names, where another text could reach another class. */
function checkedId(id: string): string {
  if (!entryIdSchema.safeParse(id).success) throw new Error('Not the ID of an entry.');
  return id;
}

export function createDeleteStore(options: {
  client: DynamoDBDocumentClient;
  peopleTable: string;
  coursesTable: string;
  people: Pick<PeopleStore, 'entries' | 'listByStatus' | 'get'>;
  files: Pick<FileStore, 'list' | 'remove'>;
  now?: () => Date;
  wait?: (milliseconds: number) => Promise<unknown>;
}): DeleteStore {
  const { client, peopleTable, coursesTable, people, files } = options;
  const now = options.now ?? (() => new Date());
  const wait = options.wait ?? ((milliseconds) => sleep(milliseconds));

  async function read(pk: string, sk: string) {
    const { Item } = await client.send(
      new GetCommand({ TableName: peopleTable, Key: { pk, sk }, ConsistentRead: true }),
    );
    return Item;
  }
  const readEntry = async (kind: DeleteKind, id: string) =>
    (await read(PARTITIONS[kind], checkedId(id))) as EntryItem | undefined;

  /** Refuses what may not be deleted, and a class that the move made and still hides. */
  async function ready(kind: DeleteKind, entry: EntryItem) {
    if (kind !== 'offering') {
      if (entry.retired !== true) throw notRetired();
      return;
    }
    if (entry.from !== undefined && (await read('SETTING#MOVE', 'MOVE'))?.state !== 'moved') {
      throw notFound();
    }
    if (entry.closed !== true) throw notClosed();
  }

  /** What a delete is confirmed against: an entry by its name, a class by its version. */
  const labelOf = (kind: DeleteKind, entry: EntryItem) =>
    String(kind === 'offering' ? entry.version : entry.name);

  /** Runs `work` for each one, a few at a time, until `stop` says so. */
  async function each<T>(all: T[], work: (one: T) => Promise<unknown>, stop = () => false) {
    for (let from = 0; from < all.length && !stop(); from += AT_ONCE) {
      await Promise.all(all.slice(from, from + AT_ONCE).map(work));
    }
  }

  /** How many people of any status are placed in it. */
  async function countPlaced(kind: CourseListKind, id: string): Promise<number> {
    const found = await Promise.all(STATUSES.map((status) => people.listByStatus(status)));
    // The lists may be a moment behind, so each person's own record decides.
    const ids = new Set(found.flat().map(({ userId }) => userId));
    const isHere = (person: Person | undefined) =>
      person?.placements.some((one) => (kind === 'class' ? one.classId : one.yearId) === id);
    let count = 0;
    await each([...ids], async (userId) => {
      if (isHere(await people.get(userId))) count += 1;
    });
    return count;
  }

  /** The people in a built class, of whatever status. */
  async function countMembers(id: string): Promise<number> {
    let count = 0;
    let from: Record<string, unknown> | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: peopleTable,
          KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: { ':pk': `OFFERING#${id}`, ':prefix': 'MEMBER#' },
          ConsistentRead: true,
          ExclusiveStartKey: from,
        }),
      );
      count += page.Items?.length ?? 0;
      from = page.LastEvaluatedKey;
    } while (from);
    return count;
  }

  /** The people who would lose something, and whether a built class uses the entry. */
  async function holding(kind: DeleteKind, id: string) {
    if (kind === 'offering') return { people: await countMembers(checkedId(id)), used: false };
    const [count, classes] = await Promise.all([
      countPlaced(kind, id),
      offeringItems({ client, tableName: peopleTable }),
    ]);
    return { people: count, used: classes.some((one) => one[FIELDS[kind]] === id) };
  }

  /** The items of one course, without the words of its texts. */
  async function itemsOf(course: string): Promise<CourseItem[]> {
    const items: CourseItem[] = [];
    let from: Record<string, unknown> | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: coursesTable,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': `COURSE#${course}` },
          ProjectionExpression: 'pk, sk, #version, sections',
          ExpressionAttributeNames: { '#version': 'version' },
          ConsistentRead: true,
          ExclusiveStartKey: from,
        }),
      );
      items.push(...((page.Items ?? []) as CourseItem[]));
      from = page.LastEvaluatedKey;
    } while (from);
    return items;
  }

  /** Everything that belongs to the entry: a class at every year level, or the other way round. */
  async function everything(kind: DeleteKind, id: string) {
    checkedId(id);
    if (kind === 'offering') {
      return { items: await itemsOf(id), files: await files.list(`files/${id}/`) };
    }
    const others = await people.entries(kind === 'class' ? 'year' : 'class');
    const courses = others.map((other) =>
      kind === 'class'
        ? { classId: id, yearId: checkedId(other.id) }
        : { classId: checkedId(other.id), yearId: id },
    );
    // A class has one folder for all its year levels.
    const folders =
      kind === 'class'
        ? [`files/${id}/`]
        : courses.map(({ classId, yearId }) => `files/${classId}/${yearId}/`);
    const items: CourseItem[] = [];
    const stored: StoredFile[] = [];
    await each(courses, async (one) =>
      items.push(...(await itemsOf(`${one.classId}#${one.yearId}`))),
    );
    await each(folders, async (folder) => stored.push(...(await files.list(folder))));
    return { items, files: stored };
  }

  /** Writes the entry if `condition` still holds. False when it does not. */
  async function writeEntry(
    Item: EntryItem,
    condition: string,
    values: Record<string, unknown>,
    names?: Record<string, string>,
  ): Promise<boolean> {
    try {
      await client.send(
        new PutCommand({
          TableName: peopleTable,
          Item,
          ConditionExpression: condition,
          ExpressionAttributeValues: values,
          ...(names ? { ExpressionAttributeNames: names } : {}),
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return false;
      throw error;
    }
  }

  const setMark = (kind: DeleteKind, entry: EntryItem, deleting: Mark) =>
    kind === 'offering'
      ? writeEntry(
          { ...entry, deleting },
          'closed = :yes AND #version = :version AND attribute_not_exists(deleting)',
          { ':yes': true, ':version': entry.version },
          { '#version': 'version' },
        )
      : writeEntry(
          { ...entry, deleting },
          'retired = :yes AND #name = :name AND attribute_not_exists(deleting)',
          { ':yes': true, ':name': entry.name },
          { '#name': 'name' },
        );

  /** Replaces a mark, or takes it off, unless things may already have been lost under it. */
  const changeMark = (entry: EntryItem, mark: Mark, next: Mark | undefined) => {
    const item: EntryItem = { ...entry };
    delete item.deleting;
    return writeEntry(
      next ? { ...item, deleting: next } : item,
      'deleting.requestKey = :key AND deleting.#at = :at AND attribute_not_exists(deleting.checked)',
      { ':key': mark.requestKey, ':at': mark.at },
      { '#at': 'at' },
    );
  };

  /** Deletes the entry and writes who did it and when. False when another request was first. */
  async function finish(
    kind: DeleteKind,
    id: string,
    mark: Mark,
    actorId: string,
    requestKey: string,
  ): Promise<boolean> {
    try {
      await client.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Delete: {
                TableName: peopleTable,
                Key: { pk: PARTITIONS[kind], sk: id },
                ConditionExpression: 'attribute_exists(deleting.checked)',
              },
            },
            {
              Put: {
                TableName: peopleTable,
                Item: {
                  pk: RECORD_KEYS[kind],
                  sk: id,
                  startedBy: mark.by,
                  startedAt: mark.at,
                  finishedBy: actorId,
                  finishedAt: now().toISOString(),
                  requestKey,
                },
              },
            },
          ],
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof TransactionCanceledException) return false;
      throw error;
    }
  }

  return {
    async material(kind, id) {
      const entry = await readEntry(kind, id);
      if (!entry) throw notFound();
      await ready(kind, entry);
      const [held, found] = await Promise.all([holding(kind, id), everything(kind, id)]);
      const { items } = found;
      return {
        people: held.people,
        weeks: items.reduce((sum, { sections }) => sum + (sections?.length ?? 0), 0),
        texts: items.filter(({ sk }) => sk.startsWith('TEXT#') || sk === 'SYLLABUS').length,
        files: found.files.length,
        state: stateOf(labelOf(kind, entry), items, found.files),
        deleting: entry.deleting !== undefined,
      };
    },

    async remove({ kind, id, state, actorId, requestKey }) {
      const end = now().getTime() + WORK_SECONDS * 1000;
      const late = () => now().getTime() >= end;

      // Each round reads the entry and does the next step that it calls for. When another
      // request changed the entry in between, the step is refused and the next round sees why.
      do {
        const entry = await readEntry(kind, id);
        if (!entry) {
          // Gone. If this same request did it, its answer was lost on the way.
          if ((await read(RECORD_KEYS[kind], id))?.requestKey === requestKey) return true;
          throw notFound();
        }
        await ready(kind, entry);
        const mark = entry.deleting;

        if (!mark?.checked) {
          if (mark) {
            const settled = new Date(mark.at).getTime() + SETTLE_SECONDS * 1000;
            const left = settled - now().getTime();
            if (left > 0) await wait(left);
          }
          const [held, found] = await Promise.all([holding(kind, id), everything(kind, id)]);
          const { people: attached, used } = held;
          const confirmed = mark ? mark.state : state;
          const same = stateOf(labelOf(kind, entry), found.items, found.files) === confirmed;
          if (used || attached > 0 || !same) {
            // Nothing is lost yet. If the mark cannot come off, a delete has begun: join it.
            if (mark && !(await changeMark(entry, mark, undefined))) continue;
            if (used) throw inUse();
            if (attached === 0) throw changed();
            throw kind === 'offering' ? peopleAttached(attached) : peoplePlaced(attached);
          }
          if (mark) await changeMark(entry, mark, { ...mark, checked: true });
          else {
            const at = now().toISOString();
            await setMark(kind, entry, { requestKey, by: actorId, at, state });
          }
          continue;
        }

        const { items, files: stored } = await everything(kind, id);
        if (items.length === 0 && stored.length === 0) {
          if (await finish(kind, id, mark, actorId, requestKey)) return true;
          continue;
        }
        // Items go last, because they are what an unfinished upload is found by.
        const uploads = items.filter(({ sk }) => sk.startsWith(UPLOAD));
        await each(stored, ({ key }) => files.remove(key), late);
        await each(uploads, ({ sk }) => files.remove(pendingKey(sk.slice(UPLOAD.length))), late);
        await each(
          items,
          ({ pk, sk }) =>
            client.send(new DeleteCommand({ TableName: coursesTable, Key: { pk, sk } })),
          late,
        );
      } while (!late());
      return false;
    },
  };
}
