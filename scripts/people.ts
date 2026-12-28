// OWNER ONLY for dev and prod: reads and changes people's records with your AWS sign-in
// (constitution II.6). Agents must not run this. See docs/operations.md "People" and
// docs/specs/014-production/contracts/commands.md.
//
//   npm run people -- dev import                every confirmed account gets a record
//   npm run people -- dev make-admin <address>
//   npm run people -- dev show <address>
//   npm run people -- local make-admin          for "npm run dev", with no AWS sign-in
//
// On prod, "import", "make-admin", and "show" work too, and:
//
//   npm run people -- prod create-owner <address>   your account, while sign-up is closed
//   npm run people -- prod allow-amazon <address>   one new Amazon account, for 15 minutes
//
// Each command that changes prod first makes you type "prod". Set AWS_PROFILE first.
// Addresses are personal data: they are shown in your terminal and written to no file.
import {
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  ListUserPoolsCommand,
  ListUsersCommand,
  paginateListUsers,
} from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { normalizeEmail } from '../apps/api/src/data/approved-emails.ts';
import { createPeopleStore, type OwnerPeopleStore } from '../apps/api/src/data/people.ts';
import { confirmProduction, toEnvironment, type Environment } from './owner.ts';

export type Command =
  | { target: Environment; action: 'import' }
  | { target: Environment; action: 'make-admin' | 'show'; email: string }
  | { target: 'prod'; action: 'create-owner' | 'allow-amazon'; email: string }
  | { target: 'local'; action: 'make-admin' };

type Target = Command['target'];

export interface Account {
  userId: string;
  email: string;
}

/** A password account of production's user pool, as the owner's commands need it. */
export interface OwnerAccounts {
  /** The account that signs in with the address, or nothing. */
  find(
    email: string,
  ): Promise<{ userId: string; passwordWorks: boolean; verified: boolean } | undefined>;
  /** Makes one with the address verified. Cognito emails it a temporary password. */
  create(email: string): Promise<{ userId: string }>;
  /** Without this, resetting the password would not work. */
  verify(email: string): Promise<void>;
  exists(userId: string): Promise<boolean>;
}

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  /** Asks for production's name. */
  ask(question: string): Promise<string>;
  openStore(
    target: Target,
  ): Pick<
    OwnerPeopleStore,
    | 'createIfAbsent'
    | 'findByEmail'
    | 'makeAdministrator'
    | 'listByStatus'
    | 'allByEmail'
    | 'retire'
    | 'allowSignUp'
    | 'permitValid'
  >;
  /** The verified accounts in the environment's user pool. */
  confirmedAccounts(environment: Environment): Promise<Account[]>;
  /** Production's user pool. */
  ownerAccounts(): Promise<OwnerAccounts>;
  log(line: string): void;
}

const USAGE =
  'Usage: npm run people -- dev|prod import|make-admin <address>|show <address>, ' +
  'or: npm run people -- prod create-owner <address>|allow-amazon <address>, ' +
  'or: npm run people -- local make-admin';
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
// The address that the local server gives the people it records.
const LOCAL_ADDRESS = '@local.invalid';

export function parseCommand(args: string[]): Command {
  const [target, action, address, ...extra] = args;
  if (extra.length > 0) throw new Error(USAGE);

  const environment = toEnvironment(target);
  if (address === undefined) {
    if (environment && action === 'import') return { target: environment, action };
    if (target === 'local' && action === 'make-admin') return { target, action };
    throw new Error(USAGE);
  }
  const email = () => {
    const normalized = normalizeEmail(address);
    if (!EMAIL.test(normalized)) throw new Error(`That is not an email address.\n${USAGE}`);
    return normalized;
  };
  if (environment && (action === 'make-admin' || action === 'show')) {
    return { target: environment, action, email: email() };
  }
  if (environment === 'prod' && (action === 'create-owner' || action === 'allow-amazon')) {
    return { target: environment, action, email: email() };
  }
  throw new Error(USAGE);
}

function checkEnvironment(deps: Deps): void {
  // Pipeline logs are public.
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('People are managed by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal, without redirecting output.');
  }
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
}

export async function runPeople(args: string[], deps: Deps): Promise<void> {
  try {
    await run(args, deps);
  } catch (error) {
    if (error instanceof Error && error.name === 'ResourceNotFoundException') {
      throw new Error(
        'The people table was not found. In dev and prod it exists after the release that ' +
          'creates it (also check that AWS_PROFILE and its Region are for this project). ' +
          'Locally, "npm run dev" creates it.',
        { cause: error },
      );
    }
    throw error;
  }
}

async function run(args: string[], deps: Deps): Promise<void> {
  const command = parseCommand(args);
  // The local database holds made-up data, so it needs no such care.
  if (command.target !== 'local') checkEnvironment(deps);
  const store = deps.openStore(command.target);

  if (command.target === 'local') {
    const people = [
      ...(await store.listByStatus('new')),
      ...(await store.listByStatus('approved')),
    ].filter((person) => person.email.endsWith(LOCAL_ADDRESS));
    if (people.length === 0) {
      throw new Error('Nobody is recorded yet. Run "npm run dev", sign in, then run this again.');
    }
    for (const { userId } of people) await store.makeAdministrator(userId, 'owner');
    deps.log(`Local administrators: ${people.length}.`);
    return;
  }

  if (command.action === 'import') {
    const accounts = await deps.confirmedAccounts(command.target);
    // On dev they could already use the site, so they keep that. On prod they wait.
    const standing =
      command.target === 'prod'
        ? ({ status: 'waiting', roles: [] } as const)
        : ({ status: 'approved', roles: ['guest'] } as const);
    if (command.target === 'prod') {
      await confirmProduction(
        deps,
        `This adds a record, waiting and with no role, for each of the ${accounts.length} ` +
          'confirmed accounts that has none.',
      );
    }
    let added = 0;
    for (const account of accounts) {
      const { status, roles } = standing;
      if (await store.createIfAbsent({ ...account, status, roles: [...roles] })) added += 1;
    }
    deps.log(`Added ${added} of ${accounts.length} confirmed accounts. The others had a record.`);
    return;
  }

  if (command.action === 'create-owner') {
    await createOwner(command.email, store, deps);
    return;
  }
  if (command.action === 'allow-amazon') {
    await allowAmazon(command.email, store, deps);
    return;
  }

  const person = await store.findByEmail(command.email);
  if (!person) {
    throw new Error(
      'No record has that address. For an account made before records existed, run ' +
        `"npm run people -- ${command.target} import" first.`,
    );
  }
  if (command.action === 'make-admin') {
    if (command.target === 'prod') {
      await confirmProduction(deps, `This makes ${command.email} an administrator.`);
    }
    const changed = await store.makeAdministrator(person.userId, 'owner');
    deps.log(
      changed
        ? `${command.email} is now an administrator.`
        : `${command.email} is already an administrator.`,
    );
    return;
  }
  deps.log(`Address: ${person.email}`);
  deps.log(`Account ID: ${person.userId}`);
  deps.log(`Name: ${person.name ?? '(none)'}`);
  deps.log(`Status: ${person.status}`);
  deps.log(`Roles: ${person.roles.join(', ') || '(none)'}`);
  deps.log(`Recorded: ${person.createdAt}`);
  if (command.target === 'prod') {
    const valid = await store.permitValid(command.email);
    deps.log(`Sign-up permit: ${valid ? 'valid' : 'none'}`);
  }
}

type Store = ReturnType<Deps['openStore']>;

/**
 * The owner's account while sign-up is closed. Each step first looks at what is there, so a
 * run that stopped is finished by running it again.
 */
async function createOwner(email: string, store: Store, deps: Deps): Promise<void> {
  const accounts = await deps.ownerAccounts();
  await confirmProduction(
    deps,
    `This makes an account for ${email} if there is none, which emails it a temporary ` +
      'password, and a record that waits for approval. A record of an account that is gone ' +
      'is suspended and loses its roles.',
  );

  const account = await accounts.find(email);
  let userId = account?.userId;
  if (!account) {
    ({ userId } = await accounts.create(email));
    deps.log('Made the account. A temporary password was emailed to it.');
  } else if (!account.verified) {
    await accounts.verify(email);
    deps.log('Marked the address of the account as verified.');
  } else {
    deps.log('The account is there already.');
  }
  if (!userId) throw new Error('Cognito gave no ID for the account.');

  for (const older of await store.allByEmail(email)) {
    if (older.userId === userId || (await accounts.exists(older.userId))) continue;
    if (await store.retire(older.userId, 'owner')) {
      deps.log('Suspended an older record, whose account is gone, and took its roles.');
    }
  }

  const added = await store.createIfAbsent({ userId, email, status: 'waiting', roles: [] });
  deps.log(added ? 'Added the record.' : 'The record is there already.');
  deps.log(`Sign in with the emailed password, then: npm run people -- prod make-admin ${email}`);
}

/** Connecting Amazon to an account needs a record and a password that works. */
async function allowAmazon(email: string, store: Store, deps: Deps): Promise<void> {
  const account = await (await deps.ownerAccounts()).find(email);
  const person = (await store.allByEmail(email)).find((one) => one.userId === account?.userId);
  if (!account?.passwordWorks || !person) {
    throw new Error(
      'Refused: the address must belong to a person with a record and a password that works. ' +
        'Run create-owner, sign in with the emailed password, then run this again.',
    );
  }
  await confirmProduction(
    deps,
    `This lets one new Amazon account with ${email} be made in the next 15 minutes.`,
  );
  await store.allowSignUp(email);
  deps.log('Allowed for 15 minutes. Choose Continue with Amazon now, then connect it.');
}

async function userPoolId(
  client: CognitoIdentityProviderClient,
  environment: Environment,
): Promise<string> {
  const name = `hs-ssom-${environment}-users`;
  const { UserPools = [] } = await client.send(new ListUserPoolsCommand({ MaxResults: 60 }));
  const pools = UserPools.filter((pool) => pool.Name === name);
  const id = pools.length === 1 ? pools[0]?.Id : undefined;
  if (!id) throw new Error(`Expected one user pool named ${name}. Check AWS_PROFILE.`);
  return id;
}

export function createOwnerAccounts(
  client: CognitoIdentityProviderClient,
  UserPoolId: string,
): OwnerAccounts {
  const valueOf = (attributes: { Name?: string; Value?: string }[] | undefined, name: string) =>
    attributes?.find((one) => one.Name === name)?.Value;
  return {
    async find(email) {
      try {
        const user = await client.send(new AdminGetUserCommand({ UserPoolId, Username: email }));
        const userId = valueOf(user.UserAttributes, 'sub');
        if (!userId) throw new Error('Cognito returned an account with no ID.');
        return {
          userId,
          passwordWorks: user.UserStatus === 'CONFIRMED' && user.Enabled === true,
          verified: valueOf(user.UserAttributes, 'email_verified') === 'true',
        };
      } catch (error) {
        if ((error as Error).name === 'UserNotFoundException') return undefined;
        throw error;
      }
    },
    async create(email) {
      const { User } = await client.send(
        new AdminCreateUserCommand({
          UserPoolId,
          Username: email,
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'email_verified', Value: 'true' },
          ],
          DesiredDeliveryMediums: ['EMAIL'],
        }),
      );
      const userId = valueOf(User?.Attributes, 'sub');
      if (!userId) throw new Error('Cognito returned an account with no ID.');
      return { userId };
    },
    async verify(email) {
      await client.send(
        new AdminUpdateUserAttributesCommand({
          UserPoolId,
          Username: email,
          UserAttributes: [{ Name: 'email_verified', Value: 'true' }],
        }),
      );
    },
    async exists(userId) {
      // The ID goes inside quotes in the filter, so it must not be able to end them.
      const quoted = userId.replace(/["\\]/g, '\\$&');
      const { Users = [] } = await client.send(
        new ListUsersCommand({ UserPoolId, Filter: `sub = "${quoted}"`, Limit: 1 }),
      );
      return Users.length > 0;
    },
  };
}

async function confirmedAccounts(environment: Environment): Promise<Account[]> {
  // The Region and sign-in come from the AWS profile.
  const client = new CognitoIdentityProviderClient({});
  try {
    const UserPoolId = await userPoolId(client, environment);
    const accounts: Account[] = [];
    for await (const page of paginateListUsers(
      { client },
      { UserPoolId, Filter: 'cognito:user_status = "CONFIRMED"' },
    )) {
      for (const user of page.Users ?? []) {
        const value = (name: string) => user.Attributes?.find((one) => one.Name === name)?.Value;
        const userId = value('sub');
        const email = value('email');
        if (userId && email) accounts.push({ userId, email });
      }
    }
    return accounts;
  } finally {
    client.destroy();
  }
}

async function main(): Promise<void> {
  let client: DynamoDBClient | undefined;
  let cognito: CognitoIdentityProviderClient | undefined;
  try {
    await runPeople(process.argv.slice(2), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      openStore(target) {
        // Locally: DynamoDB Local with made-up credentials, which cannot reach AWS.
        client = new DynamoDBClient(
          target === 'local'
            ? {
                endpoint: 'http://127.0.0.1:8000',
                region: 'us-east-2',
                credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
              }
            : {},
        );
        return createPeopleStore({
          client: DynamoDBDocumentClient.from(client),
          tableName: `hs-ssom-${target}-people`,
        });
      },
      async ask(question) {
        const readline = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await readline.question(question);
        } finally {
          readline.close();
        }
      },
      confirmedAccounts,
      async ownerAccounts() {
        cognito = new CognitoIdentityProviderClient({});
        return createOwnerAccounts(cognito, await userPoolId(cognito, 'prod'));
      },
      log: (line) => console.log(line),
    });
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  } finally {
    client?.destroy();
    cognito?.destroy();
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
