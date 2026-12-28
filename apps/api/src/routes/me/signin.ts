// Signing in with a provider such as Amazon (docs/specs/006-amazon-sign-in/contracts/api.md).
//
// The provider's email address is not proven (research R1), so such a sign-in has nothing
// until the person proves the address: with an emailed code when they are new, or with
// their password when an account already exists. Anything unknown or failing refuses.
//
// Two things here delete Cognito accounts. Each deletes only an account it has just checked:
// the temporary one made to prove an address, or the caller's own federated profile just
// before it is linked.
import {
  linkTokenSchema,
  PEOPLE_BODY_MAX_BYTES,
  personNameSchema,
  signinCodeSchema,
  signinSchema,
  type Me,
  type SigninStep,
} from '@hs-ssom/shared';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { providerOf, type Account, type Accounts } from '../../data/accounts.ts';
import { normalizeEmail } from '../../data/approved-emails.ts';
import type { LinkRequest, PeopleStore } from '../../data/people.ts';
import type { AppEnv } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import { AppError } from '../../lib/errors.ts';

export interface SigninOptions {
  accounts: Accounts;
  store: Pick<
    PeopleStore,
    'get' | 'reservedBy' | 'joinWithProvider' | 'startLink' | 'linkRequest' | 'completeLink'
  >;
}

/** What these routes use from the rest of the account routes. */
export interface SigninShared {
  countFailures: MiddlewareHandler<AppEnv>;
  /** Refuses while the caller has a support session. */
  refuseSession(userId: string): Promise<void>;
  /** The same answer as GET /api/me. */
  me(userId: string): Promise<Me>;
}

/** The provider's address, tidied, or null when it gave nothing that is an address. */
function addressOf(given: string | undefined): string | null {
  const address = normalizeEmail(given ?? '');
  return z.email().safeParse(address).success ? address : null;
}

/** What a provider sign-in with no record can do next (data-model.md). */
export async function signinState(
  { accounts, store }: SigninOptions,
  account: Account,
): Promise<{ next: SigninStep; email: string | null }> {
  const email = addressOf(account.providerEmail);
  if (!email) return { next: 'no-email', email };
  if (await accounts.hasPasswordAccount(email)) return { next: 'password', email };
  const holder = await store.reservedBy(email);
  return { next: holder && holder !== account.userId ? 'taken' : 'code', email };
}

export function addSigninRoutes(app: Hono<AppEnv>, options: SigninOptions, shared: SigninShared) {
  const { accounts, store } = options;
  const { countFailures } = shared;

  /** Logs why, without saying who, and gives the error to throw. */
  function refused(c: Context<AppEnv>, outcome: string, error: AppError): AppError {
    c.get('logger').info('signin.refused', { outcome });
    return error;
  }
  const notNow = (c: Context<AppEnv>) =>
    refused(c, 'not_now', new AppError(409, 'conflict', 'This cannot be done now.'));
  const notAllowed = (c: Context<AppEnv>, outcome: string) =>
    refused(c, outcome, new AppError(403, 'forbidden', 'You do not have access to this.'));

  /**
   * The caller's provider account, when the sign-in came from a provider and has no record
   * here. Both facts come from the verified token only.
   */
  async function newcomer(c: Context<AppEnv>) {
    const username = c.get('username');
    const provider = providerOf(username);
    if (!username || !provider || (await store.get(c.get('userId')))) return undefined;
    const account = await accounts.get(username);
    return account?.userId === c.get('userId') ? { provider, account } : undefined;
  }

  /** The newcomer, if their next step is the one asked for. */
  async function expecting(c: Context<AppEnv>, step: SigninStep) {
    const found = await newcomer(c);
    if (!found) throw notNow(c);
    const { next, email } = await signinState(options, found.account);
    if (next !== step || !email) throw notNow(c);
    return { ...found, email };
  }

  app.get('/api/me/signin', countFailures, async (c) => {
    const found = await newcomer(c);
    if (!found) throw new AppError(404, 'not_found', 'There is nothing to set up.');
    const state = await signinState(options, found.account);
    return c.json(signinSchema.parse({ provider: found.provider.id, ...state }), 200);
  });

  app.post('/api/me/signin/code', countFailures, async (c) => {
    await shared.refuseSession(c.get('userId'));
    const { email } = await expecting(c, 'code');
    await accounts.sendCode(email);
    c.get('logger').info('signin.code_sent', { outcome: 'sent' });
    return c.body(null, 204);
  });

  app.post('/api/me/signin/code/confirm', countFailures, async (c) => {
    const { code } = signinCodeSchema.parse(await readJson(c, PEOPLE_BODY_MAX_BYTES));
    const userId = c.get('userId');
    await shared.refuseSession(userId);
    // Asked again after it worked: the same answer, with nothing more done.
    if (providerOf(c.get('username')) && (await store.get(userId))) {
      return c.json(await shared.me(userId), 200);
    }
    const { account, email } = await expecting(c, 'code');
    await accounts.confirmCode(email, code);

    // The temporary account has done its work. It goes before anything is recorded, so a
    // password nobody chose never stays usable.
    const temporary = await accounts.get(email);
    if (
      !temporary ||
      temporary.status !== 'confirmed' ||
      normalizeEmail(temporary.email ?? '') !== email ||
      temporary.userId === userId ||
      (await store.get(temporary.userId))
    ) {
      throw notNow(c);
    }
    await accounts.delete(temporary.username);

    const name = personNameSchema.safeParse(account.name);
    await store.joinWithProvider({ userId, email, ...(name.success ? { name: name.data } : {}) });
    c.get('logger').info('signin.proven', { outcome: 'joined' });
    return c.json(await shared.me(userId), 200);
  });

  app.post('/api/me/signin/link', countFailures, async (c) => {
    await shared.refuseSession(c.get('userId'));
    const { provider, account, email } = await expecting(c, 'password');
    const identity = account.identities.find((one) => one.provider === provider.cognitoName);
    if (!identity) throw notNow(c);
    const linkToken = await store.startLink({
      providerUserId: identity.userId,
      providerUsername: account.username,
      email,
    });
    return c.json(linkTokenSchema.parse({ linkToken }), 200);
  });

  /** Attaches the provider identity of a link request to the caller's password account. */
  async function connect(c: Context<AppEnv>, username: string, request: LinkRequest) {
    const userId = c.get('userId');
    const provider = providerOf(request.providerUsername);
    if (!provider) throw notAllowed(c, 'unknown_provider');
    const holds = (account: Account) =>
      account.identities.some(
        (one) => one.provider === provider.cognitoName && one.userId === request.providerUserId,
      );

    const mine = await accounts.get(username);
    if (mine?.userId !== userId) throw notAllowed(c, 'no_account');
    // Done in Cognito already, by an earlier try that did not finish.
    if (holds(mine)) return;

    // Cognito will not link an identity that has signed in until its profile is gone.
    const profile = await accounts.get(request.providerUsername);
    if (profile) {
      if (
        profile.status !== 'external' ||
        profile.userId === userId ||
        !holds(profile) ||
        (await store.get(profile.userId))
      ) {
        throw notAllowed(c, 'profile_in_use');
      }
      await accounts.delete(profile.username);
    }
    await accounts.link(username, provider, request.providerUserId);
  }

  app.post('/api/me/signin/link/confirm', countFailures, async (c) => {
    const { linkToken } = linkTokenSchema.parse(await readJson(c, PEOPLE_BODY_MAX_BYTES));
    const userId = c.get('userId');
    await shared.refuseSession(userId);

    // Proof of the existing account: a password sign-in, with a record.
    const username = c.get('username');
    if (!username || providerOf(username)) throw notAllowed(c, 'not_password');
    const person = await store.get(userId);
    if (!person) throw notAllowed(c, 'no_record');

    // Proof of the provider sign-in: the token that only its tab was given.
    const request = await store.linkRequest(linkToken);
    if (!request || (request.usedBy !== undefined && request.usedBy !== userId)) {
      throw refused(
        c,
        'expired',
        new AppError(410, 'link_expired', 'That took too long. Choose Continue with Amazon again.'),
      );
    }
    if (normalizeEmail(person.email) !== request.email) throw notAllowed(c, 'different_address');

    if (request.usedBy === undefined) {
      await connect(c, username, request);
      await store.completeLink(linkToken, userId);
      c.get('logger').info('signin.linked', { outcome: 'linked' });
    }
    // Status, roles, and placements are untouched.
    return c.json(await shared.me(userId), 200);
  });
}
