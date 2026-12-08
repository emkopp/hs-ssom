// OWNER ONLY for dev: reads and changes people's records with your AWS sign-in
// (constitution II.6). Agents must not run this. See docs/operations.md "People".
//
//   npm run people -- dev import                every confirmed account gets a record
//   npm run people -- dev make-admin <address>
//   npm run people -- dev show <address>
//   npm run people -- local make-admin          for "npm run dev", with no AWS sign-in
//
// Set AWS_PROFILE first for dev. Addresses are personal data: they are shown in your
// terminal and written to no file.
import {
  CognitoIdentityProviderClient,
  ListUserPoolsCommand,
  paginateListUsers,
} from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { pathToFileURL } from 'node:url';
import { normalizeEmail } from '../apps/api/src/data/approved-emails.ts';
import { createPeopleStore, type PeopleStore } from '../apps/api/src/data/people.ts';

export type Command =
  | { target: 'dev'; action: 'import' }
  | { target: 'dev'; action: 'make-admin' | 'show'; email: string }
  | { target: 'local'; action: 'make-admin' };

type Target = Command['target'];

export interface Account {
  userId: string;
  email: string;
}

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  openStore(
    target: Target,
  ): Pick<PeopleStore, 'createIfAbsent' | 'findByEmail' | 'makeAdministrator' | 'listByStatus'>;
  /** The verified accounts in dev's user pool. */
  confirmedAccounts(): Promise<Account[]>;
  log(line: string): void;
}

const USAGE =
  'Usage: npm run people -- dev import|make-admin <address>|show <address>, ' +
  'or: npm run people -- local make-admin';
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
// The address that the local server gives the people it records.
const LOCAL_ADDRESS = '@local.invalid';

export function parseCommand(args: string[]): Command {
  const [target, action, address, ...extra] = args;
  if (extra.length > 0) throw new Error(USAGE);

  if (address === undefined) {
    if (target === 'dev' && action === 'import') return { target, action };
    if (target === 'local' && action === 'make-admin') return { target, action };
  } else if (target === 'dev' && (action === 'make-admin' || action === 'show')) {
    const email = normalizeEmail(address);
    if (!EMAIL.test(email)) throw new Error(`That is not an email address.\n${USAGE}`);
    return { target, action, email };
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
        'The people table was not found. In dev it exists after the release that creates ' +
          'it (also check that AWS_PROFILE and its Region are for this project). Locally, ' +
          '"npm run dev" creates it.',
        { cause: error },
      );
    }
    throw error;
  }
}

async function run(args: string[], deps: Deps): Promise<void> {
  const command = parseCommand(args);
  // The local database holds made-up data, so it needs no such care.
  if (command.target === 'dev') checkEnvironment(deps);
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
    const accounts = await deps.confirmedAccounts();
    let added = 0;
    for (const account of accounts) {
      // They could already use the site, so they keep that: approved guests.
      if (await store.createIfAbsent({ ...account, status: 'approved', roles: ['guest'] })) {
        added += 1;
      }
    }
    deps.log(`Added ${added} of ${accounts.length} confirmed accounts. The others had a record.`);
    return;
  }

  const person = await store.findByEmail(command.email);
  if (!person) {
    throw new Error(
      'No record has that address. For an account made before records existed, run ' +
        '"npm run people -- dev import" first.',
    );
  }
  if (command.action === 'make-admin') {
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
}

async function confirmedAccounts(): Promise<Account[]> {
  // The Region and sign-in come from the AWS profile.
  const client = new CognitoIdentityProviderClient({});
  try {
    const { UserPools = [] } = await client.send(new ListUserPoolsCommand({ MaxResults: 60 }));
    const pools = UserPools.filter((pool) => pool.Name === 'hs-ssom-dev-users');
    if (pools.length !== 1) {
      throw new Error('Expected one user pool named hs-ssom-dev-users. Check AWS_PROFILE.');
    }
    const accounts: Account[] = [];
    for await (const page of paginateListUsers(
      { client },
      { UserPoolId: pools[0]!.Id, Filter: 'cognito:user_status = "CONFIRMED"' },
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
      confirmedAccounts,
      log: (line) => console.log(line),
    });
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  } finally {
    client?.destroy();
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
