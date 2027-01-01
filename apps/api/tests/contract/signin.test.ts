// Contract tests for signing in with Amazon (docs/specs/006-amazon-sign-in/contracts/api.md),
// including the takeover attempts in plan.md "Test strategy". Cognito is a stand-in.
import { linkTokenSchema, meSchema, signinSchema } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import type { Account } from '../../src/data/accounts.ts';
import type { Person, SupportSession } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import {
  amazonAccount,
  fakeAccounts,
  fakePeople,
  GOOD_CODE,
  passwordAccount,
  personFor,
} from '../support/signin.ts';
import { noProfile } from '../support/profile.ts';

const EMAIL = 'ada@example.com';

function world(accounts: Account[] = [], people: Person[] = []) {
  const cognito = fakeAccounts(accounts);
  const data = fakePeople(people);
  const lines: string[] = [];
  const metrics: string[] = [];
  let session: SupportSession | undefined;

  /** The service as one signed-in account sees it. */
  function as(caller: { userId: string; username?: string }) {
    const app = createMeApp({
      ...noClasses(),
      authenticate: () => ({ ...caller }),
      store: { ...data.store, session: async () => session, completions: async () => [] },
      signin: { accounts: cognito.accounts, store: data.store },
      ...noProfile(),
      metrics: createMetrics({ environment: 'test', write: (line) => metrics.push(line) }),
      loggerFor: (correlationId) =>
        createLogger({ functionName: 'people', correlationId, write: (line) => lines.push(line) }),
    });
    const post = (path: string, body?: unknown) =>
      app.request(path, {
        method: 'POST',
        ...(body === undefined
          ? {}
          : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
    return {
      state: () => app.request('/api/me/signin'),
      sendCode: () => post('/api/me/signin/code'),
      confirmCode: (code: unknown = GOOD_CODE) => post('/api/me/signin/code/confirm', { code }),
      startLink: () => post('/api/me/signin/link'),
      confirmLink: (linkToken: unknown) => post('/api/me/signin/link/confirm', { linkToken }),
    };
  }

  return {
    ...cognito,
    ...data,
    as,
    lines,
    metrics,
    support(running: SupportSession) {
      session = running;
    },
  };
}

const tokenFrom = async (response: Response) =>
  linkTokenSchema.parse(await response.json()).linkToken;

describe('GET /api/me/signin', () => {
  it.each([
    ['code', 'no account has the address', []],
    ['password', 'a password account has it', [passwordAccount(1, EMAIL)]],
    ['code', 'only an unfinished sign-up has it', [passwordAccount(1, EMAIL, 'unconfirmed')]],
  ] as const)('says "%s" when %s', async (next, _when, others) => {
    const me = amazonAccount(1, ' Ada@Example.com ');
    const w = world([me, ...others.map((one) => ({ ...one }))]);
    const response = await w.as(me).state();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(signinSchema.parse(await response.json())).toEqual({
      provider: 'amazon',
      next,
      email: EMAIL,
    });
  });

  it('says "taken" when another account has reserved the address', async () => {
    const me = amazonAccount(2, EMAIL);
    const w = world([me]);
    w.reservations.set(EMAIL, amazonAccount(1, EMAIL).userId);
    expect(await (await w.as(me).state()).json()).toMatchObject({ next: 'taken' });
  });

  it.each([undefined, '', 'not an address'])('says "no-email" for %j', async (given) => {
    const me = amazonAccount(1, given);
    const w = world([me]);
    expect(await (await w.as(me).state()).json()).toEqual({
      provider: 'amazon',
      next: 'no-email',
      email: null,
    });
  });

  it('knows the provider whatever the letter case of the username', async () => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me]);
    const response = await w.as({ ...me, username: me.username.toLowerCase() }).state();
    expect(response.status).toBe(200);
  });

  it('is 404 for a password sign-in, and for a token with no username', async () => {
    const me = passwordAccount(1, EMAIL);
    const w = world([me]);
    expect((await w.as(me).state()).status).toBe(404);
    expect((await w.as({ userId: me.userId }).state()).status).toBe(404);
  });

  it('is 404 once the account has a record', async () => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me], [personFor(me)]);
    expect((await w.as(me).state()).status).toBe(404);
  });
});

describe('joining with an emailed code', () => {
  it('sends a code, then records the person, who waits for approval', async () => {
    const me = amazonAccount(1, EMAIL, 'Ada Lovelace');
    const w = world([me]);
    expect((await w.as(me).sendCode()).status).toBe(204);
    expect(w.sent).toEqual([EMAIL]);
    const temporary = w.find(EMAIL)?.username;

    const response = await w.as(me).confirmCode();
    expect(response.status).toBe(200);
    expect(meSchema.parse(await response.json())).toEqual({
      name: 'Ada Lovelace',
      status: 'waiting',
      roles: [],
      abilities: [],
      placements: [],
    });
    // Only the temporary account is deleted. The Amazon one stays.
    expect(w.deleted).toEqual([temporary]);
    expect(w.all.map((one) => one.username)).toEqual([me.username]);
    expect(w.reservations.get(EMAIL)).toBe(me.userId);
    expect(w.history).toEqual([{ userId: me.userId, action: 'joined-with-provider' }]);
  });

  it('asks for a name when Amazon gave none that can be used', async () => {
    const me = amazonAccount(1, EMAIL, '   ');
    const w = world([me]);
    await w.as(me).sendCode();
    expect(await (await w.as(me).confirmCode()).json()).toMatchObject({
      name: null,
      status: 'new',
    });
  });

  it('answers the same when repeated, and does nothing more', async () => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me]);
    await w.as(me).sendCode();
    const first = await (await w.as(me).confirmCode()).json();
    const again = await w.as(me).confirmCode();
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(w.deleted).toHaveLength(1);
    expect(w.history).toHaveLength(1);
  });

  it('refuses a wrong code and changes nothing', async () => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me]);
    await w.as(me).sendCode();
    expect((await w.as(me).confirmCode('000000')).status).toBe(400);
    expect(w.people.size).toBe(0);
    expect(w.deleted).toEqual([]);
  });

  it.each(['12345', '1234567', 'abcdef', 123456, undefined])(
    'refuses the code %j',
    async (code) => {
      const me = amazonAccount(1, EMAIL);
      const w = world([me]);
      await w.as(me).sendCode();
      const response = await w.as(me).confirmCode(code === undefined ? null : code);
      expect(response.status).toBe(400);
      expect(w.people.size).toBe(0);
    },
  );

  // Takeover: a stale unfinished sign-up. Its password must never work afterwards.
  it('removes an unfinished sign-up that someone else started', async () => {
    const stale = passwordAccount(1, EMAIL, 'unconfirmed');
    const me = amazonAccount(1, EMAIL);
    const w = world([me, stale]);
    await w.as(me).sendCode();
    expect((await w.as(me).confirmCode()).status).toBe(200);
    expect(w.deleted).toEqual([stale.username]);
  });

  it('makes no record when the temporary account cannot be deleted', async () => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me]);
    await w.as(me).sendCode();
    w.broken.add('delete');
    expect((await w.as(me).confirmCode()).status).toBe(500);
    expect(w.people.size).toBe(0);
    expect(w.reservations.size).toBe(0);
    // The person is then offered the password way in.
    expect(await (await w.as(me).state()).json()).toMatchObject({ next: 'password' });
    expect(w.metrics.join('')).toContain('PeopleOperationFailure');
  });

  it('never deletes an account that has a record', async () => {
    const me = amazonAccount(1, EMAIL);
    const unconfirmed = passwordAccount(1, EMAIL, 'unconfirmed');
    // Not expected to happen: a record for an account that was never confirmed.
    const w = world([me, unconfirmed], [personFor(unconfirmed)]);
    await w.as(me).sendCode();
    expect((await w.as(me).confirmCode()).status).toBe(409);
    expect(w.deleted).toEqual([]);
    expect(w.people.has(me.userId)).toBe(false);
  });

  it.each([
    ['a password account has the address', [passwordAccount(1, EMAIL)], undefined],
    ['the address is reserved', [], 'another'],
  ] as const)('sends and accepts no code when %s', async (_when, others, reservedBy) => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me, ...others.map((one) => ({ ...one }))]);
    if (reservedBy) w.reservations.set(EMAIL, reservedBy);
    expect((await w.as(me).sendCode()).status).toBe(409);
    expect((await w.as(me).confirmCode()).status).toBe(409);
    expect(w.sent).toEqual([]);
    expect(w.deleted).toEqual([]);
    expect(w.people.size).toBe(0);
  });

  it('is refused for a password sign-in', async () => {
    const me = passwordAccount(1, EMAIL);
    const w = world([me]);
    expect((await w.as(me).sendCode()).status).toBe(409);
    expect((await w.as(me).confirmCode()).status).toBe(409);
    expect(w.sent).toEqual([]);
  });
});

/** An Amazon sign-in whose address already has a password account with a record. */
function existing(over: Partial<Person> = {}) {
  const mine = passwordAccount(1, EMAIL);
  const amazon = amazonAccount(1, EMAIL);
  const record = personFor(mine, over);
  return { mine, amazon, record, w: world([mine, amazon], [record]) };
}

describe('connecting an existing account', () => {
  it('links Amazon after a password sign-in, and keeps everything else', async () => {
    const { mine, amazon, record, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());

    const response = await w.as(mine).confirmLink(token);
    expect(response.status).toBe(200);
    expect(meSchema.parse(await response.json())).toMatchObject({
      status: 'approved',
      roles: ['student'],
    });
    // The Amazon profile made at first arrival is removed, then its ID is attached.
    expect(w.deleted).toEqual([amazon.username]);
    expect(w.linked).toEqual([
      { username: mine.username, provider: 'LoginWithAmazon', providerUserId: 'amzn1.account.1' },
    ]);
    expect(w.people.get(mine.userId)).toEqual(record);
    expect(w.people.size).toBe(1);
    expect(w.history).toEqual([{ userId: mine.userId, action: 'link-provider' }]);
  });

  it.each(['suspended', 'declined', 'waiting'] as const)(
    'leaves a %s person as they are',
    async (status) => {
      const { mine, amazon, w } = existing({ status });
      const token = await tokenFrom(await w.as(amazon).startLink());
      const response = await w.as(mine).confirmLink(token);
      expect(await response.json()).toMatchObject({ status, abilities: [] });
    },
  );

  it('answers the same when repeated, and does nothing more', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    await w.as(mine).confirmLink(token);
    expect((await w.as(mine).confirmLink(token)).status).toBe(200);
    expect(w.deleted).toHaveLength(1);
    expect(w.linked).toHaveLength(1);
    expect(w.history).toHaveLength(1);
  });

  it('can be repeated after linking failed part way', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    w.broken.add('link');
    expect((await w.as(mine).confirmLink(token)).status).toBe(500);
    expect(w.history).toEqual([]);
    w.broken.clear();
    expect((await w.as(mine).confirmLink(token)).status).toBe(200);
    expect(w.linked).toHaveLength(1);
    expect(w.deleted).toEqual([amazon.username]);
  });

  it('only records the link when Cognito already has it', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    await w.accounts.link(
      mine.username,
      { id: 'amazon', cognitoName: 'LoginWithAmazon' },
      'amzn1.account.1',
    );
    expect((await w.as(mine).confirmLink(token)).status).toBe(200);
    expect(w.deleted).toEqual([]);
    expect(w.linked).toHaveLength(1);
    expect(w.history).toHaveLength(1);
  });

  it.each([
    ['a new person', []],
    ['one whose address another account holds', ['reserved']],
  ])('cannot be started by %s', async (_who, reserved) => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me]);
    if (reserved.length) w.reservations.set(EMAIL, 'another');
    expect((await w.as(me).startLink()).status).toBe(409);
    expect(w.links.size).toBe(0);
  });

  it('cannot be started by a password sign-in', async () => {
    const { mine, w } = existing();
    expect((await w.as(mine).startLink()).status).toBe(409);
  });

  it.each(['', 'short', 'x'.repeat(44), 7])('refuses the token %j', async (token) => {
    const { mine, w } = existing();
    expect((await w.as(mine).confirmLink(token)).status).toBe(400);
  });
});

describe('takeover attempts', () => {
  const nothingChanged = (w: ReturnType<typeof world>) => {
    expect(w.deleted).toEqual([]);
    expect(w.linked).toEqual([]);
    expect(w.history).toEqual([]);
  };

  it('does not link on the strength of the unproven address', async () => {
    const { amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    // Still signed in through Amazon, with no password given.
    expect((await w.as(amazon).confirmLink(token)).status).toBe(403);
    nothingChanged(w);
  });

  it('refuses a made-up token, or one from another tab that no request made', async () => {
    const { mine, w } = existing();
    expect((await w.as(mine).confirmLink('A'.repeat(43))).status).toBe(410);
    nothingChanged(w);
  });

  it('refuses a token that another account has used', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    const link = w.links.get(token);
    if (link) link.usedBy = 'someone-else';
    const response = await w.as(mine).confirmLink(token);
    expect(response.status).toBe(410);
    expect(await response.json()).toMatchObject({ error: { code: 'link_expired' } });
    nothingChanged(w);
  });

  it('refuses a password account with a different address', async () => {
    const { amazon, w } = existing();
    const other = passwordAccount(2, 'grace@example.com');
    w.all.push(other);
    w.people.set(other.userId, personFor(other));
    const token = await tokenFrom(await w.as(amazon).startLink());
    expect((await w.as(other).confirmLink(token)).status).toBe(403);
    nothingChanged(w);
  });

  it('refuses an expired token', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    const link = w.links.get(token);
    if (link) link.expired = true;
    expect((await w.as(mine).confirmLink(token)).status).toBe(410);
    nothingChanged(w);
  });

  it('refuses a password account that has no record', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    w.people.delete(mine.userId);
    expect((await w.as(mine).confirmLink(token)).status).toBe(403);
    nothingChanged(w);
  });

  it('never deletes a profile that has a record of its own', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    w.people.set(amazon.userId, personFor(amazon));
    expect((await w.as(mine).confirmLink(token)).status).toBe(403);
    nothingChanged(w);
  });

  it('never deletes anything but the Amazon profile the request named', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    // The name now leads to an account of another kind.
    const found = w.all.find((one) => one.username === amazon.username);
    if (found) found.status = 'confirmed';
    expect((await w.as(mine).confirmLink(token)).status).toBe(403);
    nothingChanged(w);
  });

  it('does not let a second Amazon account join on a reserved address', async () => {
    const first = amazonAccount(1, EMAIL);
    const second = amazonAccount(2, EMAIL);
    const w = world([first, second]);
    await w.as(first).sendCode();
    await w.as(first).confirmCode();
    w.deleted.length = 0;

    expect(await (await w.as(second).state()).json()).toMatchObject({ next: 'taken' });
    expect((await w.as(second).sendCode()).status).toBe(409);
    expect((await w.as(second).confirmCode()).status).toBe(409);
    expect((await w.as(second).startLink()).status).toBe(409);
    expect(w.deleted).toEqual([]);
    expect(w.people.size).toBe(1);
  });
});

describe('during a support session', () => {
  it('refuses both code routes and both link routes', async () => {
    const { mine, amazon, w } = existing({ roles: ['support'] });
    const token = await tokenFrom(await w.as(amazon).startLink());
    w.support({ role: 'student', expiresAt: '2026-12-09T13:00:00.000Z' });
    // The caller of these has the session; the refusal comes before anything else.
    expect((await w.as(mine).sendCode()).status).toBe(403);
    expect((await w.as(mine).confirmCode()).status).toBe(403);
    expect((await w.as(mine).startLink()).status).toBe(403);
    expect((await w.as(mine).confirmLink(token)).status).toBe(403);
    expect(w.linked).toEqual([]);
  });
});

describe('what is logged and sent', () => {
  it('names the step and outcome, never an address, name, ID, code, or token', async () => {
    const { mine, amazon, w } = existing();
    const token = await tokenFrom(await w.as(amazon).startLink());
    await w.as(mine).confirmLink(token);
    const newcomer = amazonAccount(3, 'new@example.com', 'Grace Hopper');
    w.all.push(newcomer);
    await w.as(newcomer).sendCode();
    await w.as(newcomer).confirmCode();
    await w.as(mine).confirmLink('A'.repeat(43));

    const log = w.lines.join('');
    for (const event of ['signin.code_sent', 'signin.proven', 'signin.linked', 'signin.refused']) {
      expect(log).toContain(event);
    }
    for (const secret of [EMAIL, 'new@example.com', 'Grace', 'amzn1', GOOD_CODE, token]) {
      expect(log).not.toContain(secret);
    }
  });

  it('answers 500, with no details, when Cognito cannot be reached', async () => {
    const me = amazonAccount(1, EMAIL);
    const w = world([me]);
    w.broken.add('get');
    const response = await w.as(me).state();
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('Cognito');
  });
});
