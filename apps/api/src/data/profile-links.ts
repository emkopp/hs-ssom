// A person's links to their pages: an item of their own beside their record
// (docs/specs/023-account-and-navigation, plan-parts-2-and-3.md D1 to D7).
//
// A change here never touches the record, its version, or the history, so that staff cannot
// tell that something private changed. Only an administrator's removal writes history.
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import type { LinkService, ProfileLinks } from '@hs-ssom/shared';
import {
  changedMeanwhile,
  noSuchPerson,
  tableTools,
  type Item,
  type PeopleStoreOptions,
} from './people.ts';

export interface KeptLinks {
  links: ProfileLinks;
  /** Only the person sees them. */
  private: boolean;
  /** 0 while no link has ever been saved. */
  version: number;
}

export interface LinkStore {
  get(userId: string): Promise<KeptLinks>;
  /** Replaces the links. "private" and "version" are what the page showed. */
  save(userId: string, shown: KeptLinks, idempotencyKey: string): Promise<KeptLinks>;
  setPrivate(userId: string, value: boolean, idempotencyKey: string): Promise<KeptLinks>;
  /** Removing what is not there counts as done. */
  removeOwn(userId: string, service: LinkService, idempotencyKey: string): Promise<void>;
  /** Refused in the same way when there is no such link and when it is private. */
  removeByAdmin(input: {
    actorId: string;
    userId: string;
    service: LinkService;
    idempotencyKey: string;
  }): Promise<void>;
}

/** How often a change that must work is tried when links are saved at the same moment. */
const TRIES = 3;

export const linksKey = (userId: string) => ({ pk: `PERSON#${userId}`, sk: 'LINKS' });

/** Private until the person says otherwise. */
const NONE: KeptLinks = { links: {}, private: true, version: 0 };

const toKept = (item: Item | undefined): KeptLinks =>
  item
    ? {
        links: item.links as ProfileLinks,
        private: item.private !== false,
        version: Number(item.version),
      }
    : NONE;

const sameLinks = (one: ProfileLinks, other: ProfileLinks) => {
  const entries = (links: ProfileLinks) => JSON.stringify(Object.entries(links).sort());
  return entries(one) === entries(other);
};

const without = (links: ProfileLinks, service: LinkService): ProfileLinks => {
  const rest = { ...links };
  delete rest[service];
  return rest;
};

export function createLinkStore(options: PeopleStoreOptions): LinkStore {
  const { client, tableName: TableName } = options;
  const { read, alreadyDone, fingerprintOf, rememberRequest, changeRecord, transact } =
    tableTools(options);

  async function readItem(userId: string): Promise<Item | undefined> {
    const { Item } = await client.send(
      new GetCommand({ TableName, Key: linksKey(userId), ConsistentRead: true }),
    );
    return Item;
  }

  const get = async (userId: string) => toKept(await readItem(userId));

  /** The write of the item, which must still be as it was read. */
  const write = (userId: string, before: Item | undefined, next: KeptLinks) => ({
    TableName,
    Item: { ...linksKey(userId), ...next },
    ...(before
      ? {
          ConditionExpression: '#version = :version AND #private = :private',
          ExpressionAttributeNames: { '#version': 'version', '#private': 'private' },
          ExpressionAttributeValues: {
            ':version': before.version,
            ':private': before.private,
          },
        }
      : { ConditionExpression: 'attribute_not_exists(pk)' }),
  });

  /**
   * A change of the person's own that works whatever the page showed. "change" gives the new
   * item, or nothing when all is already so.
   */
  async function always(
    userId: string,
    idempotencyKey: string,
    fingerprint: string,
    change: (kept: KeptLinks) => KeptLinks | undefined,
  ): Promise<KeptLinks> {
    for (let attempt = 0; attempt < TRIES; attempt += 1) {
      if (await alreadyDone(userId, idempotencyKey, fingerprint)) return get(userId);
      const item = await readItem(userId);
      const next = change(toKept(item));
      if (!next) return toKept(item);
      const written = await transact([
        write(userId, item, next),
        rememberRequest(userId, idempotencyKey, fingerprint),
      ]);
      if (written) return next;
    }
    throw changedMeanwhile();
  }

  return {
    get,

    async save(userId, shown, idempotencyKey) {
      const fingerprint = fingerprintOf(userId, 'links', shown);
      if (await alreadyDone(userId, idempotencyKey, fingerprint)) return get(userId);
      const item = await readItem(userId);
      const kept = toKept(item);
      if (kept.version !== shown.version || kept.private !== shown.private) {
        throw changedMeanwhile();
      }
      if (sameLinks(kept.links, shown.links)) return kept;
      const next = { links: shown.links, private: kept.private, version: kept.version + 1 };
      const written = await transact([
        write(userId, item, next),
        rememberRequest(userId, idempotencyKey, fingerprint),
      ]);
      if (written) return next;
      // The same request may have been sent twice at once.
      if (await alreadyDone(userId, idempotencyKey, fingerprint)) return get(userId);
      throw changedMeanwhile();
    },

    setPrivate(userId, value, idempotencyKey) {
      return always(
        userId,
        idempotencyKey,
        fingerprintOf(userId, 'links-private', value),
        // The version stays: the page has seen no new links.
        (kept) => (kept.private === value ? undefined : { ...kept, private: value }),
      );
    },

    async removeOwn(userId, service, idempotencyKey) {
      await always(userId, idempotencyKey, fingerprintOf(userId, 'link-remove', service), (kept) =>
        kept.links[service] === undefined
          ? undefined
          : { ...kept, links: without(kept.links, service), version: kept.version + 1 },
      );
    },

    async removeByAdmin({ actorId, userId, service, idempotencyKey }) {
      const fingerprint = fingerprintOf(userId, 'admin-link-remove', service);
      const repeated = () => alreadyDone(actorId, idempotencyKey, fingerprint);
      for (let attempt = 0; attempt < TRIES; attempt += 1) {
        if (await repeated()) return;
        const person = await read(userId);
        if (!person) throw noSuchPerson();
        const item = await readItem(userId);
        const kept = toKept(item);
        // One answer for both, so that it tells nothing about private links.
        if (kept.private || kept.links[service] === undefined) throw changedMeanwhile();
        const written = await transact([
          write(userId, item, {
            ...kept,
            links: without(kept.links, service),
            version: kept.version + 1,
          }),
          changeRecord(person, person, actorId, 'link-remove'),
          rememberRequest(actorId, idempotencyKey, fingerprint),
        ]);
        if (written) return;
      }
      throw changedMeanwhile();
    },
  };
}
