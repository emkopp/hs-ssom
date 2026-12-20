// Stands in for a DynamoDB table, in memory, so that the real course service can run in the
// browser tests. It knows only the four commands and three conditions that the course store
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
interface Put {
  Item?: Item | undefined;
  ConditionExpression?: string | undefined;
  ExpressionAttributeValues?: Item | undefined;
}

const keyOf = (item: Item | undefined) => `${String(item?.pk)}|${String(item?.sk)}`;

export function createMemoryTable() {
  const items = new Map<string, Item>();

  function allowed(put: Put): boolean {
    const held = items.get(keyOf(put.Item));
    const values = put.ExpressionAttributeValues ?? {};
    switch (put.ConditionExpression) {
      case undefined:
        return true;
      case 'attribute_not_exists(pk)':
        return !held;
      case '#version = :previous':
        return held?.version === values[':previous'];
      case 'attribute_not_exists(pk) OR expiresAt <= :now':
        return !held || Number(held.expiresAt) <= Number(values[':now']);
      default:
        throw new Error(`Unknown condition: ${put.ConditionExpression}`);
    }
  }
  // Copied, so that nothing outside can change what is stored.
  const store = (put: Put) => items.set(keyOf(put.Item), structuredClone(put.Item ?? {}));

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
      if (!writes.every((write) => !write.Put || allowed(write.Put))) {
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
