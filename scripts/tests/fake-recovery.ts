// A stand-in for the part of DynamoDB and S3 that "npm run restore" uses. Nothing here reaches
// AWS. The unit tests keep the tables in memory; the integration tests keep them in DynamoDB
// Local and give this their own "backend". Exports and file versions are always made up here,
// because DynamoDB Local has neither.
import { gunzipSync, gzipSync } from 'node:zlib';
import type { AttributeValue } from '@aws-sdk/client-dynamodb';

export type Item = Record<string, AttributeValue>;
export type TableName = 'hs-ssom-prod-people' | 'hs-ssom-prod-courses';
export const TABLES: TableName[] = ['hs-ssom-prod-people', 'hs-ssom-prod-courses'];
export const RECOVERY = 'hs-ssom-prod-recovery-made-up';
export const FILES = 'hs-ssom-prod-files-made-up';
export const SHARED = 'hs-ssom-prod-shared-made-up';

export interface Condition {
  ConditionExpression?: string | undefined;
  ExpressionAttributeNames?: Record<string, string> | undefined;
  ExpressionAttributeValues?: Record<string, AttributeValue> | undefined;
}

export interface Backend {
  /** Every item as it is now. Test code only: the restore itself never scans. */
  all(table: TableName): Promise<Item[]>;
  get(table: TableName, key: Item): Promise<Item | undefined>;
  /** Throws an error named ConditionalCheckFailedException when the condition fails. */
  put(table: TableName, item: Item, condition: Condition): Promise<void>;
  delete(table: TableName, key: Item, condition: Condition): Promise<void>;
  /** Every write or none. Throws an error named TransactionCanceledException when refused. */
  transact(writes: TransactWrite[]): Promise<void>;
}

export type TransactWrite = Condition & { TableName: TableName } & (
    { Item: Item; Key?: undefined } | { Key: Item; Item?: undefined }
  );

const keyOf = (key: Item) => JSON.stringify([key.pk?.S, key.sk?.S]);
const same = (one: unknown, other: unknown): boolean => {
  if (one === other) return true;
  if (typeof one !== 'object' || typeof other !== 'object' || !one || !other) return false;
  const names = Object.keys(one);
  if (names.length !== Object.keys(other).length) return false;
  return names.every((name) =>
    same((one as Record<string, unknown>)[name], (other as Record<string, unknown>)[name]),
  );
};

export function memoryBackend(): Backend & { set(table: TableName, items: Item[]): void } {
  const tables = new Map<TableName, Map<string, Item>>(TABLES.map((name) => [name, new Map()]));
  const of = (table: TableName) => tables.get(table)!;
  const check = (found: Item | undefined, condition: Condition) => {
    const {
      ConditionExpression = '',
      ExpressionAttributeNames = {},
      ExpressionAttributeValues = {},
    } = condition;
    const holds = ConditionExpression.startsWith('attribute_not_exists')
      ? !found
      : Object.entries(ExpressionAttributeNames).every(([name, attribute]) =>
          same(found?.[attribute], ExpressionAttributeValues[`:${name.slice(1)}`]),
        );
    if (!holds) {
      throw Object.assign(new Error('refused'), { name: 'ConditionalCheckFailedException' });
    }
  };
  return {
    set(table, items) {
      tables.set(table, new Map(items.map((item) => [keyOf(item), structuredClone(item)])));
    },
    all: async (table) => structuredClone([...of(table).values()]),
    get: async (table, key) => structuredClone(of(table).get(keyOf(key))),
    async put(table, item, condition) {
      check(of(table).get(keyOf(item)), condition);
      of(table).set(keyOf(item), structuredClone(item));
    },
    async delete(table, key, condition) {
      check(of(table).get(keyOf(key)), condition);
      of(table).delete(keyOf(key));
    },
    async transact(writes) {
      try {
        for (const write of writes) {
          check(of(write.TableName).get(keyOf(write.Item ?? write.Key!)), write);
        }
      } catch {
        throw Object.assign(new Error('refused'), { name: 'TransactionCanceledException' });
      }
      for (const write of writes) {
        if (write.Item) of(write.TableName).set(keyOf(write.Item), structuredClone(write.Item));
        else of(write.TableName).delete(keyOf(write.Key!));
      }
    },
  };
}

interface Version {
  id: string;
  at: Date;
  /** Undefined for a delete marker. */
  body?: string | undefined;
}

/** An export holds binary values as text. */
const toExport = (value: unknown): unknown =>
  value instanceof Uint8Array
    ? Buffer.from(value).toString('base64')
    : Array.isArray(value)
      ? value.map(toExport)
      : typeof value === 'object' && value
        ? Object.fromEntries(Object.entries(value).map(([name, one]) => [name, toExport(one)]))
        : value;

export function fakeCloud(backend: Backend, start = new Date('2027-01-20T12:00:30Z')) {
  let clock = start.getTime();
  let ids = 0;
  const files = new Map<string, Version[]>();
  const objects = new Map<string, Buffer>();
  const exports = new Map<string, string>();
  /** What the tables held at a past time, by that time. */
  const past = new Map<number, Partial<Record<TableName, Item[]>>>();
  const sent: { name: string; input: Record<string, unknown> }[] = [];
  const earliest = { at: new Date(start.getTime() - 40 * 24 * 60 * 60 * 1000) };
  /** A test sets this to false for the time before production has the bucket. */
  const shared = { there: true };
  /** Runs before a command; a test uses it to stop the restore or to save meanwhile. */
  const hooks: { before?: (name: string, input: Record<string, unknown>) => Promise<void> } = {};

  const newest = (key: string) => files.get(key)?.[0];
  const addVersion = (key: string, body: string | undefined, at = new Date(clock)) =>
    files.set(key, [{ id: `v${(ids += 1)}`, at, body }, ...(files.get(key) ?? [])]);
  const notFound = () => Object.assign(new Error('missing'), { name: 'NoSuchKey' });

  async function answer(name: string, input: Record<string, never>): Promise<unknown> {
    const table = String(input.TableName) as TableName;
    switch (name) {
      case 'ListBuckets':
        return {
          Buckets: [RECOVERY, FILES, ...(shared.there ? [SHARED] : [])]
            .filter((bucket) => bucket.startsWith(String(input.Prefix ?? '')))
            .map((Name) => ({ Name })),
        };
      case 'DescribeTable':
        return { Table: { TableArn: `arn:fake:table/${table}` } };
      case 'DescribeContinuousBackups':
        return {
          ContinuousBackupsDescription: {
            PointInTimeRecoveryDescription: {
              EarliestRestorableDateTime: earliest.at,
              // AWS keeps about five minutes behind.
              LatestRestorableDateTime: new Date(clock - 5 * 60 * 1000),
            },
          },
        };
      case 'ExportTableToPointInTime': {
        const of = String(input.TableArn).split('/').pop() as TableName;
        const time = input.ExportTime as unknown as Date;
        if (time.getTime() > clock - 5 * 60 * 1000) throw new Error('not yet restorable');
        const items = past.get(time.getTime())?.[of] ?? (await backend.all(of));
        const id = `${String((ids += 1)).padStart(8, '0')}-export`;
        const at = `${String(input.S3Prefix)}/AWSDynamoDB/${id}`;
        const data = `${at}/data/part.json.gz`;
        const lines = items.map((Item) => JSON.stringify({ Item: toExport(Item) })).join('\n');
        objects.set(data, gzipSync(lines));
        objects.set(
          `${at}/manifest-files.json`,
          Buffer.from(`${JSON.stringify({ dataFileS3Key: data })}\n`),
        );
        objects.set(
          `${at}/manifest-summary.json`,
          Buffer.from(JSON.stringify({ manifestFilesS3Key: `${at}/manifest-files.json` })),
        );
        exports.set(id, `${at}/manifest-summary.json`);
        return { ExportDescription: { ExportArn: id, ExportStatus: 'IN_PROGRESS' } };
      }
      case 'DescribeExport':
        return {
          ExportDescription: {
            ExportArn: input.ExportArn,
            ExportStatus: 'COMPLETED',
            ExportManifest: exports.get(String(input.ExportArn)),
          },
        };
      case 'GetItem':
        return { Item: await backend.get(table, input.Key as unknown as Item) };
      case 'PutItem':
        await backend.put(table, input.Item as unknown as Item, input);
        return {};
      case 'DeleteItem':
        await backend.delete(table, input.Key as unknown as Item, input);
        return {};
      case 'TransactWriteItems': {
        const items = input.TransactItems as unknown as Record<string, TransactWrite>[];
        await backend.transact(items.map((one) => (one.Put ?? one.Delete)!));
        return {};
      }
      case 'ListObjectVersions': {
        // Two keys a page, so that paging is exercised.
        const keys = [...files.keys()]
          .filter((key) => key.startsWith(String(input.Prefix ?? '')))
          .sort()
          .filter((key) => !input.KeyMarker || key > String(input.KeyMarker));
        const page = keys.slice(0, 2);
        const all = page.flatMap((key) =>
          files.get(key)!.map((one, index) => ({
            Key: key,
            VersionId: one.id,
            IsLatest: index === 0,
            LastModified: one.at,
            ...(one.body === undefined
              ? {}
              : { ETag: `"${one.body}"`, Size: one.body.length, Body: true }),
          })),
        );
        return {
          Versions: all.filter((one) => 'Body' in one),
          DeleteMarkers: all.filter((one) => !('Body' in one)),
          IsTruncated: keys.length > page.length,
          NextKeyMarker: keys.length > page.length ? page.at(-1) : undefined,
        };
      }
      case 'CopyObject': {
        const [path = '', version = ''] = String(input.CopySource).split('?versionId=');
        const from = decodeURIComponent(path.slice(path.indexOf('/') + 1));
        const found = files.get(from)?.find((one) => one.id === version);
        if (!found || found.body === undefined) throw notFound();
        clock += 1000;
        addVersion(String(input.Key), found.body);
        return {};
      }
      case 'ListObjectsV2':
        return {
          Contents: [...objects.keys()]
            .filter((key) => key.startsWith(String(input.Prefix ?? '')))
            .sort()
            .map((Key) => ({ Key })),
          IsTruncated: false,
        };
      case 'GetObject': {
        const body = objects.get(String(input.Key));
        if (!body) throw notFound();
        return { Body: { transformToByteArray: async () => new Uint8Array(body) } };
      }
      case 'PutObject':
        objects.set(String(input.Key), Buffer.from(String(input.Body)));
        return {};
      case 'DeleteObject':
        if (input.Bucket === FILES || input.Bucket === SHARED) {
          clock += 1000;
          addVersion(String(input.Key), undefined);
        } else objects.delete(String(input.Key));
        return {};
      default:
        throw new Error(`The fake has no ${name}.`);
    }
  }

  const sender = {
    async send(command: unknown): Promise<never> {
      const { constructor, input } = command as {
        constructor: { name: string };
        input: Record<string, never>;
      };
      const name = constructor.name.replace(/Command$/, '');
      await hooks.before?.(name, input);
      sent.push({ name, input });
      return (await answer(name, input)) as never;
    },
  };

  return {
    sender,
    sent,
    hooks,
    earliest,
    shared,
    objects,
    now: () => new Date(clock),
    wait: async (milliseconds: number) => void (clock += milliseconds),
    advance: (milliseconds: number) => void (clock += milliseconds),
    /** Remembers what the tables hold, as they were at `time`. */
    async capture(time: Date) {
      const held: Partial<Record<TableName, Item[]>> = {};
      for (const table of TABLES) held[table] = await backend.all(table);
      past.set(time.getTime(), held);
    },
    remember(time: Date, table: TableName, items: Item[]) {
      past.set(time.getTime(), { ...past.get(time.getTime()), [table]: structuredClone(items) });
    },
    addFile: (key: string, body: string, at: Date) => void addVersion(key, body, at),
    removeFile: (key: string, at: Date) => void addVersion(key, undefined, at),
    /** The content of a file now, or nothing when it is not there. */
    file: (key: string) => newest(key)?.body,
    versions: (key: string) => files.get(key)?.length ?? 0,
    /** What the recovery bucket holds under a prefix. */
    held: (prefix: string) =>
      [...objects]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, body]) => ({
          key,
          text: key.endsWith('.gz') ? gunzipSync(body).toString() : body.toString(),
        })),
  };
}
