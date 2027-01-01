// What the tables and the bucket of shared content hold about one person, and its deletion:
// places 4 to 10 of docs/specs/015-open-sign-up/contracts/deleting-a-person.md. Only the
// owner's command imports this, and no function does, so the site has no way to delete a
// person.
//
// The sign-in accounts are not the business of this file (scripts/person-accounts.ts).
import {
  DeleteCommand,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
  type QueryCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { createApprovedEmailsStore, normalizeEmail } from './approved-emails.ts';
import {
  createPeopleStore,
  key,
  MEMBERSHIP_PREFIX,
  permitKey,
  removals,
  reservationKey,
} from './people.ts';
import type { PictureObjects } from './person-pictures.ts';

/** How much there is of each kind. Items that expire by themselves count until they are gone. */
export interface Traces {
  records: number;
  history: number;
  /** Classes and semesters recorded as completed. An emptied list still counts as one. */
  completions: number;
  /** Their picture in the bucket of shared content, also one that no record names. */
  pictures: number;
  /** Their links to their pages on other sites, and who may see them. */
  profileLinks: number;
  /** The built classes they are in. Each is two items, counted once (spec 024). */
  classes: number;
  /** Support views that this person ran. */
  views: number;
  /** What remembers requests that they made. */
  requests: number;
  notes: number;
  /** The mark that reserves the address for an Amazon account. */
  reservations: number;
  /** Permits to sign up, while sign-up was closed. */
  permits: number;
  /** Requests to connect Amazon. */
  links: number;
  /** The address on the list from before approval. */
  listed: number;
}

/** One person to delete. */
export interface Target {
  userId: string;
  /** Whether a record with this ID was shown to the owner. Only such a record is deleted. */
  record: boolean;
}

export interface PersonDeletionOptions {
  client: DynamoDBDocumentClient;
  peopleTable: string;
  notesTable: string;
  approvedEmailsTable: string;
  /**
   * Undefined only where the environment has no bucket of shared content yet. A deletion
   * then stops for anyone whose record names a picture: a missing bucket must never look
   * like "no picture".
   */
  pictures: PictureObjects | undefined;
  now?: () => Date;
}

type Item = Record<string, unknown>;

export function createPersonDeletion(options: PersonDeletionOptions) {
  const { client, peopleTable, notesTable, approvedEmailsTable, pictures } = options;
  const now = options.now;
  const people = createPeopleStore({ client, tableName: peopleTable, ...(now ? { now } : {}) });
  const approved = createApprovedEmailsStore({ client, tableName: approvedEmailsTable });

  async function all(input: QueryCommandInput): Promise<Item[]> {
    const items: Item[] = [];
    let from: Item | undefined;
    do {
      const page = await client.send(new QueryCommand({ ...input, ExclusiveStartKey: from }));
      items.push(...(page.Items ?? []));
      from = page.LastEvaluatedKey;
    } while (from);
    return items;
  }

  const partition = (TableName: string, name: string, value: string) =>
    all({
      TableName,
      KeyConditionExpression: '#key = :value',
      ExpressionAttributeNames: { '#key': name },
      ExpressionAttributeValues: { ':value': value },
      ConsistentRead: true,
    });

  /** A person's own items, apart from the record itself. */
  async function own(userId: string) {
    const [person, requests, notes] = await Promise.all([
      partition(peopleTable, 'pk', key(userId).pk),
      partition(peopleTable, 'pk', `IDEM#${userId}`),
      // Notes and what remembers them share the person's partition of the notes table.
      partition(notesTable, 'userId', userId),
    ]);
    return { person: person.filter((item) => item.sk !== 'PROFILE'), requests, notes };
  }

  /**
   * What is kept under the address rather than under an ID. It goes with these people only
   * if it cannot be someone else's.
   */
  async function ofAddress(userIds: string[], email: string) {
    const address = normalizeEmail(email);
    const others = (await people.allByEmail(address)).filter(
      (one) => !userIds.includes(one.userId),
    );

    const { Item: mark } = await client.send(
      new GetCommand({
        TableName: peopleTable,
        Key: reservationKey(address),
        ConsistentRead: true,
      }),
    );
    const holder = mark ? String(mark.userId) : undefined;
    const reservation =
      holder !== undefined && (userIds.includes(holder) || !(await people.get(holder)))
        ? holder
        : undefined;
    if (others.length > 0) return { address, reservation, permit: false, links: [], listed: false };

    const [{ Item: permit }, indexed, listed] = await Promise.all([
      client.send(
        new GetCommand({ TableName: peopleTable, Key: permitKey(address), ConsistentRead: true }),
      ),
      all({
        TableName: peopleTable,
        IndexName: 'byEmail',
        KeyConditionExpression: 'email = :email',
        ExpressionAttributeValues: { ':email': address },
      }),
      approved.isApproved(address),
    ]);
    const links = indexed.filter((item) => item.sk === 'LINK');
    return { address, reservation, permit: permit !== undefined, links, listed };
  }

  const remove = (TableName: string, Key: Item) =>
    client.send(new DeleteCommand({ TableName, Key }));

  /** Stops, before anything is changed, when a picture could not be removed. */
  async function requireBucket(userIds: string[]): Promise<void> {
    if (pictures) return;
    for (const userId of userIds) {
      const { Item } = await client.send(
        new GetCommand({ TableName: peopleTable, Key: key(userId), ConsistentRead: true }),
      );
      if (Item?.picture !== undefined) {
        throw new Error(
          'A record names a picture, but the bucket of shared content was not found, so ' +
            'nothing of this person was changed. Check AWS_PROFILE.',
        );
      }
    }
  }

  /** Deletes a record only while it is as the closing left it: refused, with no role. */
  async function removeRecord(userId: string): Promise<void> {
    const read = async () =>
      (
        await client.send(
          new GetCommand({ TableName: peopleTable, Key: key(userId), ConsistentRead: true }),
        )
      ).Item;
    const item = await read();
    if (!item) return;
    const changed = () =>
      new Error('A record changed meanwhile and was not deleted. Run this again.');
    if (item.status !== 'suspended' || (item.roles as string[]).length > 0) throw changed();
    try {
      await client.send(
        new DeleteCommand({
          TableName: peopleTable,
          Key: key(userId),
          ConditionExpression: '#version = :seen',
          ExpressionAttributeNames: { '#version': 'version' },
          ExpressionAttributeValues: { ':seen': item.version },
        }),
      );
    } catch (error) {
      if ((error as Error).name !== 'ConditionalCheckFailedException') throw error;
      if (await read()) throw changed();
    }
  }

  return {
    /** Changes nothing. Also the last look, which should find nothing. */
    async look(userIds: string[], email: string): Promise<Traces> {
      await requireBucket(userIds);
      const byAddress = await ofAddress(userIds, email);
      const traces: Traces = {
        records: 0,
        history: 0,
        completions: 0,
        pictures: 0,
        profileLinks: 0,
        classes: 0,
        views: 0,
        requests: 0,
        notes: 0,
        reservations: byAddress.reservation === undefined ? 0 : 1,
        permits: byAddress.permit ? 1 : 0,
        links: byAddress.links.length,
        listed: byAddress.listed ? 1 : 0,
      };
      for (const userId of userIds) {
        if (await people.get(userId)) traces.records += 1;
        // Asked of the bucket itself, so that a picture with no record is found too.
        if (await pictures?.has(userId)) traces.pictures += 1;
        const { person, requests, notes } = await own(userId);
        const views = person.filter((item) => item.sk === 'SESSION').length;
        traces.views += views;
        const completions = person.filter((item) => item.sk === 'COMPLETIONS');
        for (const item of completions) {
          traces.completions += Math.max(1, (item.completions as unknown[]).length);
        }
        const profileLinks = person.filter((item) => item.sk === 'LINKS').length;
        traces.profileLinks += profileLinks;
        const classes = person.filter(isClass).length;
        traces.classes += classes;
        traces.history += person.length - views - completions.length - profileLinks - classes;
        traces.requests += requests.length + notes.filter(isRequest).length;
        traces.notes += notes.filter((item) => !isRequest(item)).length;
      }
      return traces;
    },

    /**
     * Step 1: the record is suspended and loses its roles and classes, so the person is
     * refused from now on. Refuses staff, on the same read as the write.
     */
    async close(userId: string): Promise<void> {
      await requireBucket([userId]);
      await people.retire(userId, 'owner', { refuseStaff: true });
    },

    /**
     * Steps 3 and 4: everything that leads from the record goes first, and the record last,
     * so that a run that stopped is finished by running it again.
     */
    async erase(targets: Target[], email: string): Promise<void> {
      const userIds = targets.map((one) => one.userId);
      await requireBucket(userIds);
      const { address, reservation, permit, links, listed } = await ofAddress(userIds, email);

      if (reservation !== undefined) {
        try {
          await client.send(
            new DeleteCommand({
              TableName: peopleTable,
              Key: reservationKey(address),
              // Another account could have taken the address since it was read.
              ConditionExpression: 'userId = :holder',
              ExpressionAttributeValues: { ':holder': reservation },
            }),
          );
        } catch (error) {
          if ((error as Error).name !== 'ConditionalCheckFailedException') throw error;
        }
      }
      if (permit) await remove(peopleTable, permitKey(address));
      for (const { pk, sk } of links) await remove(peopleTable, { pk, sk });
      if (listed) await approved.remove(address);

      for (const userId of userIds) {
        const { person, requests, notes } = await own(userId);
        // Before the record, which leads to the rest if a run stops.
        await pictures?.remove(userId);
        for (const { sk } of notes) await remove(notesTable, { userId, sk });
        // Both sides of each class together, so that neither is ever left without the other.
        for (const { sk } of person.filter(isClass)) {
          const offeringId = String(sk).slice(MEMBERSHIP_PREFIX.length);
          await client.send(
            new TransactWriteCommand({
              TransactItems: removals(peopleTable, userId, offeringId) as NonNullable<
                ConstructorParameters<typeof TransactWriteCommand>[0]['TransactItems']
              >,
            }),
          );
        }
        const rest = person.filter((item) => !isClass(item));
        for (const { pk, sk } of [...requests, ...rest]) await remove(peopleTable, { pk, sk });
      }
      for (const { userId, record } of targets) if (record) await removeRecord(userId);
    },
  };
}

const isRequest = (item: Item) => String(item.sk).startsWith('IDEM#');
const isClass = (item: Item) => String(item.sk).startsWith(MEMBERSHIP_PREFIX);
