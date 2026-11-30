// The list of email addresses allowed to sign up (data-model.md "approved-emails"). The
// pre sign-up function checks it, and the owner manages it with "npm run emails".
//
// Addresses are stored and compared trimmed and lower-cased. Both users of this module go
// through normalizeEmail, so they cannot disagree about whether an address is listed.
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  ScanCommand,
  type DynamoDBDocumentClient,
  type ScanCommandOutput,
} from '@aws-sdk/lib-dynamodb';

export interface ApprovedEmail {
  email: string;
  addedAt: string;
}

export interface ApprovedEmailsStore {
  isApproved(email: string): Promise<boolean>;
  /** Returns the entry as stored. */
  add(email: string): Promise<ApprovedEmail>;
  /** Returns false when the address was not on the list. */
  remove(email: string): Promise<boolean>;
  /** Sorted by address. For the owner's command only: it reads the whole table. */
  list(): Promise<ApprovedEmail[]>;
}

export interface ApprovedEmailsStoreOptions {
  client: DynamoDBDocumentClient;
  tableName: string;
  now?: () => Date;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function requiredEmail(email: string): string {
  const normalized = normalizeEmail(email);
  if (normalized === '') throw new Error('An email address is required.');
  return normalized;
}

export function createApprovedEmailsStore(
  options: ApprovedEmailsStoreOptions,
): ApprovedEmailsStore {
  const { client, tableName } = options;
  const now = options.now ?? (() => new Date());

  return {
    async isApproved(email) {
      const normalized = normalizeEmail(email);
      if (normalized === '') return false;
      const { Item } = await client.send(
        new GetCommand({
          TableName: tableName,
          Key: { email: normalized },
          // So a change by the owner takes effect at once.
          ConsistentRead: true,
        }),
      );
      return Item !== undefined;
    },

    async add(email) {
      const entry = { email: requiredEmail(email), addedAt: now().toISOString() };
      await client.send(new PutCommand({ TableName: tableName, Item: entry }));
      return entry;
    },

    async remove(email) {
      const { Attributes } = await client.send(
        new DeleteCommand({
          TableName: tableName,
          Key: { email: requiredEmail(email) },
          // Returns the deleted item, if there was one.
          ReturnValues: 'ALL_OLD',
        }),
      );
      return Attributes !== undefined;
    },

    async list() {
      const entries: ApprovedEmail[] = [];
      let startKey: ScanCommandOutput['LastEvaluatedKey'];
      // A Scan reads every item. That suits a short list reviewed by hand, and must never
      // be part of handling a request (constitution IV.5).
      do {
        const page: ScanCommandOutput = await client.send(
          new ScanCommand({
            TableName: tableName,
            ConsistentRead: true,
            ...(startKey ? { ExclusiveStartKey: startKey } : {}),
          }),
        );
        for (const item of page.Items ?? []) {
          entries.push({ email: String(item.email), addedAt: String(item.addedAt) });
        }
        startKey = page.LastEvaluatedKey;
      } while (startKey);
      return entries.sort((a, b) => (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
    },
  };
}
