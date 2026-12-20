// Stands in for a DynamoDB table, in memory, so that the real course service can run in the
// browser tests. It knows only the four commands and four conditions that the course store
// uses, and fails on anything else. The store itself is tested against DynamoDB Local.
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';

type Item = Record<string, unknown>;
interface Write {
  Item?: Item | undefined;
  /** For a deletion, in place of the item. */
  Key?: Item | undefined;
  ConditionExpression?: string | undefined;
  ExpressionAttributeValues?: Item | undefined;
}

const keyOf = (item: Item | undefined) => `${String(item?.pk)}|${String(item?.sk)}`;

export function createMemoryTable() {
  const items = new Map<string, Item>();

  function allowed(write: Write): boolean {
    const held = items.get(keyOf(write.Item ?? write.Key));
    const values = write.ExpressionAttributeValues ?? {};
    switch (write.ConditionExpression) {
      case undefined:
        return true;
      case 'attribute_exists(pk)':
        return held !== undefined;
      case 'attribute_not_exists(pk)':
        return !held;
      case '#version = :previous':
        return held?.version === values[':previous'];
      case 'attribute_not_exists(pk) OR expiresAt <= :now':
        return !held || Number(held.expiresAt) <= Number(values[':now']);
      default:
        throw new Error(`Unknown condition: ${write.ConditionExpression}`);
    }
  }
  // Copied, so that nothing outside can change what is stored.
  const store = (put: Write) => items.set(keyOf(put.Item), structuredClone(put.Item ?? {}));

  async function send(command: unknown): Promise<unknown> {
    if (command instanceof GetCommand) {
      const item = items.get(keyOf(command.input.Key));
      return { Item: item && structuredClone(item) };
    }
    if (command instanceof PutCommand) {
      if (!allowed(command.input)) throw new Error('A condition was not met.');
      store(command.input);
      return {};
    }
    if (command instanceof DeleteCommand) {
      items.delete(keyOf(command.input.Key));
      return {};
    }
    if (command instanceof TransactWriteCommand) {
      const writes = command.input.TransactItems ?? [];
      if (!writes.every((write) => allowed(write.Put ?? write.Delete ?? {}))) {
        throw new TransactionCanceledException({ message: 'Refused.', $metadata: {} });
      }
      for (const write of writes) {
        if (write.Put) store(write.Put);
        else if (write.Delete) items.delete(keyOf(write.Delete.Key));
        else throw new Error('Unknown write.');
      }
      return {};
    }
    throw new Error('Unknown command.');
  }

  return {
    client: { send } as unknown as DynamoDBDocumentClient,
    put: (item: Item) => void store({ Item: item }),
    clear: () => items.clear(),
  };
}
