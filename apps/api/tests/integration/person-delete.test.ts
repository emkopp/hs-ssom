// Deleting everything the tables hold about one person, against DynamoDB Local
// (docs/specs/015-open-sign-up/contracts/deleting-a-person.md, places 4 to 9).
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Role } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApprovedEmailsStore } from '../../src/data/approved-emails.ts';
import { createNotesStore } from '../../src/data/notes.ts';
import {
  createPeopleStore,
  key,
  memberKey,
  membershipKey,
  reservationKey,
} from '../../src/data/people.ts';
import { createPersonDeletion, type Target, type Traces } from '../../src/data/person-delete.ts';
import { createLinkStore } from '../../src/data/profile-links.ts';

const RUN = randomUUID();
const PEOPLE = `hs-ssom-test-people-${RUN}`;
const NOTES = `hs-ssom-test-notes-${RUN}`;
const APPROVED = `hs-ssom-test-approved-${RUN}`;
const ENDPOINT = 'http://127.0.0.1:8000';

// A local endpoint and made-up credentials: these tests cannot reach AWS.
const raw = new DynamoDBClient({
  endpoint: ENDPOINT,
  region: 'us-east-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});
const client = DynamoDBDocumentClient.from(raw);

beforeAll(async () => {
  const modulePath = '../../../../scripts/local-tables.ts';
  const { localTables } = (await import(/* @vite-ignore */ modulePath)) as {
    localTables: CreateTableCommandInput[];
  };
  for (const [local, TableName] of [
    ['hs-ssom-local-people', PEOPLE],
    ['hs-ssom-local-notes', NOTES],
    ['hs-ssom-local-approved-emails', APPROVED],
  ] as const) {
    const table = localTables.find((one) => one.TableName === local);
    await raw.send(new CreateTableCommand({ ...table!, TableName }));
    await waitUntilTableExists({ client: raw, maxWaitTime: 30 }, { TableName });
  }
});
afterAll(async () => {
  for (const TableName of [PEOPLE, NOTES, APPROVED]) {
    await raw.send(new DeleteTableCommand({ TableName }));
  }
  raw.destroy();
});

const store = createPeopleStore({ client, tableName: PEOPLE });
const notes = createNotesStore({ client, tableName: NOTES });
const listed = createApprovedEmailsStore({ client, tableName: APPROVED });
const tables = { peopleTable: PEOPLE, notesTable: NOTES, approvedEmailsTable: APPROVED };
/** The bucket of shared content, in memory: who has an object there. */
const pictured = new Set<string>();
const pictures = {
  has: async (userId: string) => pictured.has(userId),
  remove: async (userId: string) => void pictured.delete(userId),
};
const deletion = createPersonDeletion({ client, ...tables, pictures });

const NOTHING: Traces = {
  records: 0,
  history: 0,
  completions: 0,
  pictures: 0,
  profileLinks: 0,
  classes: 0,
  views: 0,
  requests: 0,
  notes: 0,
  reservations: 0,
  permits: 0,
  links: 0,
  listed: 0,
};

const CLASS = randomUUID();
const YEAR = randomUUID();

/** The class and year level that completions are recorded for. */
beforeAll(async () => {
  for (const [kind, id] of [
    ['class', CLASS],
    ['year', YEAR],
  ] as const) {
    await store.saveEntry({
      kind,
      id,
      name: 'Made up',
      retired: false,
      actorId: 'admin-1',
      idempotencyKey: randomUUID(),
    });
  }
});

const newAddress = () => `person.${randomUUID()}@example.com`;

/** Someone with something in every place of the tables. */
async function everywhere(email: string, roles: Role[] = ['support']): Promise<string> {
  const userId = randomUUID();
  // The record with its history and the mark on the address.
  await store.joinWithProvider({ userId, email, name: 'Ada' });
  await store.decide({
    actorId: 'admin-1',
    userId,
    version: 1,
    decision: 'approve',
    role: roles[0]!,
    idempotencyKey: randomUUID(),
  });
  // A request of their own, and a support view that they run.
  await store.setName(userId, 'Ada Lovelace', randomUUID());
  await store.startSession({ supportId: userId, target: { role: 'guest' }, idempotencyKey: 'k' });
  await store.endSession(userId);
  await store.startSession({ supportId: userId, target: { role: 'student' }, idempotencyKey: 'l' });
  // The person is no longer staff, as the deletion needs.
  const version = (await store.get(userId))!.version;
  await store.changeRoles({
    actorId: 'admin-1',
    userId,
    version,
    roles: ['guest'],
    idempotencyKey: randomUUID(),
  });
  // Two completions, recorded by an administrator.
  for (const semester of ['Fall 2026', 'Spring 2027']) {
    await store.addCompletion({
      actorId: 'admin-1',
      userId,
      version: (await store.get(userId))!.version,
      classId: CLASS,
      yearId: YEAR,
      date: '2026-12-01',
      semester,
      idempotencyKey: randomUUID(),
    });
  }
  await notes.create(userId, { idempotencyKey: randomUUID(), text: 'A note' });
  await store.allowSignUp(email);
  await store.startLink({
    providerUserId: 'provider-id',
    providerUsername: 'Provider_provider-id',
    email,
  });
  await listed.add(email);
  // Two classes, each as its two items.
  await inClass(userId);
  await inClass(userId);
  // A picture, as the record names it, and links.
  await namePicture(userId);
  pictured.add(userId);
  await client.send(
    new PutCommand({
      TableName: PEOPLE,
      Item: { pk: `PERSON#${userId}`, sk: 'LINKS', links: {}, private: true, version: 1 },
    }),
  );
  return userId;
}

/** Puts the person in a class, as the site writes it: two items. */
async function inClass(userId: string): Promise<string> {
  const offeringId = randomUUID();
  for (const key of [membershipKey(userId, offeringId), memberKey(offeringId, userId)]) {
    await client.send(new PutCommand({ TableName: PEOPLE, Item: { ...key, as: 'student' } }));
  }
  return offeringId;
}

/** Says on the record that there is a picture, as saving one will. */
async function namePicture(userId: string) {
  await client.send(
    new UpdateCommand({
      TableName: PEOPLE,
      Key: key(userId),
      UpdateExpression: 'SET picture = :at',
      ExpressionAttributeValues: { ':at': '2027-01-01T00:00:00.000Z' },
    }),
  );
}

/** Every item of the three tables, as text. */
async function everything(): Promise<string[]> {
  const found: string[] = [];
  for (const TableName of [PEOPLE, NOTES, APPROVED]) {
    const { Items = [] } = await client.send(new ScanCommand({ TableName, ConsistentRead: true }));
    found.push(...Items.map((item) => `${TableName} ${JSON.stringify(item)}`));
  }
  return found.sort();
}

/** The items that name the person or their address. */
const about = async (userId: string, email: string) =>
  (await everything()).filter((item) => item.includes(userId) || item.includes(email));

/** As the command does it, without the sign-in accounts. */
async function remove(targets: Target[], email: string, using = deletion): Promise<void> {
  for (const { userId, record } of targets) if (record) await using.close(userId);
  await using.erase(targets, email);
}

const target = (userId: string): Target => ({ userId, record: true });

describe('deleting a person', () => {
  it('finds each place, and leaves every one empty', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    expect(await deletion.look([userId], email)).toEqual({
      records: 1,
      history: expect.any(Number),
      completions: 2,
      pictures: 1,
      profileLinks: 1,
      classes: 2,
      views: 1,
      requests: expect.any(Number),
      notes: 1,
      reservations: 1,
      permits: 1,
      links: 1,
      listed: 1,
    });
    const before = await deletion.look([userId], email);
    expect(before.history).toBeGreaterThanOrEqual(5);
    // Their name change and two views in "people", and the note's in "notes".
    expect(before.requests).toBe(4);

    await remove([target(userId)], email);
    expect(await deletion.look([userId], email)).toEqual(NOTHING);
    // Their own ID and address are nowhere, whatever a new look would know to ask for.
    const left = await about(userId, email);
    expect(left.filter((item) => item.includes(email))).toEqual([]);
    expect(left.filter((item) => item.includes(`PERSON#${userId}`))).toEqual([]);
    expect(await store.allByEmail(email)).toEqual([]);
    expect(await store.reservedBy(email)).toBeUndefined();
    expect(await store.permitValid(email)).toBe(false);
  });

  it('deletes both sides of each class together, wherever it stopped', async () => {
    const email = newAddress();
    for (const stopAt of [0, 1, 2]) {
      const userId = randomUUID();
      await store.createIfAbsent({ userId, email: newAddress() });
      const classes = [await inClass(userId), await inClass(userId)];
      let writes = 0;
      const stopping = createPersonDeletion({
        client: {
          send: async (command: never) => {
            if ((command as object).constructor.name === 'TransactWriteCommand') {
              if (writes++ === stopAt) throw new Error('stopped');
            }
            return client.send(command);
          },
        } as unknown as typeof client,
        ...tables,
        pictures,
      });
      const run = stopping.erase([{ userId, record: false }], email);
      if (stopAt < 2) await expect(run).rejects.toThrow('stopped');
      else await run;

      // Never one side alone.
      const left = await everything();
      for (const offeringId of classes) {
        const sides = [membershipKey(userId, offeringId), memberKey(offeringId, userId)].filter(
          ({ pk, sk }) => left.some((item) => item.includes(pk) && item.includes(`"${sk}"`)),
        );
        expect([0, 2]).toContain(sides.length);
      }
      await deletion.erase([{ userId, record: false }], email);
      expect((await deletion.look([userId], email)).classes).toBe(0);
      expect(await about(userId, 'no address')).toEqual(
        expect.arrayContaining([expect.stringContaining('PROFILE')]),
      );
    }
  });

  it('finishes when it is run again, wherever it stopped', async () => {
    let stoppedAt = 0;
    for (let writes = 0; ; writes += 1) {
      const email = newAddress();
      const userId = await everywhere(email);
      let left = writes;
      const stopping = createPersonDeletion({
        client: {
          send: async (command: never) => {
            const name = (command as object).constructor.name;
            if (/^(Put|Delete|TransactWrite)Command$/.test(name) && left-- === 0) {
              throw new Error('stopped');
            }
            return client.send(command);
          },
        } as unknown as typeof client,
        ...tables,
        pictures,
      });
      try {
        await remove([target(userId)], email, stopping);
        break;
      } catch (error) {
        expect((error as Error).message).toBe('stopped');
        stoppedAt = writes + 1;
      }
      // The record is the last to go, so it still leads to the rest.
      expect(await store.get(userId)).toBeDefined();
      await remove([target(userId)], email);
      expect(await deletion.look([userId], email), `stopped at write ${writes}`).toEqual(NOTHING);
    }
    // One closing, and at least one delete for each place.
    expect(stoppedAt).toBeGreaterThan(10);
    // Longer than the usual 5 seconds: it runs a whole deletion for every write it makes.
  }, 30_000);

  // A closed record may still turn "private" off (docs/specs/023-account-and-navigation). A
  // request that reads the record before it goes, and writes after its items were read,
  // makes the links item again. The last look finds it.
  it('finds links that the privacy box made while it ran', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    await deletion.close(userId);
    const links = createLinkStore({ client, tableName: PEOPLE });
    let pressed = false;
    const racing = {
      send: async (command: unknown) => {
        const isRecord =
          command instanceof DeleteCommand &&
          command.input.Key?.sk === 'PROFILE' &&
          command.input.TableName === PEOPLE;
        if (isRecord && !pressed) {
          pressed = true;
          await links.setPrivate(userId, false, randomUUID());
        }
        return client.send(command as never);
      },
    } as unknown as DynamoDBDocumentClient;
    const slow = createPersonDeletion({ client: racing, ...tables, pictures });

    await slow.erase([target(userId)], email);
    expect(pressed).toBe(true);
    expect(await deletion.look([userId], email)).toEqual({
      ...NOTHING,
      profileLinks: 1,
      requests: 1,
    });
  });

  it('keeps another person, their mark, and other people histories', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    const otherAddress = newAddress();
    const other = await everywhere(otherAddress);
    // Someone else's history that says this person acted.
    await client.send(
      new PutCommand({
        TableName: PEOPLE,
        Item: { pk: `PERSON#${other}`, sk: 'CHANGE#2026#x', actor: userId, action: 'roles' },
      }),
    );
    const others = await about(other, otherAddress);

    await remove([target(userId)], email);
    expect(await about(other, otherAddress)).toEqual(others);
    expect(await store.reservedBy(otherAddress)).toBe(other);
  });

  it('keeps what is under the address when another record has it', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    // The same address, on the record of an account that is not part of this deletion.
    const other = randomUUID();
    await store.createIfAbsent({ userId: other, email });

    await remove([target(userId)], email);
    expect(await store.get(userId)).toBeUndefined();
    expect(await store.get(other)).toBeDefined();
    expect(await store.permitValid(email)).toBe(true);
    expect(await listed.isApproved(email)).toBe(true);
    expect(await deletion.look([userId], email)).toEqual(NOTHING);
    // The mark named the person who is gone, so it went.
    expect(await store.reservedBy(email)).toBeUndefined();
  });

  it('keeps a mark of someone else, and removes one that leads to no record', async () => {
    const email = newAddress();
    const holder = randomUUID();
    await store.joinWithProvider({ userId: holder, email });
    await deletion.erase([{ userId: randomUUID(), record: false }], email);
    expect(await store.reservedBy(email)).toBe(holder);

    const stray = newAddress();
    await client.send(
      new PutCommand({
        TableName: PEOPLE,
        Item: { ...reservationKey(stray), userId: 'gone' },
      }),
    );
    expect((await deletion.look([], stray)).reservations).toBe(1);
    await deletion.erase([], stray);
    expect(await store.reservedBy(stray)).toBeUndefined();
  });

  it('refuses staff, and changes nothing', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    await store.changeRoles({
      actorId: 'admin-1',
      userId,
      version: (await store.get(userId))!.version,
      roles: ['support'],
      idempotencyKey: randomUUID(),
    });
    const before = await about(userId, email);
    await expect(remove([target(userId)], email)).rejects.toThrow('take the role away');
    expect(await about(userId, email)).toEqual(before);
  });

  it('does not delete a record that changed meanwhile', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    await deletion.close(userId);
    // An administrator lets the person in again before the record is deleted.
    await store.changeStatus({
      actorId: 'admin-1',
      userId,
      version: (await store.get(userId))!.version,
      status: 'approved',
      idempotencyKey: randomUUID(),
    });
    await expect(deletion.erase([target(userId)], email)).rejects.toThrow('changed meanwhile');
    expect(await store.get(userId)).toMatchObject({ status: 'approved' });
  });

  it('counts a list of completions that was emptied, which is still something left', async () => {
    const email = newAddress();
    const userId = randomUUID();
    await client.send(
      new PutCommand({
        TableName: PEOPLE,
        Item: { pk: `PERSON#${userId}`, sk: 'COMPLETIONS', completions: [] },
      }),
    );
    expect(await deletion.look([userId], email)).toEqual({ ...NOTHING, completions: 1 });
    await deletion.erase([{ userId, record: false }], email);
    expect(await deletion.look([userId], email)).toEqual(NOTHING);
  });

  it('removes completions that have no record, and counts them by themselves', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    await client.send(new DeleteCommand({ TableName: PEOPLE, Key: key(userId) }));
    const found = await deletion.look([userId], email);
    expect(found).toMatchObject({ records: 0, completions: 2 });
    await deletion.erase([{ userId, record: false }], email);
    expect(await deletion.look([userId], email)).toEqual(NOTHING);
  });

  it('removes a picture that has no record, and one that no record names', async () => {
    const email = newAddress();
    const gone = randomUUID();
    pictured.add(gone);
    expect(await deletion.look([gone], email)).toEqual({ ...NOTHING, pictures: 1 });
    await deletion.erase([{ userId: gone, record: false }], email);
    expect(pictured.has(gone)).toBe(false);

    // A save that stopped after writing the object.
    const userId = randomUUID();
    await store.createIfAbsent({ userId, email, status: 'waiting' });
    pictured.add(userId);
    expect(await deletion.look([userId], email)).toMatchObject({ records: 1, pictures: 1 });
    await remove([target(userId)], email);
    expect(await deletion.look([userId], email)).toEqual(NOTHING);
  });

  it('removes the picture before the record, which leads to it', async () => {
    const email = newAddress();
    const userId = await everywhere(email);
    const failing = createPersonDeletion({
      client,
      ...tables,
      pictures: {
        has: pictures.has,
        remove: async () => {
          throw new Error('the bucket refused');
        },
      },
    });
    await expect(remove([target(userId)], email, failing)).rejects.toThrow('refused');
    expect(await store.get(userId)).toBeDefined();
  });

  describe('where there is no bucket yet', () => {
    const without = createPersonDeletion({ client, ...tables, pictures: undefined });

    it('goes on for someone whose record names no picture', async () => {
      const email = newAddress();
      const userId = randomUUID();
      await store.createIfAbsent({ userId, email, status: 'waiting' });
      expect(await without.look([userId], email)).toEqual({ ...NOTHING, records: 1 });
      await remove([target(userId)], email, without);
      expect(await store.get(userId)).toBeUndefined();
    });

    it('stops for a record that names one, and changes nothing', async () => {
      const email = newAddress();
      const userId = await everywhere(email);
      const before = await about(userId, email);
      const stopped = /names a picture.*nothing of this person was changed/;
      await expect(without.look([userId], email)).rejects.toThrow(stopped);
      await expect(without.close(userId)).rejects.toThrow(stopped);
      await expect(without.erase([target(userId)], email)).rejects.toThrow(stopped);
      expect(await about(userId, email)).toEqual(before);
    });
  });

  it('does not delete a record that was not shown', async () => {
    const email = newAddress();
    const userId = randomUUID();
    await store.createIfAbsent({ userId, email, status: 'waiting' });
    await deletion.close(userId);
    await deletion.erase([{ userId, record: false }], email);
    expect(await store.get(userId)).toBeDefined();
  });
});
