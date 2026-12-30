// What the owner's commands share. For all of them: which environment a command acts on, the
// refusal of those that never run on prod, and the typed name that a change to production
// needs (docs/specs/014-production/contracts/commands.md). For dev's teardown and rebuild: the
// safety checks made before either touches AWS, and the plan, confirm, apply sequence.
// Also the finding of a bucket, whose name ends in characters that AWS adds.
// Agents must not run either command (constitution II.5, II.6).
import { ListBucketsCommand, type ListBucketsCommandOutput } from '@aws-sdk/client-s3';
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  /** Runs a command from the repository root. With capture, stdout is returned, not shown. */
  run(
    command: string,
    args: string[],
    options?: { capture?: boolean },
  ): { status: number | null; stdout: string };
  ask(question: string): Promise<string>;
  /** File paths are relative to the repository root. */
  exists(path: string): boolean;
  removeFile(path: string): void;
  log(line: string): void;
}

/**
 * The one bucket whose name begins so, or nothing when there is none. More than one is an
 * error: the commands must not choose between them.
 */
export async function findBucket(
  s3: { send(command: never): Promise<unknown> },
  prefix: string,
): Promise<string | undefined> {
  const { Buckets = [] } = (await s3.send(
    new ListBucketsCommand({ Prefix: prefix }) as never,
  )) as ListBucketsCommandOutput;
  if (Buckets.length > 1) {
    throw new Error(`Expected one bucket named ${prefix}…. Check AWS_PROFILE.`);
  }
  return Buckets[0]?.Name;
}

export const ENVIRONMENT_ROOT = 'infra/envs/dev';
const BUCKET_NAME = /^hs-ssom-tfstate-[0-9a-f]{10}$/;
const ALLOWED_VARIABLE = 'TF_VAR_alert_email';

export type Environment = 'dev' | 'prod';

/** The environment a word on the command line names, or nothing. */
export function toEnvironment(word: string | undefined): Environment | undefined {
  return word === 'dev' || word === 'prod' ? word : undefined;
}

/** The last words of every command that has no way to act on production. */
export const NEVER_PROD = 'This command never runs on prod';

/** For those commands: called before anything is read or asked. */
export function refuseProduction(args: string[], command: string): void {
  if (args.includes('prod')) {
    throw new Error(`Usage, on dev only: npm run ${command} -- dev. ${NEVER_PROD}`);
  }
}

/** What asking for production's name needs. */
export interface Asking {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  ask(question: string): Promise<string>;
  log(line: string): void;
}

/** A script must not be able to answer, and pipeline logs are public. */
export function checkKeyboard({ env, isTTY }: Pick<Asking, 'env' | 'isTTY'>): void {
  if (env.CI || env.GITHUB_ACTIONS) {
    throw new Error('This is run by the owner only, never in CI.');
  }
  if (!isTTY) {
    throw new Error('Run this yourself in an interactive terminal.');
  }
}

/** Says what the command will do, then stops unless the owner types "prod". */
export async function confirmProduction(deps: Asking, what: string): Promise<void> {
  checkKeyboard(deps);
  deps.log(what);
  await confirm(
    deps,
    'This changes production.',
    'prod',
    'Stopped: production was not named. Nothing was changed.',
  );
}

/** Only dev can be torn down or rebuilt by hand. */
export function parseTarget(args: string[], command: string): 'dev' {
  refuseProduction(args, command);
  if (args.length !== 1 || args[0] !== 'dev') {
    throw new Error(`Only dev is supported: npm run ${command} -- dev`);
  }
  return 'dev';
}

export function checkEnvironment(deps: Deps): void {
  const { env } = deps;
  checkKeyboard(deps);
  for (const name of ['AWS_PROFILE', 'TF_STATE_BUCKET', ALLOWED_VARIABLE]) {
    if (!env[name]) throw new Error(`Set ${name} for this run. Do not save it in a file.`);
  }
  if (!BUCKET_NAME.test(env.TF_STATE_BUCKET ?? '')) {
    throw new Error('TF_STATE_BUCKET is not a state bucket of this project.');
  }
  const unexpected = Object.keys(env).filter(
    (name) =>
      env[name] !== undefined &&
      (name === 'AWS_ACCESS_KEY_ID' ||
        name.startsWith('TF_CLI_ARGS') ||
        name === 'TF_WORKSPACE' ||
        name === 'TF_DATA_DIR' ||
        (name.startsWith('TF_VAR_') && name !== ALLOWED_VARIABLE)),
  );
  if (unexpected.length > 0) {
    throw new Error(
      `Unset these first, because they can change what runs: ${unexpected.join(', ')}`,
    );
  }
}

/** Runs a command that must succeed, and returns its output when captured. */
export function step(
  deps: Deps,
  what: string,
  command: string,
  args: string[],
  capture = false,
): string {
  const result = deps.run(command, args, { capture });
  if (result.status !== 0) throw new Error(`Stopped: ${what} failed.`);
  return result.stdout;
}

export function tofu(deps: Deps, what: string, args: string[], capture = false): string {
  return step(deps, what, 'tofu', [`-chdir=${ENVIRONMENT_ROOT}`, ...args], capture);
}

/**
 * OpenTofu loads override and variable files even when Git ignores them, so a "clean"
 * checkout could still apply something that was never reviewed.
 */
export function checkNoIgnoredFiles(deps: Deps): void {
  const ignored = step(
    deps,
    'listing files',
    'git',
    [
      'status',
      '--porcelain',
      '--ignored',
      '--untracked-files=all',
      '--',
      ENVIRONMENT_ROOT,
      'infra/modules',
    ],
    true,
  )
    .split('\n')
    .filter((line) => line.startsWith('!! '))
    .map((line) => line.slice(3).trim())
    // The downloaded providers, which the committed lock file checks.
    .filter((path) => !path.includes('/.terraform/'));
  if (ignored.length > 0) {
    throw new Error(`Remove these Git-ignored files first: ${ignored.join(', ')}`);
  }
}

/** Connects to dev's state, and returns the addresses of everything recorded in it. */
export function openState(deps: Deps): string[] {
  tofu(deps, 'connecting to the state', [
    'init',
    '-input=false',
    '-reconfigure',
    '-lockfile=readonly',
    `-backend-config=bucket=${deps.env.TF_STATE_BUCKET}`,
  ]);
  return listState(deps);
}

// An entry that only looks something up, such as "module.monitoring.data.aws_region.current".
// A module can itself be named "data", so only the part after the module names counts.
const DATA_SOURCE = /^(module\.[^.]+\.)*data\./;

export function listState(deps: Deps): string[] {
  return tofu(deps, 'reading the state', ['state', 'list'], true)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !DATA_SOURCE.test(line));
}

export type OwnDomain = { name: string; target: string } | 'none' | 'unreadable';

/**
 * Dev's own domain name and what its record must point at, from OpenTofu's outputs. It only
 * informs messages, so a failure to read it never stops a command.
 */
export function readOwnDomain(deps: Deps): OwnDomain {
  const result = deps.run('tofu', [`-chdir=${ENVIRONMENT_ROOT}`, 'output', '-json'], {
    capture: true,
  });
  if (result.status !== 0) return 'unreadable';
  try {
    const outputs = JSON.parse(result.stdout) as Record<string, { value?: string } | undefined>;
    const url = outputs.domain_url?.value;
    if (!url) return 'none';
    return { name: new URL(url).host, target: outputs.domain_target?.value ?? '' };
  } catch {
    return 'unreadable';
  }
}

export async function confirm(
  deps: Pick<Deps, 'ask'>,
  question: string,
  expected: string,
  otherwise: string,
): Promise<void> {
  if ((await deps.ask(`${question}\nType "${expected}" to continue: `)).trim() !== expected) {
    throw new Error(otherwise);
  }
}

/** Runs the work, then removes the saved plan: it can contain sensitive values. */
export async function withPlanFile(
  deps: Deps,
  name: string,
  work: () => Promise<void>,
): Promise<void> {
  try {
    await work();
  } finally {
    const path = `${ENVIRONMENT_ROOT}/${name}`;
    if (deps.exists(path)) deps.removeFile(path);
  }
}

/** Rewrites the local status file. The work is already done, so a failure only warns. */
export function recordStatus(deps: Deps): void {
  if (deps.run('node', ['scripts/status.ts', 'dev']).status !== 0) {
    deps.log('The status file was not updated. Try: npm run status -- dev');
  }
}

/** Runs an owner command with the real terminal, files, and programs. */
export async function runAsOwner(work: (deps: Deps) => Promise<void>): Promise<void> {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    await work({
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      run(command, args, options = {}) {
        const result = spawnSync(command, args, {
          cwd: repoRoot,
          encoding: 'utf8',
          maxBuffer: 256 * 1024 * 1024,
          stdio: options.capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
        });
        if (result.error) console.error(`could not run ${command}: ${result.error.message}`);
        return { status: result.status, stdout: result.stdout ?? '' };
      },
      ask: (question) => readline.question(`\n${question}`),
      exists: (path) => existsSync(join(repoRoot, path)),
      removeFile: (path) => rmSync(join(repoRoot, path), { force: true }),
      log: (line) => console.log(line),
    });
  } catch (error) {
    console.error(`\n${(error as Error).message}`);
    process.exitCode = 1;
  } finally {
    readline.close();
  }
}
