// A stand-in for Cognito and for the parts of the people store that signing in with a
// provider uses. Both keep everything in memory and remember what was done to them.
import { createHash } from 'node:crypto';
import type { Account, Accounts } from '../../src/data/accounts.ts';
import type { LinkRequest, PeopleStore, Person } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';

export const GOOD_CODE = '123456';

export const amazonAccount = (n: number, email: string | undefined, name = 'Ada'): Account => ({
  username: `LoginWithAmazon_amzn1.account.${n}`,
  userId: `019a0000-0000-4000-8000-0000000000a${n}`,
  status: 'external',
  ...(email === undefined ? {} : { providerEmail: email }),
  name,
  identities: [{ provider: 'LoginWithAmazon', userId: `amzn1.account.${n}` }],
});

export const passwordAccount = (
  n: number,
  email: string,
  status: 'confirmed' | 'unconfirmed' = 'confirmed',
): Account => ({
  username: `019a0000-0000-4000-8000-0000000000b${n}`,
  userId: `019a0000-0000-4000-8000-0000000000b${n}`,
  status,
  email,
  identities: [],
});

export function fakeAccounts(initial: Account[] = []) {
  const all = [...initial];
  const deleted: string[] = [];
  const linked: { username: string; provider: string; providerUserId: string }[] = [];
  const sent: string[] = [];
  /** Names of calls that should fail, as when Cognito is unavailable. */
  const broken = new Set<keyof Accounts>();
  let temporary = 0;

  const check = (call: keyof Accounts) => {
    if (broken.has(call)) throw new Error('Cognito is unavailable');
  };
  const find = (name: string) =>
    all.find(
      (one) =>
        one.username.toLowerCase() === name.toLowerCase() || one.email === name.toLowerCase(),
    );

  const accounts: Accounts = {
    async get(name) {
      check('get');
      const found = find(name);
      return found ? structuredClone(found) : undefined;
    },
    async hasPasswordAccount(email) {
      check('hasPasswordAccount');
      return all.some((one) => one.email === email && one.status === 'confirmed');
    },
    async sendCode(email) {
      check('sendCode');
      const found = find(email);
      if (found?.status === 'confirmed') {
        throw new AppError(409, 'conflict', 'This cannot be done now.');
      }
      if (!found) all.push(passwordAccount((temporary += 1) + 6, email, 'unconfirmed'));
      sent.push(email);
    },
    async confirmCode(email, code) {
      check('confirmCode');
      const found = find(email);
      if (code !== GOOD_CODE || found?.status !== 'unconfirmed') {
        throw new AppError(400, 'invalid_request', 'That code did not work.');
      }
      found.status = 'confirmed';
    },
    async delete(username) {
      check('delete');
      const at = all.findIndex((one) => one.username === username);
      if (at < 0) throw new Error('no such account');
      all.splice(at, 1);
      deleted.push(username);
    },
    async link(username, provider, providerUserId) {
      check('link');
      const found = find(username);
      if (!found) throw new Error('no such account');
      found.identities.push({ provider: provider.cognitoName, userId: providerUserId });
      linked.push({ username, provider: provider.cognitoName, providerUserId });
    },
  };
  return { accounts, all, deleted, linked, sent, broken, find };
}

export const personFor = (account: Account, over: Partial<Person> = {}): Person => ({
  userId: account.userId,
  email: account.email ?? account.providerEmail ?? 'someone@example.com',
  name: 'Ada',
  status: 'approved',
  roles: ['student'],
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 3,
  ...over,
});

export function fakePeople(initial: Person[] = []) {
  const people = new Map(initial.map((one) => [one.userId, one]));
  const reservations = new Map<string, string>();
  const links = new Map<string, LinkRequest & { expired?: boolean }>();
  const history: { userId: string; action: string }[] = [];

  const store: Pick<
    PeopleStore,
    | 'get'
    | 'session'
    | 'setName'
    | 'entry'
    | 'reservedBy'
    | 'joinWithProvider'
    | 'startLink'
    | 'linkRequest'
    | 'completeLink'
  > = {
    get: async (userId) => people.get(userId),
    session: async () => undefined,
    setName: async () => {
      throw new Error('not used here');
    },
    entry: async () => undefined,
    reservedBy: async (email) => reservations.get(email),
    async joinWithProvider({ userId, email, name }) {
      const existing = people.get(userId);
      if (existing) return existing;
      if (reservations.has(email)) {
        throw new AppError(409, 'conflict', 'This cannot be done now.');
      }
      const person: Person = {
        userId,
        email,
        ...(name === undefined ? {} : { name }),
        status: name === undefined ? 'new' : 'waiting',
        roles: [],
        placements: [],
        createdAt: '2026-12-09T12:00:00.000Z',
        version: 1,
      };
      people.set(userId, person);
      reservations.set(email, userId);
      history.push({ userId, action: 'joined-with-provider' });
      return person;
    },
    async startLink(input) {
      const token = createHash('sha256').update(`token ${links.size}`).digest('base64url');
      links.set(token, { ...input });
      return token;
    },
    async linkRequest(token) {
      const found = links.get(token);
      return found && !found.expired ? { ...found } : undefined;
    },
    async completeLink(token, userId) {
      const found = links.get(token);
      if (!found || found.usedBy) throw new Error('not usable');
      found.usedBy = userId;
      history.push({ userId, action: 'link-provider' });
    },
  };
  return { store, people, reservations, links, history };
}
