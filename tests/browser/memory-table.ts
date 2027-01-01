// Stands in for a DynamoDB table, in memory, so that the real service can run in the
// browser tests. It knows only the commands, conditions, and queries that those tests need, and
// fails on anything else. The stores themselves are tested against DynamoDB Local.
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

  /** The entry's mark of a delete (docs/specs/013-class-cleanup/data-model.md). */
  const markOf = (held: Item | undefined) => held?.deleting as Item | undefined;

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
      case '#version = :version AND #private = :private':
        return held?.version === values[':version'] && held?.private === values[':private'];
      case 'attribute_not_exists(pk) OR expiresAt <= :now':
        return !held || Number(held.expiresAt) <= Number(values[':now']);
      case 'attribute_not_exists(deleting)':
        return !markOf(held);
      case 'retired = :yes AND #name = :name AND attribute_not_exists(deleting)':
        return held?.retired === true && held.name === values[':name'] && !markOf(held);
      case 'deleting.requestKey = :key AND deleting.#at = :at AND attribute_not_exists(deleting.checked)':
        return (
          markOf(held)?.requestKey === values[':key'] &&
          markOf(held)?.at === values[':at'] &&
          !markOf(held)?.checked
        );
      case 'attribute_exists(deleting.checked)':
        return markOf(held)?.checked !== undefined;
      // Built classes and their values (docs/specs/024-class-builder).
      case '#version = :previous AND attribute_not_exists(deleting)':
        return held?.version === values[':previous'] && !markOf(held);
      case '#version = :version AND attribute_not_exists(deleting)':
        return held?.version === values[':version'] && !markOf(held);
      case '#name = :name AND retired = :retired AND #order = :order AND attribute_not_exists(deleting)':
      case '#name = :name AND retired = :retired AND attribute_not_exists(#order) AND attribute_not_exists(deleting)':
        return (
          held?.name === values[':name'] &&
          held?.retired === values[':retired'] &&
          held?.order === values[':order'] &&
          !markOf(held)
        );
      case 'closed = :yes AND #version = :version AND attribute_not_exists(deleting)':
        return held?.closed === true && held.version === values[':version'] && !markOf(held);
      case 'deleting.requestKey = :key AND deleting.#at = :at':
        return markOf(held)?.requestKey === values[':key'] && markOf(held)?.at === values[':at'];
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
      if (!allowed(command.input)) {
        throw new ConditionalCheckFailedException({ message: 'Refused.', $metadata: {} });
      }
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
    if (command instanceof QueryCommand) {
      const {
        KeyConditionExpression: asked,
        FilterExpression: filter,
        ExpressionAttributeValues: values = {},
      } = command.input;
      if (filter !== undefined && filter !== 'contains(#roles, :role)') {
        throw new Error(`Unknown filter: ${filter}`);
      }
      const found = [...items.values()].filter((item) => {
        if (asked === 'pk = :pk') return item.pk === values[':pk'];
        // The history of one person.
        if (asked === 'pk = :pk AND begins_with(sk, :prefix)') {
          return item.pk === values[':pk'] && String(item.sk).startsWith(String(values[':prefix']));
        }
        if (asked === '#status = :status') {
          const held = item.roles as unknown[] | undefined;
          return item.status === values[':status'] && (!filter || held?.includes(values[':role']));
        }
        throw new Error(`Unknown query: ${asked}`);
      });
      // Newest first, when asked so.
      if (command.input.ScanIndexForward === false) {
        found.sort((a, b) => String(b.sk).localeCompare(String(a.sk)));
      }
      return { Items: structuredClone(found) };
    }
    throw new Error('Unknown command.');
  }

  return {
    client: { send } as unknown as DynamoDBDocumentClient,
    put: (item: Item) => void store({ Item: item }),
    clear: () => items.clear(),
  };
}
