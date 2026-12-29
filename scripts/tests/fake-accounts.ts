// A stand-in for a user pool's accounts, for the tests of the owner's deletion commands.
import type { PersonAccounts, SignInAccount } from '../person-accounts.ts';

export function fakeAccounts(start: SignInAccount[]) {
  const there = new Map(start.map((one) => [one.username, structuredClone(one)]));
  /** Every change, in order. */
  const changes: string[] = [];
  const accounts: PersonAccounts = {
    async list() {
      return [...there.values()].map((one) => structuredClone(one));
    },
    async get(username) {
      const found =
        there.get(username) ??
        [...there.values()].find((one) => one.status !== 'external' && one.email === username);
      return found && structuredClone(found);
    },
    async hasId(userId) {
      return [...there.values()].some((one) => one.userId === userId);
    },
    async disconnect(identity) {
      changes.push(`disconnect ${identity.userId}`);
      for (const one of there.values()) {
        if (one.status !== 'external') {
          one.identities = one.identities.filter((other) => other.userId !== identity.userId);
        }
      }
    },
    async delete(username) {
      changes.push(`delete ${username}`);
      there.delete(username);
    },
  };
  return { accounts, changes, left: () => [...there.keys()].sort() };
}

const AMAZON = 'LoginWithAmazon';

export function passwordAccount(
  userId: string,
  email: string,
  more: Partial<SignInAccount> = {},
): SignInAccount {
  return { username: userId, userId, status: 'confirmed', email, identities: [], ...more };
}

export function amazonAccount(userId: string, providerEmail: string): SignInAccount {
  return {
    username: `${AMAZON}_${userId}`,
    userId,
    status: 'external',
    providerEmail,
    identities: [{ provider: AMAZON, userId: `amzn-${userId}` }],
  };
}

export const connectedTo = (amazonId: string) => [{ provider: AMAZON, userId: amazonId }];
