// Which state an Amazon sign-in is in (docs/specs/006-amazon-sign-in/data-model.md), how a
// provider sign-in is recognised, and what the service asks of Cognito.
import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { describe, expect, it } from 'vitest';
import { createCognitoAccounts, PROVIDERS, providerOf } from '../../src/data/accounts.ts';
import { identityFromClaims } from '../../src/lib/identity.ts';
import { signinState } from '../../src/routes/me/signin.ts';
import { amazonAccount, fakeAccounts, fakePeople, passwordAccount } from '../support/signin.ts';

const EMAIL = 'ada@example.com';
const amazon = PROVIDERS[0];

describe('recognising a provider sign-in', () => {
  it.each(['LoginWithAmazon_amzn1.account.A', 'loginwithamazon_amzn1.account.a'])(
    'knows %s',
    (username) => expect(providerOf(username)?.id).toBe('amazon'),
  );

  it.each([undefined, '', '019a0000-0000-4000-8000-000000000001', 'LoginWithAmazon', 'Google_1'])(
    'does not count %j',
    (username) => expect(providerOf(username)).toBeUndefined(),
  );

  it('takes the username from a verified access token', () => {
    expect(identityFromClaims({ sub: 'user-1', token_use: 'access', username: 'name-1' })).toEqual({
      userId: 'user-1',
      username: 'name-1',
    });
  });
});

describe('the state of an Amazon sign-in with no record', () => {
  const state = async (
    email: string | undefined,
    others: ReturnType<typeof passwordAccount>[] = [],
    reservedBy?: string,
  ) => {
    const me = amazonAccount(1, email);
    const cognito = fakeAccounts([me, ...others]);
    const data = fakePeople();
    if (reservedBy) data.reservations.set(EMAIL, reservedBy);
    return signinState({ accounts: cognito.accounts, store: data.store }, me);
  };

  it('is "password" when a confirmed password account has the address', async () => {
    expect(await state(EMAIL, [passwordAccount(1, EMAIL)])).toEqual({
      next: 'password',
      email: EMAIL,
    });
  });

  it('is "password" even when the address is also reserved', async () => {
    expect(await state(EMAIL, [passwordAccount(1, EMAIL)], 'another')).toMatchObject({
      next: 'password',
    });
  });

  it('is "taken" when another account reserved the address', async () => {
    expect(await state(EMAIL, [], 'another')).toMatchObject({ next: 'taken' });
  });

  it('is "code" otherwise, also over an unfinished sign-up', async () => {
    expect(await state(EMAIL)).toMatchObject({ next: 'code' });
    expect(await state(EMAIL, [passwordAccount(1, EMAIL, 'unconfirmed')])).toMatchObject({
      next: 'code',
    });
  });

  it('compares the address trimmed and in lower case', async () => {
    expect(await state(' ADA@Example.COM ', [passwordAccount(1, EMAIL)])).toEqual({
      next: 'password',
      email: EMAIL,
    });
  });

  it.each([undefined, '', 'nonsense', 'a"b@example.com'])('is "no-email" for %j', async (email) => {
    expect(await state(email)).toEqual({ next: 'no-email', email: null });
  });
});

describe('what is asked of Cognito', () => {
  type Command = { constructor: { name: string }; input: Record<string, unknown> };

  function setup(answer: (name: string, input: Record<string, unknown>) => unknown = () => ({})) {
    const calls: { name: string; input: Record<string, unknown> }[] = [];
    const client = {
      send: async (command: Command) => {
        const name = command.constructor.name.replace(/Command$/, '');
        calls.push({ name, input: command.input });
        return answer(name, command.input);
      },
    } as unknown as CognitoIdentityProviderClient;
    return {
      calls,
      accounts: createCognitoAccounts({ client, userPoolId: 'pool-1', clientId: 'client-1' }),
    };
  }

  const failure = (name: string) => () => {
    throw Object.assign(new Error('refused'), { name });
  };

  it('reads an account, with the identities it holds', async () => {
    const t = setup(() => ({
      Username: 'LoginWithAmazon_amzn1.account.A',
      UserStatus: 'EXTERNAL_PROVIDER',
      UserAttributes: [
        { Name: 'sub', Value: 'sub-1' },
        { Name: 'name', Value: 'Ada' },
        { Name: 'custom:provider_email', Value: EMAIL },
        {
          Name: 'identities',
          Value: JSON.stringify([{ providerName: 'LoginWithAmazon', userId: 'amzn1.account.A' }]),
        },
      ],
    }));
    expect(await t.accounts.get('loginwithamazon_amzn1.account.a')).toEqual({
      username: 'LoginWithAmazon_amzn1.account.A',
      userId: 'sub-1',
      status: 'external',
      name: 'Ada',
      providerEmail: EMAIL,
      identities: [{ provider: 'LoginWithAmazon', userId: 'amzn1.account.A' }],
    });
    expect(t.calls).toEqual([
      {
        name: 'AdminGetUser',
        input: { UserPoolId: 'pool-1', Username: 'loginwithamazon_amzn1.account.a' },
      },
    ]);
  });

  it('answers nothing for an account that is not there', async () => {
    expect(await setup(failure('UserNotFoundException')).accounts.get('x')).toBeUndefined();
  });

  it.each([
    ['CONFIRMED', true],
    ['RESET_REQUIRED', true],
    ['FORCE_CHANGE_PASSWORD', true],
    ['UNCONFIRMED', false],
    ['EXTERNAL_PROVIDER', false],
  ])('counts a %s user as a password account: %s', async (UserStatus, expected) => {
    const t = setup(() => ({ Users: [{ UserStatus }] }));
    expect(await t.accounts.hasPasswordAccount(EMAIL)).toBe(expected);
    expect(t.calls[0]?.input).toMatchObject({ Filter: `email = "${EMAIL}"` });
  });

  it('starts a temporary sign-up with a password that is different every time', async () => {
    const t = setup();
    await t.accounts.sendCode(EMAIL);
    await t.accounts.sendCode(EMAIL);
    const passwords = t.calls.map((call) => String(call.input.Password));
    expect(t.calls[0]).toMatchObject({
      name: 'SignUp',
      input: {
        ClientId: 'client-1',
        Username: EMAIL,
        UserAttributes: [{ Name: 'email', Value: EMAIL }],
      },
    });
    expect(passwords[0]?.length).toBeGreaterThan(30);
    expect(passwords[0]).not.toBe(passwords[1]);
  });

  it('sends the code again when a sign-up was already started', async () => {
    const t = setup((name) => (name === 'SignUp' ? failure('UsernameExistsException')() : {}));
    await t.accounts.sendCode(EMAIL);
    expect(t.calls.map((call) => call.name)).toEqual(['SignUp', 'ResendConfirmationCode']);
  });

  it('marks the confirmation, so that no record is written for it', async () => {
    const t = setup();
    await t.accounts.confirmCode(EMAIL, '123456');
    expect(t.calls[0]).toEqual({
      name: 'ConfirmSignUp',
      input: {
        ClientId: 'client-1',
        Username: EMAIL,
        ConfirmationCode: '123456',
        ClientMetadata: { purpose: 'prove-address' },
      },
    });
  });

  it.each([
    ['CodeMismatchException', 400],
    ['ExpiredCodeException', 400],
    ['NotAuthorizedException', 409],
    ['TooManyFailedAttemptsException', 429],
    ['TooManyRequestsException', 429],
    ['LimitExceededException', 429],
  ])('turns %s into %i', async (name, status) => {
    await expect(setup(failure(name)).accounts.confirmCode(EMAIL, '1')).rejects.toMatchObject({
      status,
    });
  });

  it.each([
    ['LimitExceededException', 429],
    ['CodeDeliveryFailureException', 429],
    ['InvalidParameterException', 409],
  ])('turns %s while sending into %i', async (name, status) => {
    await expect(setup(failure(name)).accounts.sendCode(EMAIL)).rejects.toMatchObject({ status });
  });

  it('passes other failures on', async () => {
    await expect(setup(failure('InternalErrorException')).accounts.sendCode(EMAIL)).rejects.toThrow(
      'refused',
    );
  });

  it('deletes one account by its username', async () => {
    const t = setup();
    await t.accounts.delete('name-1');
    expect(t.calls).toEqual([
      { name: 'AdminDeleteUser', input: { UserPoolId: 'pool-1', Username: 'name-1' } },
    ]);
  });

  it('links the identity from the provider to the password account', async () => {
    const t = setup();
    await t.accounts.link('name-1', amazon, 'amzn1.account.A');
    expect(t.calls).toEqual([
      {
        name: 'AdminLinkProviderForUser',
        input: {
          UserPoolId: 'pool-1',
          DestinationUser: { ProviderName: 'Cognito', ProviderAttributeValue: 'name-1' },
          SourceUser: {
            ProviderName: 'LoginWithAmazon',
            ProviderAttributeName: 'Cognito_Subject',
            ProviderAttributeValue: 'amzn1.account.A',
          },
        },
      },
    ]);
  });
});
