// OWNER ONLY. Manages the email addresses allowed to sign up, using your AWS sign-in
// (constitution II.6). Agents must not run this. See
// specs/001-walking-skeleton/contracts/operations.md.
//
//   npm run emails -- add dev <address>
//   npm run emails -- remove dev <address>
//   npm run emails -- list dev
//
// Set AWS_PROFILE first. Addresses are personal data: they are shown in your terminal and
// written to no file. Your shell may still keep the typed command in its history.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { pathToFileURL } from 'node:url';
import {
  createApprovedEmailsStore,
  normalizeEmail,
  type ApprovedEmailsStore,
} from '../apps/api/src/data/approved-emails.ts';

export type Command =
  | { action: 'add' | 'remove'; environment: 'dev'; email: string }
  | { action: 'list'; environment: 'dev' };

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  openStore(tableName: string): ApprovedEmailsStore;
  log(line: string): void;
}

const USAGE = 'Usage: npm run emails -- add|remove dev <address>, or: npm run emails -- list dev';

// One "@", a dot in the domain, and no spaces or list punctuation. This catches typing
// mistakes. Cognito does the real check when the person verifies the address.
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

export function parseCommand(args: string[]): Command {
  const [action, environment, address, ...extra] = args;
  // Only dev is deployed in this feature.
  if (environment !== 'dev' || extra.length > 0) throw new Error(USAGE);

  if (action === 'list' && address === undefined) return { action, environment };
  if ((action === 'add' || action === 'remove') && address !== undefined) {
    const email = normalizeEmail(address);
    if (!EMAIL.test(email)) throw new Error(`That is not an email address.\n${USAGE}`);
    return { action, environment, email };
  }
  throw new Error(USAGE);
}

function checkEnvironment(deps: Deps): void {
  // Pipeline logs are public.
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('Approved addresses are managed by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal, without redirecting output.');
  }
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
}

export async function runEmails(args: string[], deps: Deps): Promise<void> {
  const command = parseCommand(args);
  checkEnvironment(deps);
  const tableName = `hs-ssom-${command.environment}-approved-emails`;
  const store = deps.openStore(tableName);

  try {
    if (command.action === 'add') {
      const { email } = await store.add(command.email);
      deps.log(`Added ${email}.`);
    } else if (command.action === 'remove') {
      if (await store.remove(command.email)) {
        deps.log(`Removed ${command.email}.`);
        deps.log('The list is checked only at sign-up: an account already created is still there.');
      } else {
        deps.log(`${command.email} was not on the list.`);
      }
    } else {
      const entries = await store.list();
      if (entries.length === 0) deps.log('No approved addresses.');
      for (const { email, addedAt } of entries) deps.log(`${email}  ${addedAt}`);
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'ResourceNotFoundException') {
      throw new Error(
        `The table ${tableName} was not found. It exists after the release that creates ` +
          'it. Also check that AWS_PROFILE and its Region are for this project.',
        { cause: error },
      );
    }
    throw error;
  }
}

async function main(): Promise<void> {
  let client: DynamoDBClient | undefined;
  try {
    await runEmails(process.argv.slice(2), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      openStore(tableName) {
        // The Region and sign-in come from the AWS profile.
        client = new DynamoDBClient({});
        return createApprovedEmailsStore({
          client: DynamoDBDocumentClient.from(client),
          tableName,
        });
      },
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
