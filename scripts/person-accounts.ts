// The sign-in accounts of one person, for the owner's command that deletes them
// (docs/specs/015-open-sign-up/contracts/deleting-a-person.md, places 1 to 3). Imported by
// scripts/people.ts, and does nothing by itself.
//
// Nothing here writes an address or a name anywhere.
import {
  AdminDisableProviderForUserCommand,
  ListUsersCommand,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { accountFrom, createCognitoAccounts, type Account } from '../apps/api/src/data/accounts.ts';
import { normalizeEmail } from '../apps/api/src/data/approved-emails.ts';

export type { Account as SignInAccount };

/** A user pool's accounts, as the deletion needs them. */
export interface PersonAccounts {
  /** Every account. The list can be some moments behind. */
  list(): Promise<Account[]>;
  /** One account by its username, or a password account by its address. */
  get(username: string): Promise<Account | undefined>;
  /** Whether any account has this lasting ID. */
  hasId(userId: string): Promise<boolean>;
  /** Removes the connection between an account and Amazon. */
  disconnect(identity: Account['identities'][number]): Promise<void>;
  delete(username: string): Promise<void>;
}

const gone = (error: unknown) => (error as Error).name === 'UserNotFoundException';

export function createPersonAccounts(
  client: CognitoIdentityProviderClient,
  UserPoolId: string,
): PersonAccounts {
  // Only "get" and "delete" are used, which need no app client.
  const accounts = createCognitoAccounts({ client, userPoolId: UserPoolId, clientId: '' });
  return {
    async list() {
      const all: Account[] = [];
      let PaginationToken: string | undefined;
      // One request at a time: Cognito allows 30 of these a second for the whole project.
      do {
        const page = await client.send(
          new ListUsersCommand({ UserPoolId, Limit: 60, PaginationToken }),
        );
        for (const user of page.Users ?? []) {
          all.push(accountFrom(user.Username, user.UserStatus, user.Attributes));
        }
        PaginationToken = page.PaginationToken;
      } while (PaginationToken);
      return all;
    },
    get: (username) => accounts.get(username),
    async hasId(userId) {
      // The ID goes inside quotes in the filter, so it must not be able to end them.
      const quoted = userId.replace(/["\\]/g, '\\$&');
      const { Users = [] } = await client.send(
        new ListUsersCommand({ UserPoolId, Filter: `sub = "${quoted}"`, Limit: 1 }),
      );
      return Users.length > 0;
    },
    async disconnect({ provider, userId }) {
      try {
        await client.send(
          new AdminDisableProviderForUserCommand({
            UserPoolId,
            User: {
              ProviderName: provider,
              // What Cognito asks for when the provider is not one of the owner's own.
              ProviderAttributeName: 'Cognito_Subject',
              ProviderAttributeValue: userId,
            },
          }),
        );
      } catch (error) {
        if (!gone(error)) throw error;
      }
    },
    async delete(username) {
      try {
        await accounts.delete(username);
      } catch (error) {
        if (!gone(error)) throw error;
      }
    },
  };
}

export type AccountKind = 'password' | 'Amazon' | 'password and Amazon' | 'unfinished';

export function kindOfAccount(account: Account): AccountKind {
  if (account.status === 'external') return 'Amazon';
  if (account.status === 'unconfirmed') return 'unfinished';
  return account.identities.length > 0 ? 'password and Amazon' : 'password';
}

export interface Chosen {
  /** The person's accounts. */
  belong: Account[];
  /** Accounts of others that show the address from Amazon. Never deleted. */
  others: Account[];
}

/**
 * Which accounts are one person's. An address that Amazon gave is not proof, so an account
 * belongs only if its own address or its record has the address, or if it is an Amazon
 * account that has no record at all.
 *
 * "recordIds" are the IDs of the records that have the address. Every account is asked for
 * by itself before anything is decided, because the list can be behind.
 */
export async function chooseAccounts(
  accounts: PersonAccounts,
  email: string,
  recordIds: readonly string[],
  hasRecord: (userId: string) => Promise<boolean>,
): Promise<Chosen> {
  const address = normalizeEmail(email);
  const is = (other: string | undefined) =>
    other !== undefined && normalizeEmail(other) === address;
  const own = (one: Account) =>
    (one.status !== 'external' && is(one.email)) || recordIds.includes(one.userId);

  const listed = await accounts.list();
  // A password account that was just made may not be in the list yet.
  const byAddress = await accounts.get(address);
  if (byAddress && !listed.some((one) => one.username === byAddress.username)) {
    listed.push(byAddress);
  }

  const now = async (some: Account[]) =>
    (await Promise.all(some.map((one) => accounts.get(one.username)))).filter(
      (one): one is Account => one !== undefined,
    );
  const candidates = await now(listed.filter((one) => own(one) || is(one.providerEmail)));

  const belong: Account[] = [];
  const others: Account[] = [];
  for (const one of candidates) {
    if (own(one) || (one.status === 'external' && !(await hasRecord(one.userId)))) {
      belong.push(one);
    } else others.push(one);
  }

  // An Amazon account left beside an account that it is also connected to.
  const connected = belong.flatMap((one) => one.identities);
  const beside = listed.filter(
    (one) =>
      one.status === 'external' &&
      !candidates.some((other) => other.username === one.username) &&
      one.identities.some((identity) =>
        connected.some(
          (other) => other.provider === identity.provider && other.userId === identity.userId,
        ),
      ),
  );
  for (const one of await now(beside)) {
    if (!(await hasRecord(one.userId))) belong.push(one);
  }
  return { belong, others };
}

/**
 * Deletes the Amazon accounts that stand by themselves, then disconnects and deletes the
 * others: one that is left beside a connected account is found only through the connection.
 * What is gone already counts as done.
 */
export async function removeAccounts(accounts: PersonAccounts, chosen: Account[]): Promise<void> {
  const amazon = chosen.filter((one) => one.status === 'external');
  const others = chosen.filter((one) => one.status !== 'external');
  for (const one of amazon) await accounts.delete(one.username);
  for (const one of others) {
    for (const identity of one.identities) await accounts.disconnect(identity);
  }
  for (const one of others) await accounts.delete(one.username);
}
