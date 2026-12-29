// Which sign-in accounts are one person's, and their removal
// (docs/specs/015-open-sign-up/contracts/deleting-a-person.md).
import {
  AdminDeleteUserCommand,
  AdminDisableProviderForUserCommand,
  AdminGetUserCommand,
  ListUsersCommand,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { describe, expect, it } from 'vitest';
import {
  chooseAccounts,
  createPersonAccounts,
  kindOfAccount,
  removeAccounts,
} from '../person-accounts.ts';
import { amazonAccount, connectedTo, fakeAccounts, passwordAccount } from './fake-accounts.ts';

const EMAIL = 'ada@example.com';
const OTHER = 'grace@example.com';

const choose = async (
  pool: ReturnType<typeof fakeAccounts>,
  records: string[] = [],
  others: string[] = [],
) => {
  const chosen = await chooseAccounts(pool.accounts, EMAIL, records, async (id) =>
    [...records, ...others].includes(id),
  );
  return {
    belong: chosen.belong.map((one) => [one.userId, kindOfAccount(one)]),
    others: chosen.others.map((one) => one.userId),
    chosen,
  };
};

describe('choosing the accounts of one person', () => {
  it.each([
    ['a password account', passwordAccount('a', EMAIL), ['a'], 'password'],
    ['an Amazon account with a record', amazonAccount('a', EMAIL), ['a'], 'Amazon'],
    [
      'a password account connected to Amazon',
      passwordAccount('a', EMAIL, { identities: connectedTo('amzn-a') }),
      ['a'],
      'password and Amazon',
    ],
    [
      'an unfinished account',
      passwordAccount('a', EMAIL, { status: 'unconfirmed' }),
      [],
      'unfinished',
    ],
    ['an Amazon account with no record', amazonAccount('a', EMAIL), [], 'Amazon'],
  ])('takes %s', async (_what, account, records, kind) => {
    const pool = fakeAccounts([account, passwordAccount('z', OTHER)]);
    expect(await choose(pool, records)).toMatchObject({ belong: [['a', kind]], others: [] });
  });

  it('takes an account whose record has the address, whatever its own says', async () => {
    const pool = fakeAccounts([passwordAccount('a', OTHER)]);
    expect((await choose(pool, ['a'])).belong).toEqual([['a', 'password']]);
  });

  it('names, and never takes, the account of someone else that shows the address', async () => {
    const pool = fakeAccounts([
      passwordAccount('a', EMAIL),
      // Connected to an Amazon account that now shows Ada's address.
      passwordAccount('b', OTHER, { providerEmail: EMAIL, identities: connectedTo('amzn-b') }),
      // Joined with Amazon, and has a record of its own at another address.
      amazonAccount('c', EMAIL),
    ]);
    const found = await choose(pool, ['a'], ['b', 'c']);
    expect(found.belong).toEqual([['a', 'password']]);
    expect(found.others).toEqual(['b', 'c']);

    await removeAccounts(pool.accounts, found.chosen.belong);
    expect(pool.left()).toEqual(['LoginWithAmazon_c', 'b']);
    expect(pool.changes).toEqual(['delete a']);
  });

  it('takes an Amazon account left beside the one that it is connected to', async () => {
    const beside = amazonAccount('b', OTHER);
    const pool = fakeAccounts([
      passwordAccount('a', EMAIL, { identities: connectedTo('amzn-b') }),
      beside,
    ]);
    expect((await choose(pool, ['a'])).belong.map(([id]) => id)).toEqual(['a', 'b']);
  });

  it('decides by the account itself, not by a list that is behind', async () => {
    const pool = fakeAccounts([passwordAccount('a', EMAIL)]);
    const stale = await pool.accounts.list();
    await pool.accounts.delete('a');
    pool.accounts.list = async () => stale;
    expect((await choose(pool)).belong).toEqual([]);
  });

  it('finds a password account that is not in the list yet', async () => {
    const pool = fakeAccounts([passwordAccount('a', EMAIL)]);
    pool.accounts.list = async () => [];
    expect((await choose(pool)).belong).toEqual([['a', 'password']]);
  });
});

describe('removing accounts', () => {
  it('deletes Amazon accounts that stand alone before any connection goes', async () => {
    const pool = fakeAccounts([
      passwordAccount('a', EMAIL, { identities: connectedTo('amzn-a') }),
      amazonAccount('b', EMAIL),
    ]);
    await removeAccounts(pool.accounts, (await choose(pool, ['a'])).chosen.belong);
    // An Amazon account that was never connected has no connection to remove.
    expect(pool.changes).toEqual(['delete LoginWithAmazon_b', 'disconnect amzn-a', 'delete a']);
    expect(pool.left()).toEqual([]);
  });

  it('finds what is left when it stopped after the Amazon accounts', async () => {
    const pool = fakeAccounts([
      passwordAccount('a', EMAIL, { identities: connectedTo('amzn-b') }),
      // Left beside: only the connection leads to it.
      amazonAccount('b', OTHER),
    ]);
    const disconnect = pool.accounts.disconnect.bind(pool.accounts);
    pool.accounts.disconnect = async () => {
      throw new Error('stopped');
    };
    await expect(
      removeAccounts(pool.accounts, (await choose(pool, ['a'])).chosen.belong),
    ).rejects.toThrow('stopped');
    expect(pool.left()).toEqual(['a']);

    pool.accounts.disconnect = disconnect;
    await removeAccounts(pool.accounts, (await choose(pool, ['a'])).chosen.belong);
    expect(pool.left()).toEqual([]);
  });
});

describe('the user pool', () => {
  const missing = Object.assign(new Error('gone'), { name: 'UserNotFoundException' });
  const user = (id: string) => ({
    Username: id,
    UserStatus: 'CONFIRMED',
    Attributes: [
      { Name: 'sub', Value: id },
      { Name: 'email', Value: `${id}@example.com` },
    ],
  });
  const pool = (send: (command: object) => unknown) =>
    createPersonAccounts(
      {
        send: async (command: object) => send(command),
      } as unknown as CognitoIdentityProviderClient,
      'pool-id',
    );

  it('reads every page of accounts, 60 at a time', async () => {
    const asked: unknown[] = [];
    const accounts = pool((command) => {
      expect(command).toBeInstanceOf(ListUsersCommand);
      const { input } = command as ListUsersCommand;
      asked.push(input);
      return input.PaginationToken
        ? { Users: [user('b')] }
        : { Users: [user('a')], PaginationToken: 'next' };
    });
    expect((await accounts.list()).map((one) => one.userId)).toEqual(['a', 'b']);
    expect(asked).toEqual([
      { UserPoolId: 'pool-id', Limit: 60, PaginationToken: undefined },
      { UserPoolId: 'pool-id', Limit: 60, PaginationToken: 'next' },
    ]);
  });

  it('removes a connection by the ID that Amazon gave', async () => {
    const sent: object[] = [];
    await pool((command) => sent.push(command)).disconnect({
      provider: 'LoginWithAmazon',
      userId: 'amzn-a',
    });
    expect(sent[0]).toBeInstanceOf(AdminDisableProviderForUserCommand);
    expect((sent[0] as AdminDisableProviderForUserCommand).input.User).toEqual({
      ProviderName: 'LoginWithAmazon',
      ProviderAttributeName: 'Cognito_Subject',
      ProviderAttributeValue: 'amzn-a',
    });
  });

  it('counts "not found" as done', async () => {
    const accounts = pool((command) => {
      expect([
        AdminDeleteUserCommand,
        AdminDisableProviderForUserCommand,
        AdminGetUserCommand,
      ]).toContain(command.constructor);
      throw missing;
    });
    await expect(accounts.delete('a')).resolves.toBeUndefined();
    await expect(accounts.disconnect({ provider: 'p', userId: 'u' })).resolves.toBeUndefined();
    await expect(accounts.get('a')).resolves.toBeUndefined();
  });

  it('passes on any other failure', async () => {
    const accounts = pool(() => {
      throw new Error('broken');
    });
    await expect(accounts.delete('a')).rejects.toThrow('broken');
    await expect(accounts.disconnect({ provider: 'p', userId: 'u' })).rejects.toThrow('broken');
  });
});
