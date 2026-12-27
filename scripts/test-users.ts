// OWNER ONLY. Stores the two test users' sign-in details in Parameter Store with your AWS
// sign-in (constitution II.6, VI.2). Agents must not run this.
//
//   npm run test-users -- dev
//
// It asks for the passwords without showing them and saves them nowhere else. The two
// addresses are remembered in a file on this computer that Git ignores, because the
// repository is public. The entries must already exist: OpenTofu creates them.
import { GetParameterCommand, PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizeEmail } from '../apps/api/src/data/approved-emails.ts';
import { refuseProduction } from './owner.ts';

export const ADDRESS_FILE = 'test-users.local.json';

const NUMBERS = ['1', '2'] as const;
const parameterName = (number: string) => `/hs-ssom/dev/test-users/${number}`;
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
// The user pool's rule (data-model.md "User.Password").
const MINIMUM_LENGTH = 12;

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  ask(question: string): Promise<string>;
  /** Like "ask", but what is typed is not shown. */
  askHidden(question: string): Promise<string>;
  /** File paths are relative to the repository root. Undefined when there is no file. */
  readFile(path: string): string | undefined;
  writeFile(path: string, text: string): void;
  exists(name: string): Promise<boolean>;
  put(name: string, value: string): Promise<void>;
  log(line: string): void;
}

export function parseEnvironment(args: string[]): 'dev' {
  refuseProduction(args, 'test-users');
  // Nothing else is accepted, so that a password is never typed on the command line.
  if (args.length !== 1 || args[0] !== 'dev') {
    throw new Error('Only dev is supported: npm run test-users -- dev');
  }
  return 'dev';
}

function checkEnvironment(deps: Deps): void {
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('Test users are set by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal.');
  }
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
}

function checkAddresses(values: unknown[]): [string, string] {
  const [first, second] = values.map((value) =>
    typeof value === 'string' ? normalizeEmail(value) : '',
  );
  if (!first || !second || !EMAIL.test(first) || !EMAIL.test(second)) {
    throw new Error(`Each test user needs an email address (${ADDRESS_FILE}).`);
  }
  if (first === second) throw new Error('The two test users need two different addresses.');
  return [first, second];
}

async function addresses(deps: Deps): Promise<[string, string]> {
  const text = deps.readFile(ADDRESS_FILE);
  if (text !== undefined) {
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`${ADDRESS_FILE} is not valid JSON. Fix or delete it.`);
    }
    return checkAddresses(NUMBERS.map((number) => entry?.[number]));
  }

  const typed: string[] = [];
  for (const number of NUMBERS) typed.push(await deps.ask(`Email of test user ${number}: `));
  const [first, second] = checkAddresses(typed);
  deps.writeFile(ADDRESS_FILE, `${JSON.stringify({ '1': first, '2': second }, null, 2)}\n`);
  return [first, second];
}

function checkPassword(password: string): string {
  if (password.length < MINIMUM_LENGTH) {
    throw new Error(`A password needs at least ${MINIMUM_LENGTH} characters. Nothing was saved.`);
  }
  if (password !== password.trim()) {
    throw new Error('A password cannot start or end with a space. Nothing was saved.');
  }
  return password;
}

async function typedTwice(deps: Deps, first: string): Promise<string> {
  checkPassword(first);
  if ((await deps.askHidden('Type it again: ')) !== first) {
    throw new Error('The two entries do not match. Nothing was saved.');
  }
  return first;
}

export async function setTestUsers(deps: Deps): Promise<void> {
  checkEnvironment(deps);
  const emails = await addresses(deps);
  deps.log(`Test user 1: ${emails[0]}\nTest user 2: ${emails[1]}`);

  for (const number of NUMBERS) {
    if (!(await deps.exists(parameterName(number)))) {
      throw new Error(
        `${parameterName(number)} does not exist. It is created by a release or a rebuild.`,
      );
    }
  }

  deps.log('Use passwords you use nowhere else: code on a pull request can read them.');
  const one = await typedTwice(deps, await deps.askHidden('Password for test user 1: '));
  const other = await deps.askHidden('Password for test user 2 (Enter for the same one): ');
  const two = other === '' ? one : await typedTwice(deps, other);

  for (const [index, password] of [one, two].entries()) {
    const name = parameterName(NUMBERS[index] as string);
    try {
      await deps.put(name, JSON.stringify({ email: emails[index], password }));
    } catch (error) {
      // AWS's message could repeat what was sent, so only the kind of error is passed on.
      // eslint-disable-next-line preserve-caught-error -- see above
      throw new Error(`Could not save ${name}: ${(error as Error).name}. Run this again.`);
    }
    deps.log(`saved ${name}`);
  }
  deps.log(`
Both users are stored. Each must also be signed up on the site with the same password,
and approved as a guest (docs/setup.md "Test users").`);
}

/** The command: the environment is refused before anything is read or asked. */
export async function runTestUsers(args: string[], deps: Deps): Promise<void> {
  parseEnvironment(args);
  await setTestUsers(deps);
}

export async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  // The terminal's echo goes to a stream that discards it.
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({ input: process.stdin, output: silent, terminal: true });
  readline.on('SIGINT', () => process.exit(130));
  try {
    return await readline.question('');
  } finally {
    readline.close();
    process.stdout.write('\n');
  }
}

async function main(): Promise<void> {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  // The Region is dev's; the sign-in comes from the AWS profile.
  const client = new SSMClient({ region: 'us-east-2' });
  try {
    await runTestUsers(process.argv.slice(2), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      async ask(question) {
        const readline = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await readline.question(question);
        } finally {
          readline.close();
        }
      },
      askHidden,
      readFile(path) {
        const full = join(root, path);
        return existsSync(full) ? readFileSync(full, 'utf8') : undefined;
      },
      writeFile: (path, text) => writeFileSync(join(root, path), text),
      async exists(name) {
        try {
          // Without decryption: only whether it is there.
          await client.send(new GetParameterCommand({ Name: name }));
          return true;
        } catch (error) {
          if ((error as Error).name === 'ParameterNotFound') return false;
          throw new Error(
            `Could not check ${name}: ${(error as Error).name}. Check the AWS sign-in.`,
            { cause: error },
          );
        }
      },
      async put(name, value) {
        // The default key for SecureString is the free AWS-managed one, as OpenTofu set it.
        await client.send(
          new PutParameterCommand({
            Name: name,
            Value: value,
            Type: 'SecureString',
            Overwrite: true,
          }),
        );
      },
      log: (line) => console.log(line),
    });
  } catch (error) {
    console.error(`\n${(error as Error).message}`);
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
