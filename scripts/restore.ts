// OWNER ONLY. Returns production's people, courses, course files, and people's pictures to how
// they were at a chosen time, with your AWS sign-in (constitution II.6). Agents must not run
// this.
// docs/specs/014-production: research R12, contracts/commands.md "restore", data-model.md.
//
//   npm run restore -- prod 2027-01-15T18:30Z    the time is in UTC
//   npm run restore -- prod confirm              ends a restore: deletes its exports
//
// A person who was deleted comes back with a restore to a time before. So a restore is
// followed by "npm run people -- prod without-account" (docs/specs/015-open-sign-up).
//
// It writes into the tables and buckets that are there and creates no resource. Both states of
// the tables come from DynamoDB's exports, so nothing is scanned. Items are read and written
// in DynamoDB's own form ({"S": "text"}), which needs no library. Each step first looks at
// what is already right, so a run that stopped is finished by running it again.
//
// In the recovery bucket it writes only under exports/ and records/, the two places whose
// contents expire, and names objects by times and AWS's export IDs only. A record holds only
// times and counts.
import {
  DeleteItemCommand,
  DescribeContinuousBackupsCommand,
  DescribeExportCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ExportTableToPointInTimeCommand,
  GetItemCommand,
  PutItemCommand,
  TransactWriteItemsCommand,
  type AttributeValue,
  type DescribeContinuousBackupsCommandOutput,
  type DescribeExportCommandOutput,
  type DescribeTableCommandOutput,
  type ExportTableToPointInTimeCommandOutput,
  type GetItemCommandOutput,
} from '@aws-sdk/client-dynamodb';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  ListObjectVersionsCommand,
  PutObjectCommand,
  S3Client,
  type GetObjectCommandOutput,
  type ListObjectsV2CommandOutput,
  type ListObjectVersionsCommandOutput,
} from '@aws-sdk/client-s3';
import { picturesIn, placementLimit, type Role, type TextBody } from '@hs-ssom/shared';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { pictureKey, PICTURES } from '../apps/api/src/data/person-pictures.ts';
import { checkKeyboard, confirmProduction, findBucket } from './owner.ts';

const PEOPLE = 'hs-ssom-prod-people';
const COURSES = 'hs-ssom-prod-courses';
const TABLES = [PEOPLE, COURSES] as const;
type Table = (typeof TABLES)[number];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** FR-019: any time in the last 30 days. */
const DAYS_BACK = 30;

type Item = Record<string, AttributeValue>;

export interface Sender {
  send(command: object): Promise<unknown>;
}

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  ask(question: string): Promise<string>;
  log(line: string): void;
  now(): Date;
  sleep(milliseconds: number): Promise<unknown>;
  dynamo: Sender;
  s3: Sender;
  /** For showing times; the computer's own when not given. */
  timeZone?: string;
}

export type Command = { action: 'restore'; time: Date } | { action: 'confirm' };

const USAGE =
  'Usage: npm run restore -- prod <time in UTC, such as 2027-01-15T18:30Z>, ' +
  'or: npm run restore -- prod confirm';

/** A time to the minute, as the command takes and shows it. */
const stamp = (time: Date) => `${time.toISOString().slice(0, 16)}Z`;
/** The same in an object name. */
const nameStamp = (time: Date) => stamp(time).replace(':', '-');

export function parseCommand(args: string[]): Command {
  const [target, what, ...extra] = args;
  if (target !== 'prod' || what === undefined || extra.length > 0) throw new Error(USAGE);
  if (what === 'confirm') return { action: 'confirm' };
  const time = new Date(what);
  // Writing it again must give the same text, which refuses dates such as February 30.
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(what) || Number.isNaN(time.getTime())) {
    throw new Error(USAGE);
  }
  if (stamp(time) !== what) throw new Error(USAGE);
  return { action: 'restore', time };
}

function localTime(time: Date, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(time);
}

const send = async <T>(to: Sender, command: object) => (await to.send(command)) as T;

// Items.

/** One item's key, as text that can index a map. */
const keyOf = (item: Item) => JSON.stringify([item.pk?.S, item.sk?.S]);

/** A value as text that is the same for equal values, whatever the order inside. */
function canonical(value: unknown): string {
  if (value instanceof Uint8Array) return JSON.stringify(Buffer.from(value).toString('base64'));
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? '';
  return `{${Object.entries(value)
    .filter(([, one]) => one !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, one]) => {
      // A set has no order.
      const sorted = ['SS', 'NS', 'BS'].includes(name) ? [...(one as unknown[])].sort() : one;
      return `${JSON.stringify(name)}:${canonical(sorted)}`;
    })
    .join(',')}}`;
}
const same = (one: Item | undefined, other: Item | undefined) =>
  canonical(one ?? null) === canonical(other ?? null);

/** An export writes binary values as base64 text. */
function fromExport(value: Record<string, unknown>): AttributeValue {
  const bytes = (text: unknown) => Buffer.from(String(text), 'base64');
  if (value.B !== undefined) return { B: bytes(value.B) };
  if (value.BS !== undefined) return { BS: (value.BS as string[]).map(bytes) };
  if (value.L !== undefined) return { L: (value.L as Record<string, unknown>[]).map(fromExport) };
  if (value.M !== undefined) return { M: fromExportItem(value.M as Record<string, unknown>) };
  return value as unknown as AttributeValue;
}
const fromExportItem = (item: Record<string, unknown>): Item =>
  Object.fromEntries(
    Object.entries(item).map(([name, one]) => [name, fromExport(one as Record<string, unknown>)]),
  );

/**
 * A person who gets no record, because there was none then or because the owner did not
 * answer "yes", keeps nothing: nothing else under their ID, whatever its kind, and no mark
 * that reserves their address, whether it was there then or is there now. No list would show
 * those, and the person could not sign up again.
 */
function leaveOutThoseWithNoRecord(entries: Entry[]): void {
  const people = entries.filter(({ table }) => table === PEOPLE);
  const withRecord = new Set(
    people
      .filter(({ key, target }) => key.sk?.S === 'PROFILE' && target)
      .map(({ key }) => key.pk?.S),
  );
  const gone = (mark: Item) => !withRecord.has(`PERSON#${mark.userId?.S}`);
  for (const entry of people) {
    const { pk, sk } = entry.key;
    if (pk?.S?.startsWith('PERSON#') && sk?.S !== 'PROFILE') {
      if (!withRecord.has(pk.S)) entry.target = undefined;
    } else if (sk?.S === 'RESERVED' && entry.target && gone(entry.target)) {
      // Whoever has the address now keeps it, if they keep a record.
      entry.target = entry.now && !gone(entry.now) ? entry.now : undefined;
    }
  }
}

/** Sessions, tokens, permits, uploads, and request records must not come back to life. */
const shortLived = (...items: (Item | undefined)[]) =>
  items.some((item) => item?.expiresAt !== undefined);

const KINDS = [
  'people',
  'class memberships',
  'courses',
  'texts',
  'completions',
  'links',
  'other records',
] as const;
type Kind = (typeof KINDS)[number];

function kindOf(table: Table, item: Item): Kind {
  const sk = item.sk?.S ?? '';
  if (table === PEOPLE) {
    if (sk === 'PROFILE') return 'people';
    // The two sides of a person in a built class (docs/specs/024-class-builder).
    if (sk.startsWith('OFFERING#') || sk.startsWith('MEMBER#')) return 'class memberships';
    // One item of each for each person who has had one.
    if (sk === 'LINKS') return 'links';
    return sk === 'COMPLETIONS' ? 'completions' : 'other records';
  }
  if (sk === 'OUTLINE') return 'courses';
  return sk === 'SYLLABUS' || sk.startsWith('TEXT#') ? 'texts' : 'other records';
}

interface Entry {
  table: Table;
  kind: Kind;
  key: Item;
  /** At the chosen time. */
  then?: Item | undefined;
  /** As the export of the present showed it. */
  now?: Item | undefined;
  /** What the restore is to leave there. */
  target?: Item | undefined;
}

// What people chose to show.

const shownToStaff = (item: Item) => item.private?.BOOL === false;

/**
 * Links come back as they were, but stay "Only you" if they are so now, or if there is no
 * item now, which means the same. So a restore never shows staff what it must not.
 */
function keepLinksPrivate(entries: Entry[]): void {
  for (const entry of entries) {
    const { kind, now, target } = entry;
    if (kind !== 'links' || !target || !shownToStaff(target)) continue;
    if (!now || !shownToStaff(now)) entry.target = { ...target, private: { BOOL: true } };
  }
}

/** The people whose links are kept private though they were not at the chosen time. */
const keptPrivate = (entries: Entry[]) =>
  entries.filter(
    ({ kind, then, target }) =>
      kind === 'links' && then && target && shownToStaff(then) && !shownToStaff(target),
  ).length;

// Access.

const rolesOf = (item: Item | undefined) => item?.roles?.L?.map((one) => one.S ?? '') ?? [];
const placementsOf = (item: Item | undefined) =>
  item?.placements?.L?.map((one) => `${one.M?.classId?.S} ${one.M?.yearId?.S}`) ?? [];
const approved = (item: Item | undefined) => item?.status?.S === 'approved';
const administrator = (item: Item | undefined) =>
  approved(item) && rolesOf(item).includes('administrator');

/** Approved then and not now, or a role or a class then that is missing now. */
function gainsAccess(then: Item, now: Item | undefined): boolean {
  const missing = (held: string[], present: string[]) => held.some((one) => !present.includes(one));
  return (
    (approved(then) && !approved(now)) ||
    missing(rolesOf(then), rolesOf(now)) ||
    missing(placementsOf(then), placementsOf(now))
  );
}

/**
 * The present status, only the roles held at both times, and the present placement. Someone
 * with no record now gets none. The rest is as at the chosen time.
 */
function lesser(then: Item, now: Item | undefined): Item | undefined {
  if (!now) return undefined;
  const roles = rolesOf(then).filter((role) => rolesOf(now).includes(role));
  // The site's own rule: placements go when the roles have no room for them.
  const room = placementsOf(now).length <= placementLimit(roles as Role[]);
  const item: Item = {
    ...then,
    status: now.status!,
    roles: { L: roles.map((S) => ({ S })) },
    placements: (room ? now.placements : undefined) ?? { L: [] },
  };
  // "queue" exists only while waiting, so it follows the status.
  delete item.queue;
  delete item.queuedAt;
  if (now.queue) item.queue = now.queue;
  if (now.queuedAt) item.queuedAt = now.queuedAt;
  return item;
}

const describePerson = (item: Item | undefined, built: string[]) =>
  item
    ? `${item.status?.S}; roles: ${rolesOf(item).join(', ') || '(none)'}; ` +
      `classes: ${placementsOf(item).length}` +
      (built.length > 0 ? `; built classes: ${built.length}` : '')
    : 'no record';

// Built classes. A person in one is two items, one under each. A restore treats them as part of
// the person's access, and never writes one side alone.

interface Membership {
  userId: string;
  offeringId: string;
  /** Under the person. It decides; the other is made the same. */
  person: Entry;
  /** Under the class. */
  member: Entry;
}

const membershipKeys = (userId: string, offeringId: string) => ({
  person: { pk: { S: `PERSON#${userId}` }, sk: { S: `OFFERING#${offeringId}` } },
  member: { pk: { S: `OFFERING#${offeringId}` }, sk: { S: `MEMBER#${userId}` } },
});

/** The memberships among the entries, each with both its sides. */
function membershipsOf(entries: Entry[]): Membership[] {
  const byKey = new Map(
    entries.filter((one) => one.table === PEOPLE).map((one) => [keyOf(one.key), one]),
  );
  const found = new Map<string, Membership>();
  for (const entry of [...byKey.values()]) {
    if (entry.kind !== 'class memberships') continue;
    const [pk = '', sk = ''] = [entry.key.pk?.S, entry.key.sk?.S];
    const underPerson = sk.startsWith('OFFERING#');
    const userId = underPerson ? pk.slice('PERSON#'.length) : sk.slice('MEMBER#'.length);
    const offeringId = underPerson ? sk.slice('OFFERING#'.length) : pk.slice('OFFERING#'.length);
    const keys = membershipKeys(userId, offeringId);
    const side = (key: Item): Entry => {
      let one = byKey.get(keyOf(key));
      if (!one) {
        one = { table: PEOPLE, kind: 'class memberships', key };
        entries.push(one);
        byKey.set(keyOf(key), one);
      }
      return one;
    };
    found.set(`${userId} ${offeringId}`, {
      userId,
      offeringId,
      person: side(keys.person),
      member: side(keys.member),
    });
  }
  return [...found.values()];
}

/**
 * Makes both sides of every membership say the same, and leaves out those of a person who gets
 * no record and those of a class that will not be there.
 */
function settleMemberships(entries: Entry[], memberships: Membership[]): void {
  const there = new Set(
    entries
      .filter(({ table, target }) => table === PEOPLE && target)
      .map(({ key }) => `${key.pk?.S} ${key.sk?.S}`),
  );
  for (const { userId, offeringId, person, member } of memberships) {
    if (!there.has(`PERSON#${userId} PROFILE`) || !there.has(`LIST#OFFERING ${offeringId}`)) {
      person.target = undefined;
    }
    member.target = person.target && {
      ...person.target,
      ...membershipKeys(userId, offeringId).member,
    };
  }
}

/** The classes a person was in at one time, each with how. */
const classesAt = (memberships: Membership[], userId: string, at: 'then' | 'now') =>
  memberships.flatMap(({ userId: of, offeringId, person }) => {
    const item = person[at];
    return of === userId && item ? [`${offeringId} ${item.as?.S}`] : [];
  });

// AWS.

async function bucketNamed(deps: Deps, prefix: string): Promise<string> {
  const name = await findBucket(deps.s3, prefix);
  if (!name) throw new Error(`Expected one bucket named ${prefix}…. Check AWS_PROFILE.`);
  return name;
}

/** The first and last time that both tables can be exported at. */
async function restorable(deps: Deps): Promise<{ from: Date; to: Date }> {
  const windows = await Promise.all(
    TABLES.map(async (TableName) => {
      const { ContinuousBackupsDescription } = await send<DescribeContinuousBackupsCommandOutput>(
        deps.dynamo,
        new DescribeContinuousBackupsCommand({ TableName }),
      );
      const window = ContinuousBackupsDescription?.PointInTimeRecoveryDescription;
      if (!window?.EarliestRestorableDateTime || !window.LatestRestorableDateTime) {
        throw new Error(`${TableName} has no continuous backup, so it cannot be restored.`);
      }
      return window;
    }),
  );
  return {
    from: new Date(Math.max(...windows.map((one) => one.EarliestRestorableDateTime!.getTime()))),
    to: new Date(Math.min(...windows.map((one) => one.LatestRestorableDateTime!.getTime()))),
  };
}

async function object(deps: Deps, Bucket: string, Key: string): Promise<Buffer> {
  const { Body } = await send<GetObjectCommandOutput>(
    deps.s3,
    new GetObjectCommand({ Bucket, Key }),
  );
  if (!Body) throw new Error('A file of the recovery bucket has no content.');
  return Buffer.from(await Body.transformToByteArray());
}

const jsonLines = (text: string) =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);

/** Has DynamoDB write a table, as it was at `time`, into the recovery bucket, and reads it. */
async function exported(
  deps: Deps,
  recovery: string,
  prefix: string,
  table: Table,
  time: Date,
): Promise<Map<string, Item>> {
  const { Table: described } = await send<DescribeTableCommandOutput>(
    deps.dynamo,
    new DescribeTableCommand({ TableName: table }),
  );
  const started = await send<ExportTableToPointInTimeCommandOutput>(
    deps.dynamo,
    new ExportTableToPointInTimeCommand({
      TableArn: described?.TableArn,
      ExportTime: time,
      S3Bucket: recovery,
      S3Prefix: prefix,
      S3SseAlgorithm: 'AES256',
      ExportFormat: 'DYNAMODB_JSON',
    }),
  );
  const ExportArn = started.ExportDescription?.ExportArn;
  const giveUp = deps.now().getTime() + 60 * MINUTE;
  let manifest: string | undefined;
  while (!manifest) {
    const { ExportDescription } = await send<DescribeExportCommandOutput>(
      deps.dynamo,
      new DescribeExportCommand({ ExportArn }),
    );
    if (ExportDescription?.ExportStatus === 'COMPLETED') {
      manifest = ExportDescription.ExportManifest;
    } else if (ExportDescription?.ExportStatus === 'FAILED' || deps.now().getTime() > giveUp) {
      throw new Error(`The export of ${table} did not finish. Run this again.`);
    } else await deps.sleep(15_000);
  }

  const summary = JSON.parse((await object(deps, recovery, manifest)).toString()) as {
    manifestFilesS3Key: string;
  };
  const list = (await object(deps, recovery, summary.manifestFilesS3Key)).toString();
  const items = new Map<string, Item>();
  for (const { dataFileS3Key } of jsonLines(list)) {
    const data = gunzipSync(await object(deps, recovery, String(dataFileS3Key))).toString();
    for (const line of jsonLines(data)) {
      const item = fromExportItem(line.Item as Record<string, unknown>);
      items.set(keyOf(item), item);
    }
  }
  return items;
}

interface Version {
  id: string;
  at: number;
  latest: boolean;
  /** Undefined for a delete mark. */
  content?: string | undefined;
}

/** Every version and delete mark of each object under a folder, the newest first. */
async function fileVersions(
  deps: Deps,
  Bucket: string,
  Prefix: string,
): Promise<Map<string, Version[]>> {
  const files = new Map<string, Version[]>();
  let KeyMarker: string | undefined;
  let VersionIdMarker: string | undefined;
  do {
    const page = await send<ListObjectVersionsCommandOutput>(
      deps.s3,
      new ListObjectVersionsCommand({ Bucket, Prefix, KeyMarker, VersionIdMarker }),
    );
    const found = [
      ...(page.Versions ?? []).map((one) => ({ ...one, content: `${one.ETag} ${one.Size}` })),
      ...(page.DeleteMarkers ?? []).map((one) => ({ ...one, content: undefined })),
    ];
    for (const one of found) {
      const key = one.Key!;
      files.set(key, [
        ...(files.get(key) ?? []),
        {
          id: one.VersionId!,
          at: one.LastModified!.getTime(),
          latest: one.IsLatest === true,
          content: one.content,
        },
      ]);
    }
    KeyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
    VersionIdMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined;
  } while (KeyMarker);
  for (const versions of files.values()) {
    versions.sort((a, b) => Number(b.latest) - Number(a.latest) || b.at - a.at);
  }
  return files;
}

/** What one file was at the chosen time, what it is now, and what that needs. */
function fileChange(versions: Version[], chosen: Date) {
  const then = versions.find((one) => one.at <= chosen.getTime());
  const now = versions.find((one) => one.latest);
  if (then?.content === now?.content) return undefined;
  return {
    then: then?.content === undefined ? undefined : then,
    kind: then?.content === undefined ? 'remove' : now?.content === undefined ? 'add' : 'change',
  } as const;
}

const isThere = (versions: Version[] | undefined) =>
  versions?.find((one) => one.latest)?.content !== undefined;

interface FileChange {
  key: string;
  kind: 'add' | 'change' | 'remove';
  /** The version to make current. None where the object is to be removed. */
  then?: Version | undefined;
}

const changesOf = (files: Map<string, Version[]>, chosen: Date): FileChange[] =>
  [...files].flatMap(([key, versions]) => {
    const change = fileChange(versions, chosen);
    return change ? [{ key, ...change }] : [];
  });

// Pictures. A person has one only if the record that is written names one, and the object was
// there at the chosen time (docs/specs/023-account-and-navigation/contracts/pictures.md).

const keyOfPicture = (profile: Item) => pictureKey((profile.pk?.S ?? '').replace('PERSON#', ''));

/** Takes the picture off every record to be written whose object was not there then. */
function dropMissingPictures(
  entries: Entry[],
  pictures: Map<string, Version[]>,
  chosen: Date,
): void {
  for (const entry of entries) {
    if (entry.kind !== 'people' || !entry.target?.picture) continue;
    const versions = pictures.get(keyOfPicture(entry.target)) ?? [];
    if (versions.find((one) => one.at <= chosen.getTime())?.content !== undefined) continue;
    const rest = { ...entry.target };
    delete rest.picture;
    entry.target = rest;
  }
}

/** The records to be written that lost their picture that way. */
const lostPictures = (entries: Entry[]) =>
  entries.filter(
    ({ kind, then, target }) => kind === 'people' && then?.picture && target && !target.picture,
  ).length;

const namedPictures = (entries: Entry[]) =>
  new Set(
    entries.flatMap(({ kind, target }) =>
      kind === 'people' && target?.picture ? [keyOfPicture(target)] : [],
    ),
  );

/**
 * The picture of the chosen time for every record that names one. Every other object is
 * removed, whenever it was made.
 */
function pictureChanges(
  entries: Entry[],
  pictures: Map<string, Version[]>,
  chosen: Date,
): FileChange[] {
  const named = namedPictures(entries);
  return [...pictures].flatMap(([key, versions]): FileChange[] => {
    if (!named.has(key)) return isThere(versions) ? [{ key, kind: 'remove' }] : [];
    const change = fileChange(versions, chosen);
    return change ? [{ key, ...change }] : [];
  });
}

/** Every file that a course, syllabus, or text names (contracts/commands.md "At the end"). */
function namedFiles(entries: Entry[]): Set<string> {
  const names = new Set<string>();
  for (const { table, kind, target } of entries) {
    if (table !== COURSES || !target) continue;
    // The folder of a built class is its ID; of another course, its class and year level.
    const [, ...ids] = (target.pk?.S ?? '').split('#');
    const add = (id: string | undefined) => id && names.add(`files/${ids.join('/')}/${id}`);
    if (kind === 'courses') {
      for (const section of target.sections?.L ?? []) {
        for (const item of section.M?.items?.L ?? []) {
          if (item.M?.kind?.S === 'document') add(item.M.id?.S);
        }
      }
    } else if (kind === 'texts' && target.body?.S) {
      for (const picture of picturesIn(JSON.parse(target.body.S) as TextBody)) add(picture.id);
    }
  }
  return names;
}

async function currentItem(deps: Deps, table: Table, key: Item): Promise<Item | undefined> {
  const { Item } = await send<GetItemCommandOutput>(
    deps.dynamo,
    new GetItemCommand({ TableName: table, Key: key, ConsistentRead: true }),
  );
  return Item;
}

/** The condition that an item is still as it was seen, or still not there. */
function stillAs(seen: Item | undefined) {
  if (!seen) return { ConditionExpression: 'attribute_not_exists(pk)' };
  const attributes = Object.entries(seen);
  return {
    ConditionExpression: attributes.map((_, i) => `#a${i} = :a${i}`).join(' AND '),
    ExpressionAttributeNames: Object.fromEntries(attributes.map(([name], i) => [`#a${i}`, name])),
    ExpressionAttributeValues: Object.fromEntries(
      attributes.map(([, value], i) => [`:a${i}`, value]),
    ),
  };
}

/** Writes or deletes both sides of a membership together. False as for one item. */
async function applyBoth(deps: Deps, sides: Entry[]): Promise<boolean> {
  const current = await Promise.all(sides.map((one) => currentItem(deps, one.table, one.key)));
  if (sides.every((one, i) => same(current[i], one.target))) return true;
  if (sides.some((one, i) => !same(current[i], one.target) && !same(current[i], one.now))) {
    return false;
  }
  try {
    await send(
      deps.dynamo,
      new TransactWriteItemsCommand({
        TransactItems: sides.map((one, i) =>
          one.target
            ? { Put: { TableName: one.table, Item: one.target, ...stillAs(current[i]) } }
            : { Delete: { TableName: one.table, Key: one.key, ...stillAs(current[i]) } },
        ),
      }),
    );
    return true;
  } catch (error) {
    if ((error as Error).name === 'TransactionCanceledException') return false;
    throw error;
  }
}

/** Writes or deletes one item. False when it was saved since the export of the present. */
async function apply(deps: Deps, { table, key, now, target }: Entry): Promise<boolean> {
  const current = await currentItem(deps, table, key);
  if (same(current, target)) return true;
  if (!same(current, now)) return false;
  try {
    await send(
      deps.dynamo,
      target
        ? new PutItemCommand({ TableName: table, Item: target, ...stillAs(now) })
        : new DeleteItemCommand({ TableName: table, Key: key, ...stillAs(now) }),
    );
    return true;
  } catch (error) {
    if ((error as Error).name === 'ConditionalCheckFailedException') return false;
    throw error;
  }
}

// Records: times and counts, and nothing about anyone.

type Counts = Record<string, { added: number; changed: number; removed: number }>;

interface RestoreRecord {
  chosen: string;
  wayBack: string;
  startedAt: string;
  changes: Counts;
  withheld: number;
  seconds?: number;
  finishedAt?: string;
  confirmedAt?: string;
}

const recordName = (chosen: Date) => `records/${nameStamp(chosen)}.json`;

async function listed(deps: Deps, Bucket: string, Prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let ContinuationToken: string | undefined;
  do {
    const page: ListObjectsV2CommandOutput = await send(
      deps.s3,
      new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }),
    );
    keys.push(...(page.Contents ?? []).map((one) => one.Key!));
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return keys;
}

async function records(deps: Deps, recovery: string) {
  const names = await listed(deps, recovery, 'records/');
  return Promise.all(
    names.map(async (name) => ({
      name,
      record: JSON.parse((await object(deps, recovery, name)).toString()) as RestoreRecord,
    })),
  );
}

const save = (deps: Deps, Bucket: string, Key: string, record: RestoreRecord) =>
  send(deps.s3, new PutObjectCommand({ Bucket, Key, Body: JSON.stringify(record) }));

const ended = (record: RestoreRecord) => Boolean(record.finishedAt ?? record.confirmedAt);

// The command.

async function confirmRestore(deps: Deps): Promise<void> {
  const recovery = await bucketNamed(deps, 'hs-ssom-prod-recovery-');
  const exports = await listed(deps, recovery, 'exports/');
  await confirmProduction(
    deps,
    `This ends the restore: it deletes its ${exports.length} exported files. The history ` +
      'that a way back needs expires by itself.',
  );
  for (const Key of exports) {
    await send(deps.s3, new DeleteObjectCommand({ Bucket: recovery, Key }));
  }
  for (const { name, record } of await records(deps, recovery)) {
    if (ended(record)) continue;
    await save(deps, recovery, name, { ...record, confirmedAt: deps.now().toISOString() });
  }
  deps.log('The exports are deleted.');
}

/** Notes the present, and waits until the continuous backup covers it. */
async function waitForBackup(deps: Deps): Promise<Date> {
  const noted = new Date(Math.ceil(deps.now().getTime() / MINUTE) * MINUTE);
  const giveUp = noted.getTime() + 30 * MINUTE;
  if ((await restorable(deps)).to < noted) {
    deps.log('Waiting until the backup covers the present, which takes about 5 minutes.');
  }
  while ((await restorable(deps)).to < noted) {
    if (deps.now().getTime() > giveUp) {
      throw new Error('The backup did not reach the present. Nothing was changed.');
    }
    await deps.sleep(30_000);
  }
  return noted;
}

/** What would be written: what is there now against what the restore is to leave. */
function countChanges(entries: Entry[], objects: Record<'files' | 'pictures', FileChange[]>) {
  const counts: Counts = {};
  const count = (kind: string, what: 'added' | 'changed' | 'removed') => {
    (counts[kind] ??= { added: 0, changed: 0, removed: 0 })[what] += 1;
  };
  for (const { kind, key, now, target } of entries) {
    // A membership is counted once, by its side under the person.
    if (key.sk?.S?.startsWith('MEMBER#')) continue;
    if (!same(target, now)) count(kind, !now ? 'added' : !target ? 'removed' : 'changed');
  }
  for (const [what, changes] of Object.entries(objects)) {
    for (const { kind } of changes) {
      count(what, kind === 'add' ? 'added' : kind === 'remove' ? 'removed' : 'changed');
    }
  }
  return counts;
}

function showCounts(deps: Deps, counts: Counts): void {
  for (const kind of [...KINDS, 'files', 'pictures']) {
    const { added = 0, changed = 0, removed = 0 } = counts[kind] ?? {};
    deps.log(`  ${kind}: ${added} to add, ${changed} to change, ${removed} to remove`);
  }
}

async function restoreTo(deps: Deps, chosen: Date): Promise<void> {
  const started = deps.now();
  const thisMinute = Math.floor(started.getTime() / MINUTE) * MINUTE;
  if (chosen > started) throw new Error('That time is in the future. Nothing was changed.');
  if (thisMinute - chosen.getTime() > DAYS_BACK * DAY) {
    throw new Error(`That is more than ${DAYS_BACK} days ago. Nothing was changed.`);
  }
  const both = (time: Date) => `${stamp(time)} (your time: ${localTime(time, deps.timeZone)})`;

  const recovery = await bucketNamed(deps, 'hs-ssom-prod-recovery-');
  const filesBucket = await bucketNamed(deps, 'hs-ssom-prod-files-');
  // None until production has had the release that makes it.
  const sharedBucket = await findBucket(deps.s3, 'hs-ssom-prod-shared-');
  const { from } = await restorable(deps);
  if (chosen < from) {
    throw new Error(
      `The backup begins at ${both(from)}. A time before production's first release, or ` +
        'older than the backup keeps, cannot be restored. Nothing was changed.',
    );
  }
  deps.log(`Restoring to ${both(chosen)}.`);
  const noted = await waitForBackup(deps);

  const prefix = `exports/${nameStamp(noted)}`;
  deps.log('Exporting both tables, at the chosen time and as they are now. This takes minutes.');
  const [thenPeople, thenCourses, nowPeople, nowCourses] = await Promise.all([
    exported(deps, recovery, prefix, PEOPLE, chosen),
    exported(deps, recovery, prefix, COURSES, chosen),
    exported(deps, recovery, prefix, PEOPLE, noted),
    exported(deps, recovery, prefix, COURSES, noted),
  ]);

  const entries: Entry[] = [];
  for (const [table, then, now] of [
    [PEOPLE, thenPeople, nowPeople],
    [COURSES, thenCourses, nowCourses],
  ] as const) {
    for (const id of new Set([...then.keys(), ...now.keys()])) {
      const [was, is] = [then.get(id), now.get(id)];
      if (shortLived(was, is)) continue;
      const item = (was ?? is)!;
      entries.push({
        table,
        kind: kindOf(table, item),
        key: { pk: item.pk!, sk: item.sk! },
        then: was,
        now: is,
        target: was,
      });
    }
  }
  const namesPicture = entries.some(
    ({ kind, then, now }) => kind === 'people' && (then?.picture || now?.picture),
  );
  if (!sharedBucket && namesPicture) {
    throw new Error(
      'A record names a picture, but the bucket of shared content was not found. Check ' +
        'AWS_PROFILE. Nothing was changed.',
    );
  }
  const fileChanges = changesOf(await fileVersions(deps, filesBucket, 'files/'), chosen);
  const pictures = sharedBucket
    ? await fileVersions(deps, sharedBucket, PICTURES)
    : new Map<string, Version[]>();

  // What would change. Worked out again after the answers, because a "no" can leave someone
  // without a record.
  let toPictures: FileChange[] = [];
  const memberships = membershipsOf(entries);
  const settle = () => {
    leaveOutThoseWithNoRecord(entries);
    settleMemberships(entries, memberships);
    keepLinksPrivate(entries);
    dropMissingPictures(entries, pictures, chosen);
    toPictures = pictureChanges(entries, pictures, chosen);
  };
  settle();
  const counted = () => countChanges(entries, { files: fileChanges, pictures: toPictures });
  let counts = counted();
  deps.log('\nThe restore would make these changes:');
  showCounts(deps, counts);

  // Who would gain access. Being in a built class is access, as a role is.
  const gainsClass = (userId: string) => {
    const now = classesAt(memberships, userId, 'now');
    return classesAt(memberships, userId, 'then').some((one) => !now.includes(one));
  };
  const userOf = ({ key }: Entry) => (key.pk?.S ?? '').slice('PERSON#'.length);
  const gaining = entries.filter(
    (entry) =>
      entry.kind === 'people' &&
      entry.then &&
      (gainsAccess(entry.then, entry.now) || gainsClass(userOf(entry))),
  );
  let withheld = 0;
  if (gaining.length > 0) {
    deps.log(`\n${gaining.length} would get access back. Without your "yes" they get less.`);
  }
  for (const entry of gaining) {
    const then = entry.then!;
    const answer = await deps.ask(
      `${then.name?.S ?? then.email?.S} (${then.email?.S})\n` +
        `  then: ${describePerson(then, classesAt(memberships, userOf(entry), 'then'))}\n` +
        `  now:  ${describePerson(entry.now, classesAt(memberships, userOf(entry), 'now'))}\n` +
        'Give this back? (yes/no) ',
    );
    if (answer.trim() !== 'yes') {
      entry.target = lesser(then, entry.now);
      // The classes of now stay, as far as the roles that are left allow.
      const roles = rolesOf(entry.target);
      for (const { userId, person } of memberships) {
        if (userId !== userOf(entry)) continue;
        person.target = roles.includes(person.now?.as?.S ?? '') ? person.now : undefined;
      }
      withheld += 1;
    }
  }

  if (withheld > 0) {
    settle();
    // The number of administrators must match the records that are written.
    const total = entries.filter(
      ({ kind, target }) => kind === 'people' && administrator(target),
    ).length;
    const key = { pk: { S: 'COUNT#ADMIN' }, sk: { S: 'COUNT' } };
    let counter = entries.find((one) => one.table === PEOPLE && keyOf(one.key) === keyOf(key));
    if (!counter && total > 0) {
      counter = { table: PEOPLE, kind: 'other records', key };
      entries.push(counter);
    }
    if (counter) counter.target = { ...key, total: { N: String(total) } };

    counts = counted();
    deps.log('\nWith your answers, the restore makes these changes:');
    showCounts(deps, counts);
  }

  const writes = entries.filter(({ now, target }) => !same(now, target));
  const name = recordName(chosen);
  const known = await records(deps, recovery);
  // The way back is kept from the first run of a restore that has not ended.
  const open = known
    .map((one) => one.record)
    .filter((one) => !ended(one) && noted.getTime() - Date.parse(one.wayBack) <= DAYS_BACK * DAY)
    .map((one) => Date.parse(one.wayBack));
  const wayBack = new Date(Math.min(noted.getTime(), ...open));

  const toBuckets = [
    ...fileChanges.map((change) => ({ Bucket: filesBucket, ...change })),
    ...toPictures.map((change) => ({ Bucket: sharedBucket!, ...change })),
  ];
  const nothing = writes.length === 0 && toBuckets.length === 0 && gaining.length === 0;
  let record = known.find((one) => one.name === name)?.record;
  let meanwhile = 0;
  if (!nothing) {
    await confirmProduction(
      deps,
      `\nThis returns production to ${both(chosen)}. Nobody should use the site meanwhile.`,
    );
    record = {
      chosen: chosen.toISOString(),
      wayBack: wayBack.toISOString(),
      startedAt: started.toISOString(),
      changes: counts,
      withheld,
    };
    await save(deps, recovery, name, record);

    // Objects first, then the items that name them, and only then the marks of deletion.
    for (const { Bucket, key, then } of toBuckets) {
      if (!then) continue;
      const source = key.split('/').map(encodeURIComponent).join('/');
      await send(
        deps.s3,
        new CopyObjectCommand({
          Bucket,
          Key: key,
          CopySource: `${Bucket}/${source}?versionId=${encodeURIComponent(then.id)}`,
        }),
      );
    }
    // Items are written before any is deleted. The two sides of a membership go together.
    const single = writes.filter((one) => one.kind !== 'class memberships');
    const pairs = memberships
      .map(({ person, member }) => [person, member])
      .filter((sides) => sides.some((one) => writes.includes(one)));
    for (const entry of single.filter((one) => one.target)) {
      if (!(await apply(deps, entry))) meanwhile += 1;
    }
    // Both sides follow the one decision, so the first says whether a pair is put or deleted.
    const removed = (sides: Entry[]) => (sides[0]?.target ? 0 : 1);
    for (const sides of pairs.sort((a, b) => removed(a) - removed(b))) {
      if (!(await applyBoth(deps, sides))) meanwhile += 1;
    }
    for (const entry of single.filter((one) => !one.target)) {
      if (!(await apply(deps, entry))) meanwhile += 1;
    }
    for (const { Bucket, key, then } of toBuckets) {
      if (!then) await send(deps.s3, new DeleteObjectCommand({ Bucket, Key: key }));
    }
  }

  // Compare what is there with the chosen state.
  const different: Record<string, number> = {};
  for (const { table, kind, key, target } of entries) {
    if (!same(await currentItem(deps, table, key), target)) {
      different[kind] = (different[kind] ?? 0) + 1;
    }
  }
  const after = await fileVersions(deps, filesBucket, 'files/');
  const wrongFiles = changesOf(after, chosen).length;
  if (wrongFiles > 0) different.files = wrongFiles;
  const missing = [...namedFiles(entries)].filter((key) => !isThere(after.get(key))).length;
  if (sharedBucket) {
    const left = await fileVersions(deps, sharedBucket, PICTURES);
    // An object that should be there and is not counts too.
    const gone = [...namedPictures(entries)].filter((key) => !isThere(left.get(key))).length;
    const wrongPictures = pictureChanges(entries, left, chosen).length + gone;
    if (wrongPictures > 0) different.pictures = wrongPictures;
  }
  const lost = lostPictures(entries);
  const keptBack = keptPrivate(entries);

  const failed = meanwhile > 0 || Object.keys(different).length > 0;
  const seconds = Math.round((deps.now().getTime() - started.getTime()) / 1000);
  if (record && !record.finishedAt && !failed) {
    record = { ...record, finishedAt: deps.now().toISOString(), seconds };
    await save(deps, recovery, name, record);
  }

  if (!failed && withheld === 0 && missing === 0 && lost === 0 && keptBack === 0) {
    deps.log('\nMatches the chosen time.');
  } else {
    deps.log('\nDifferences from the chosen time:');
    for (const [kind, number] of Object.entries(different)) deps.log(`  ${kind}: ${number} differ`);
    if (meanwhile > 0) {
      deps.log(`  ${meanwhile} saved during the restore, and not overwritten`);
    }
    if (withheld > 0) deps.log(`  people with less access than they had then: ${withheld}`);
    if (missing > 0) deps.log(`  files that a course names and are missing: ${missing}`);
    if (lost > 0) deps.log(`  pictures that were not there then, taken off their record: ${lost}`);
    if (keptBack > 0) {
      deps.log(`  people whose links stay "Only you", though they were not then: ${keptBack}`);
    }
  }
  deps.log(`It took ${Math.round(seconds / 60)} minutes.`);

  if (record) {
    const last = new Date(Date.parse(record.wayBack) + DAYS_BACK * DAY);
    deps.log(
      `\nTo go back to how it was before: npm run restore -- prod ${stamp(new Date(record.wayBack))}\n` +
        `That works until ${both(last)}.\n` +
        'When you are content: npm run restore -- prod confirm',
    );
  }
  deps.log('\nNext: npm run people -- prod without-account, then: npm run people -- prod import');
}

export async function runRestore(args: string[], deps: Deps): Promise<void> {
  const command = parseCommand(args);
  checkKeyboard(deps);
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
  if (command.action === 'confirm') await confirmRestore(deps);
  else await restoreTo(deps, command.time);
}

async function main(): Promise<void> {
  // The sign-in comes from the AWS profile. The Region is production's.
  const region = 'us-east-2';
  const dynamo = new DynamoDBClient({ region });
  const s3 = new S3Client({ region });
  try {
    await runRestore(process.argv.slice(2), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      async ask(question) {
        const readline = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await readline.question(`\n${question}`);
        } finally {
          readline.close();
        }
      },
      log: (line) => console.log(line),
      now: () => new Date(),
      sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
      dynamo: dynamo as unknown as Sender,
      s3: s3 as unknown as Sender,
    });
  } catch (error) {
    console.error(`\n${(error as Error).message}`);
    process.exitCode = 1;
  } finally {
    dynamo.destroy();
    s3.destroy();
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
