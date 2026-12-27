// OWNER ONLY. The two steps on your computer for "Continue with Amazon"
// (docs/amazon-sign-in.md). Agents must not run "amazon:credentials" (constitution II.6,
// VI.2).
//
//   npm run amazon:addresses [-- prod]     prints the two addresses to enter in Amazon's console
//   npm run amazon:credentials [-- prod]   stores the ID and secret that Amazon gives you
//
// Without "prod" it works on dev. What you type is not shown, is saved nowhere on this
// computer, and goes only to two encrypted entries in that environment's Parameter Store.
// OpenTofu creates the entries.
import { GetParameterCommand, PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { confirmProduction, toEnvironment, type Environment } from './owner.ts';
import { askHidden } from './test-users.ts';

const names = (environment: Environment) => ({
  id: `/hs-ssom/${environment}/amazon/client-id`,
  secret: `/hs-ssom/${environment}/amazon/client-secret`,
});

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  /** Asks for production's name; what is typed is shown. */
  ask(question: string): Promise<string>;
  /** What is typed is not shown. */
  askHidden(question: string): Promise<string>;
  /** Runs a command from the repository root and returns what it prints. */
  run(command: string, args: string[]): { status: number | null; stdout: string };
  exists(name: string): Promise<boolean>;
  put(name: string, value: string): Promise<void>;
  log(line: string): void;
}

function parse(args: string[]): {
  command: 'addresses' | 'credentials';
  environment: Environment;
} {
  const [command, word = 'dev'] = args;
  const environment = toEnvironment(word);
  // Nothing else is accepted, so that a secret is never typed on the command line.
  if (args.length > 2 || !environment || (command !== 'addresses' && command !== 'credentials')) {
    throw new Error(
      'Use npm run amazon:addresses or npm run amazon:credentials, with "-- prod" for production.',
    );
  }
  return { command, environment };
}

export const parseCommand = (args: string[]) => parse(args).command;
export const parseEnvironment = (args: string[]) => parse(args).environment;

function checkEnvironment(deps: Deps): void {
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('This is run by the owner only, never in CI, whose logs are public.');
  }
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
}

export function showAddresses(deps: Deps, environment: Environment = 'dev'): void {
  checkEnvironment(deps);
  const read = deps.run('tofu', [`-chdir=infra/envs/${environment}`, 'output', '-json']);
  const outputs =
    read.status === 0
      ? (JSON.parse(read.stdout) as Record<string, { value?: unknown } | undefined>)
      : {};
  const address = outputs.auth_domain?.value;
  if (typeof address !== 'string' || address === '') {
    throw new Error(
      `Could not read ${environment}'s sign-in address. Sign in with "aws login --profile hs-ssom", ` +
        'and see docs/amazon-sign-in.md. Nothing was changed.',
    );
  }
  deps.log(`Enter these in Amazon's console, and nowhere public:

  Allowed Origins:      ${address}
  Allowed Return URLs:  ${address}/oauth2/idpresponse`);
}

/** Pasting can add spaces or a line end around a value, never inside it. */
function checkValue(typed: string): string {
  const value = typed.trim();
  if (value === '' || value === 'not-set' || /\s/.test(value)) {
    throw new Error(
      'That is not a value from Amazon: it is empty or has a space. Nothing was stored.',
    );
  }
  return value;
}

export async function storeCredentials(
  deps: Deps,
  environment: Environment = 'dev',
): Promise<void> {
  checkEnvironment(deps);
  if (!deps.isTTY) throw new Error('Run this yourself in an interactive terminal.');
  const { id: idName, secret: secretName } = names(environment);
  for (const name of [idName, secretName]) {
    if (!(await deps.exists(name))) {
      throw new Error(`${name} does not exist. It is created by a release or a rebuild.`);
    }
  }
  if (environment === 'prod') {
    await confirmProduction(
      deps,
      "This stores production's Amazon ID and secret, replacing any that are there.",
    );
  }

  deps.log('Paste each value from the security profile. Nothing will show as you do.');
  const id = checkValue(await deps.askHidden('Client ID: '));
  const secret = checkValue(await deps.askHidden('Client Secret: '));
  if (id === secret) {
    throw new Error('The same value was given twice. Nothing was stored.');
  }

  for (const [name, value] of [
    [idName, id],
    [secretName, secret],
  ] as const) {
    try {
      await deps.put(name, value);
    } catch (error) {
      // AWS's message could repeat what was sent, so only the kind of error is passed on.
      // eslint-disable-next-line preserve-caught-error -- see above
      throw new Error(`Could not save ${name}: ${(error as Error).name}. Run this again.`);
    }
  }
  deps.log('Stored. A release is needed before the site uses them.');
}

async function main(): Promise<void> {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  // Both environments are in this Region; the sign-in comes from the AWS profile.
  const client = new SSMClient({ region: 'us-east-2' });
  const deps: Deps = {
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
    run(command, args) {
      const result = spawnSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      return { status: result.status, stdout: result.stdout ?? '' };
    },
    async exists(name) {
      try {
        // Without decryption: only whether it is there.
        await client.send(new GetParameterCommand({ Name: name }));
        return true;
      } catch (error) {
        if ((error as Error).name === 'ParameterNotFound') return false;
        throw new Error(`Could not check ${name}: ${(error as Error).name}. Check the sign-in.`, {
          cause: error,
        });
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
  };
  try {
    const { command, environment } = parse(process.argv.slice(2));
    if (command === 'addresses') showAddresses(deps, environment);
    else await storeCredentials(deps, environment);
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
