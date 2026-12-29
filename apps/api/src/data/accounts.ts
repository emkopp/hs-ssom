// What the service asks of Cognito about accounts, for signing in with another provider
// (docs/specs/006-amazon-sign-in/research.md). Tests use a stand-in for the interface.
//
// A "federated" account is one Cognito makes for someone who signed in at a provider.
// "Linking" attaches that provider identity to a password account, so that both ways in
// reach the same account with the same permanent ID.
//
// Nothing here may log or repeat an address, a name, a code, or a provider's ID.
import {
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminLinkProviderForUserCommand,
  ConfirmSignUpCommand,
  ListUsersCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { randomBytes } from 'node:crypto';
import { AppError } from '../lib/errors.ts';

/**
 * The providers people can sign in with. "cognitoName" is the provider's name in the user
 * pool, which Cognito also puts at the start of a federated username. Adding one means an
 * entry here and its settings in infra/modules/auth; linking does not change.
 */
export const PROVIDERS = [{ id: 'amazon', cognitoName: 'LoginWithAmazon' }] as const;

export type Provider = (typeof PROVIDERS)[number];

/** The provider a sign-in came from, or nothing for a password sign-in. */
export function providerOf(username: string | undefined): Provider | undefined {
  // Cognito may change the letter case of the name.
  const name = username?.toLowerCase();
  return PROVIDERS.find((one) => name?.startsWith(`${one.cognitoName.toLowerCase()}_`));
}

/** Passed with a confirmation that only proves an address, so no record is written. */
export const PROVE_ADDRESS = 'prove-address';

export interface Account {
  username: string;
  /** The permanent ID, which a sign-in token calls "sub". */
  userId: string;
  /** "external" is federated: it has no password. */
  status: 'external' | 'unconfirmed' | 'confirmed';
  /** The address of a password account. */
  email?: string | undefined;
  /** The address the provider gave. It is not proven. */
  providerEmail?: string | undefined;
  name?: string | undefined;
  /** The provider identities this account can be reached with. */
  identities: { provider: string; userId: string }[];
}

export interface Accounts {
  /** By username, or by the address of a password account. */
  get(username: string): Promise<Account | undefined>;
  /** Whether a password account at this address has been confirmed. */
  hasPasswordAccount(email: string): Promise<boolean>;
  /** Emails a code, by starting a temporary sign-up whose password nobody knows. */
  sendCode(email: string): Promise<void>;
  /** Confirms that sign-up. The caller must delete the account straight after. */
  confirmCode(email: string, code: string): Promise<void>;
  delete(username: string): Promise<void>;
  /** Attaches a provider identity to a password account. */
  link(username: string, provider: Provider, providerUserId: string): Promise<void>;
}

const tooMany = () =>
  new AppError(429, 'too_many_requests', 'Too many tries. Wait a while, then try again.');
const wrongCode = () => new AppError(400, 'invalid_request', 'That code did not work.');
const notNow = () => new AppError(409, 'conflict', 'This cannot be done now.');

const LIMITS = {
  LimitExceededException: tooMany,
  TooManyRequestsException: tooMany,
  TooManyFailedAttemptsException: tooMany,
};
const SENDING: Record<string, () => AppError> = {
  ...LIMITS,
  CodeDeliveryFailureException: tooMany,
  // The address now has a confirmed account, or sign-up was refused.
  InvalidParameterException: notNow,
  NotAuthorizedException: notNow,
  UserLambdaValidationException: notNow,
};
const CONFIRMING: Record<string, () => AppError> = {
  ...LIMITS,
  CodeMismatchException: wrongCode,
  ExpiredCodeException: wrongCode,
  UserNotFoundException: wrongCode,
  NotAuthorizedException: notNow,
  AliasExistsException: notNow,
};

const nameOf = (error: unknown) => (error instanceof Error ? error.name : '');

/** Turns a refusal Cognito is expected to make into the answer to give. */
async function expecting(known: Record<string, () => AppError>, call: () => Promise<unknown>) {
  try {
    await call();
  } catch (error) {
    throw known[nameOf(error)]?.() ?? error;
  }
}

function identitiesIn(text: string | undefined): Account['identities'] {
  if (!text) return [];
  const all = JSON.parse(text) as { providerName?: unknown; userId?: unknown }[];
  return all.map((one) => ({ provider: String(one.providerName), userId: String(one.userId) }));
}

/** An account as Cognito describes it, when asked for or in its list. */
export function accountFrom(
  username: string | undefined,
  userStatus: string | undefined,
  userAttributes: { Name?: string | undefined; Value?: string | undefined }[] | undefined,
): Account {
  const attributes = new Map(userAttributes?.map((one) => [one.Name, one.Value]));
  const userId = attributes.get('sub');
  if (!username || !userId) throw new Error('Cognito returned an account with no ID.');
  const email = attributes.get('email');
  const providerEmail = attributes.get('custom:provider_email');
  const name = attributes.get('name');
  return {
    username,
    userId,
    status:
      userStatus === 'EXTERNAL_PROVIDER'
        ? 'external'
        : userStatus === 'UNCONFIRMED'
          ? 'unconfirmed'
          : 'confirmed',
    ...(email ? { email } : {}),
    ...(providerEmail ? { providerEmail } : {}),
    ...(name ? { name } : {}),
    identities: identitiesIn(attributes.get('identities')),
  };
}

export function createCognitoAccounts(options: {
  client: CognitoIdentityProviderClient;
  userPoolId: string;
  clientId: string;
}): Accounts {
  const { client, userPoolId: UserPoolId, clientId: ClientId } = options;

  return {
    async get(username) {
      let user;
      try {
        user = await client.send(new AdminGetUserCommand({ UserPoolId, Username: username }));
      } catch (error) {
        if (nameOf(error) === 'UserNotFoundException') return undefined;
        throw error;
      }
      return accountFrom(user.Username, user.UserStatus, user.UserAttributes);
    },

    async hasPasswordAccount(email) {
      // The address goes inside quotes in the filter, so it must not be able to end them.
      const quoted = email.replace(/["\\]/g, '\\$&');
      const { Users = [] } = await client.send(
        new ListUsersCommand({ UserPoolId, Filter: `email = "${quoted}"`, Limit: 10 }),
      );
      return Users.some(
        (one) => one.UserStatus !== 'UNCONFIRMED' && one.UserStatus !== 'EXTERNAL_PROVIDER',
      );
    },

    async sendCode(email) {
      await expecting(SENDING, async () => {
        try {
          await client.send(
            new SignUpCommand({
              ClientId,
              Username: email,
              // Never stored or shown. The ending satisfies any password rule.
              Password: `${randomBytes(32).toString('base64url')}aA1!`,
              UserAttributes: [{ Name: 'email', Value: email }],
            }),
          );
        } catch (error) {
          // A sign-up that was never finished: its code can be sent again.
          if (nameOf(error) !== 'UsernameExistsException') throw error;
          await client.send(new ResendConfirmationCodeCommand({ ClientId, Username: email }));
        }
      });
    },

    async confirmCode(email, code) {
      await expecting(CONFIRMING, () =>
        client.send(
          new ConfirmSignUpCommand({
            ClientId,
            Username: email,
            ConfirmationCode: code,
            ClientMetadata: { purpose: PROVE_ADDRESS },
          }),
        ),
      );
    },

    async delete(username) {
      await client.send(new AdminDeleteUserCommand({ UserPoolId, Username: username }));
    },

    async link(username, provider, providerUserId) {
      await client.send(
        new AdminLinkProviderForUserCommand({
          UserPoolId,
          DestinationUser: { ProviderName: 'Cognito', ProviderAttributeValue: username },
          SourceUser: {
            ProviderName: provider.cognitoName,
            ProviderAttributeName: 'Cognito_Subject',
            ProviderAttributeValue: providerUserId,
          },
        }),
      );
    },
  };
}
