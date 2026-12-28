// Creates the tables in DynamoDB Local. Keys match docs/specs/001-walking-skeleton/data-model.md.
// Run: node scripts/local-tables.ts   (after: docker compose up -d)
//
// This script must never create anything in AWS (constitution II.6), so it only accepts an
// endpoint on this machine and uses made-up credentials.
import {
  CreateTableCommand,
  DynamoDBClient,
  ResourceInUseException,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import { pathToFileURL } from 'node:url';

const DEFAULT_ENDPOINT = 'http://127.0.0.1:8000';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** An index that holds the whole item. */
function index(IndexName: string, hash: string, range?: string) {
  return {
    IndexName,
    KeySchema: [
      { AttributeName: hash, KeyType: 'HASH' as const },
      ...(range ? [{ AttributeName: range, KeyType: 'RANGE' as const }] : []),
    ],
    Projection: { ProjectionType: 'ALL' as const },
  };
}

export const localTables: CreateTableCommandInput[] = [
  {
    TableName: 'hs-ssom-local-notes',
    AttributeDefinitions: [
      { AttributeName: 'userId', AttributeType: 'S' },
      { AttributeName: 'sk', AttributeType: 'S' },
    ],
    KeySchema: [
      { AttributeName: 'userId', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
  },
  {
    TableName: 'hs-ssom-local-approved-emails',
    AttributeDefinitions: [{ AttributeName: 'email', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'email', KeyType: 'HASH' }],
    BillingMode: 'PAY_PER_REQUEST',
  },
  // docs/specs/004-roles-and-admin/data-model.md
  {
    TableName: 'hs-ssom-local-people',
    AttributeDefinitions: ['pk', 'sk', 'queue', 'queuedAt', 'status', 'nameKey', 'email'].map(
      (AttributeName) => ({ AttributeName, AttributeType: 'S' as const }),
    ),
    KeySchema: [
      { AttributeName: 'pk', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ],
    // A "global secondary index" is a second way to query the same items.
    GlobalSecondaryIndexes: [
      index('byQueue', 'queue', 'queuedAt'),
      index('byStatus', 'status', 'nameKey'),
      index('byEmail', 'email'),
    ],
    BillingMode: 'PAY_PER_REQUEST',
  },
  // docs/specs/005-course-management/data-model.md
  {
    TableName: 'hs-ssom-local-courses',
    AttributeDefinitions: [
      { AttributeName: 'pk', AttributeType: 'S' },
      { AttributeName: 'sk', AttributeType: 'S' },
    ],
    KeySchema: [
      { AttributeName: 'pk', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
  },
];

export function assertLocalEndpoint(endpoint: string): void {
  const { hostname } = new URL(endpoint);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`Refusing "${hostname}": only a local DynamoDB endpoint is allowed.`);
  }
}

export async function createLocalTables(endpoint: string = DEFAULT_ENDPOINT): Promise<void> {
  assertLocalEndpoint(endpoint);
  const client = new DynamoDBClient({
    endpoint,
    region: 'us-east-2',
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  try {
    for (const table of localTables) {
      try {
        await client.send(new CreateTableCommand(table));
      } catch (error) {
        // Already created by an earlier run.
        if (!(error instanceof ResourceInUseException)) throw error;
      }
      await waitUntilTableExists({ client, maxWaitTime: 30 }, { TableName: table.TableName });
      console.log(`ready: ${table.TableName}`);
    }
  } finally {
    client.destroy();
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await createLocalTables(process.env.DYNAMODB_ENDPOINT);
}
