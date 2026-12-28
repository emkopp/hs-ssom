// What the analytics job asks of DynamoDB and the Glue Data Catalog
// (docs/specs/009-daily-analytics-exports). Kept behind two small interfaces, so the job's rules
// are tested with stand-ins and these adapters are tested against a stand-in client.
import {
  DescribeExportCommand,
  ExportConflictException,
  ExportTableToPointInTimeCommand,
  ListExportsCommand,
  type DynamoDBClient,
  type ExportDescription,
} from '@aws-sdk/client-dynamodb';
import {
  AlreadyExistsException,
  BatchDeletePartitionCommand,
  CreatePartitionCommand,
  GetPartitionsCommand,
  GetTableCommand,
  UpdatePartitionCommand,
  type GlueClient,
} from '@aws-sdk/client-glue';

/** The copied tables (FR-001). Notes and approved emails are never copied (FR-002). */
export const COPIED_TABLES = ['people', 'courses'] as const;
export type CopiedTable = (typeof COPIED_TABLES)[number];

export type ExportStatus = 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

export interface FoundExport {
  status: ExportStatus;
  /** Where the export's data files are, such as s3://bucket/exports/people/<day>/.../data/ */
  dataLocation: string;
  startedAt: Date;
}

export interface Exports {
  /** Asks for a full export of the table into exports/<table>/<day>. */
  request(table: CopiedTable, day: string): Promise<'requested' | 'already-requested'>;
  /** The table's recent exports into that day's folder, newest first. */
  find(table: CopiedTable, day: string): Promise<FoundExport[]>;
}

export interface Catalog {
  /** Makes the day's partition point at this location, creating it if needed. */
  publish(table: CopiedTable, day: string, location: string): Promise<'created' | 'updated'>;
  /** Removes partitions whose day is before "day". Returns how many were removed. */
  removeBefore(table: CopiedTable, day: string): Promise<number>;
}

export const exportPrefix = (table: CopiedTable, day: string) => `exports/${table}/${day}`;

/** The same table and day always give the same token, so a retried request is one export. */
export const clientToken = (table: CopiedTable, day: string) => `${table}-${day}`;

/** The catalog table for a copied table. Must match infra/modules/analytics. */
export const catalogTable = (table: CopiedTable) => `${table}_items`;

// ListExports returns at most 25 a page, newest first (export IDs start with the time).
// A day's export is among the newest, so one page is enough.
const EXPORTS_TO_LOOK_AT = 25;

export interface ExportSettings {
  client: Pick<DynamoDBClient, 'send'>;
  bucket: string;
  tableArns: Record<CopiedTable, string>;
}

export function createAwsExports({ client, bucket, tableArns }: ExportSettings): Exports {
  return {
    async request(table, day) {
      try {
        await client.send(
          new ExportTableToPointInTimeCommand({
            TableArn: tableArns[table],
            S3Bucket: bucket,
            S3Prefix: exportPrefix(table, day),
            S3SseAlgorithm: 'AES256',
            ExportFormat: 'DYNAMODB_JSON',
            ExportType: 'FULL_EXPORT',
            ClientToken: clientToken(table, day),
          }),
        );
        return 'requested';
      } catch (error) {
        // The same token with different settings, or an export already writing there.
        if (error instanceof ExportConflictException) return 'already-requested';
        throw error;
      }
    },

    async find(table, day) {
      const listed = await client.send(
        new ListExportsCommand({ TableArn: tableArns[table], MaxResults: EXPORTS_TO_LOOK_AT }),
      );
      const arns = (listed.ExportSummaries ?? []).flatMap((one) =>
        one.ExportArn ? [one.ExportArn] : [],
      );
      const described = await Promise.all(
        arns.map(async (arn) => {
          const reply = await client.send(new DescribeExportCommand({ ExportArn: arn }));
          return reply.ExportDescription;
        }),
      );
      return described
        .filter((one): one is ExportDescription => one?.S3Prefix === exportPrefix(table, day))
        .flatMap((one) => {
          const found = toFound(one, bucket);
          return found ? [found] : [];
        })
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
    },
  };
}

function toFound(description: ExportDescription, bucket: string): FoundExport | undefined {
  const status = description.ExportStatus;
  // An export ARN ends in "/export/<export ID>". Its files are under
  // <prefix>/AWSDynamoDB/<export ID>/, with the items in "data/".
  const exportId = description.ExportArn?.split('/export/')[1];
  if (!status || !exportId || !description.S3Prefix || !description.StartTime) return undefined;
  return {
    status,
    dataLocation: `s3://${bucket}/${description.S3Prefix}/AWSDynamoDB/${exportId}/data/`,
    startedAt: description.StartTime,
  };
}

export interface CatalogSettings {
  client: Pick<GlueClient, 'send'>;
  database: string;
}

// BatchDeletePartition takes at most 25 partitions a call.
const DELETE_BATCH = 25;

export function createAwsCatalog({ client, database }: CatalogSettings): Catalog {
  return {
    async publish(table, day, location) {
      // A partition needs the table's whole file description, with its own location.
      const { Table } = await client.send(
        new GetTableCommand({ DatabaseName: database, Name: catalogTable(table) }),
      );
      const partition = {
        Values: [day],
        StorageDescriptor: { ...Table?.StorageDescriptor, Location: location },
      };
      try {
        await client.send(
          new CreatePartitionCommand({
            DatabaseName: database,
            TableName: catalogTable(table),
            PartitionInput: partition,
          }),
        );
        return 'created';
      } catch (error) {
        if (!(error instanceof AlreadyExistsException)) throw error;
        await client.send(
          new UpdatePartitionCommand({
            DatabaseName: database,
            TableName: catalogTable(table),
            PartitionValueList: [day],
            PartitionInput: partition,
          }),
        );
        return 'updated';
      }
    },

    async removeBefore(table, day) {
      const old: string[] = [];
      let NextToken: string | undefined;
      do {
        const page = await client.send(
          new GetPartitionsCommand({
            DatabaseName: database,
            TableName: catalogTable(table),
            // "day" is the partition key; dates as YYYY-MM-DD sort as text.
            Expression: `day < '${day}'`,
            NextToken,
          }),
        );
        for (const partition of page.Partitions ?? []) {
          const value = partition.Values?.[0];
          if (value !== undefined) old.push(value);
        }
        NextToken = page.NextToken;
      } while (NextToken);

      for (let start = 0; start < old.length; start += DELETE_BATCH) {
        const batch = old.slice(start, start + DELETE_BATCH);
        const reply = await client.send(
          new BatchDeletePartitionCommand({
            DatabaseName: database,
            TableName: catalogTable(table),
            PartitionsToDelete: batch.map((value) => ({ Values: [value] })),
          }),
        );
        if ((reply.Errors ?? []).length > 0) {
          throw new Error('Some old partitions could not be removed.');
        }
      }
      return old.length;
    },
  };
}
