// OWNER ONLY. Applies infra/bootstrap with your AWS sign-in (constitution II.5, II.6).
// Agents must not run this. See specs/001-walking-skeleton/contracts/operations.md.
//
//   npm run infra:bootstrap -- first-time   once, to create the account-level setup
//   npm run infra:bootstrap -- update       later changes, from a commit on origin/main
//   npm run infra:bootstrap -- replace-certificate
//                                           as update, and requests the certificate again
//                                           after a request timed out unvalidated
//
// It refuses to run in CI or without a terminal, shows the plan, and applies only that
// saved plan after you type a confirmation.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export type Mode = 'first-time' | 'update' | 'replace-certificate';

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
  writeFile(path: string, text: string): void;
  removeFile(path: string): void;
  log(line: string): void;
}

const ROOT = 'infra/bootstrap';
// Where the root's own policies are written, so it is checked like the root.
const RULES_MODULE = 'infra/modules/ci-access';
const BACKEND_FILE = `${ROOT}/backend_override.tf`;
const PLAN_NAME = 'bootstrap.tfplan';
const PLAN_FILE = `${ROOT}/${PLAN_NAME}`;
const BUCKET_NAME = /^hs-ssom-tfstate-[0-9a-f]{10}$/;
const BUDGET = 'aws_budgets_budget.monthly';
const CERTIFICATE = 'aws_acm_certificate.dev';
const PROTECTED = new Set([BUDGET, 'aws_s3_bucket.state', 'random_id.state']);
const ALLOWED_VARIABLES = new Set(['TF_VAR_alert_email', 'TF_VAR_github_subject_prefix']);

// Git-ignored files that may sit in the folder without changing what gets applied.
const HARMLESS_IGNORED = [
  /^infra\/bootstrap\/\.terraform\//,
  /^infra\/bootstrap\/terraform\.tfstate(\..*)?$/,
  /^infra\/bootstrap\/\.terraform\.tfstate\.lock\.info$/,
  /^infra\/bootstrap\/backend_override\.tf$/,
  /^infra\/bootstrap\/bootstrap\.tfplan$/,
];

export function parseMode(args: string[]): Mode {
  const [mode, ...rest] = args;
  const known = mode === 'first-time' || mode === 'update' || mode === 'replace-certificate';
  if (known && rest.length === 0) return mode;
  throw new Error(
    'Say which mode: npm run infra:bootstrap -- first-time | update | replace-certificate',
  );
}

/** Protected resources that a plan (as JSON) would delete or replace. */
export function protectedChanges(planJson: string): string[] {
  return deletions(planJson).filter((address) => PROTECTED.has(address));
}

function deletions(planJson: string): string[] {
  const plan = JSON.parse(planJson) as {
    resource_changes?: { address: string; change: { actions: string[] } }[];
  };
  if (!Array.isArray(plan.resource_changes)) {
    throw new Error('Could not read the plan, so nothing was applied.');
  }
  // A replacement is a delete plus a create.
  return plan.resource_changes
    .filter((item) => item.change.actions.includes('delete'))
    .map((item) => item.address);
}

/** Whether a plan (as JSON) would replace a certificate that has already been issued. */
function replacesIssuedCertificate(planJson: string): boolean {
  const plan = JSON.parse(planJson) as {
    resource_changes?: { address: string; change: { before?: { status?: string } | null } }[];
  };
  return (plan.resource_changes ?? []).some(
    (item) => item.address === CERTIFICATE && item.change.before?.status === 'ISSUED',
  );
}

function backendConfig(bucket: string): string {
  return `# Written by scripts/bootstrap.ts. Git ignores this file.
terraform {
  backend "s3" {
    bucket       = "${bucket}"
    key          = "bootstrap/terraform.tfstate"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}
`;
}

function checkEnvironment(deps: Deps): void {
  const { env } = deps;
  if (env.CI || env.GITHUB_ACTIONS) {
    throw new Error('Bootstrap is applied by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal.');
  }
  for (const name of ['AWS_PROFILE', ...ALLOWED_VARIABLES]) {
    if (!env[name]) throw new Error(`Set ${name} for this run. Do not save it in a file.`);
  }
  const unexpected = Object.keys(env).filter(
    (name) =>
      env[name] !== undefined &&
      (name === 'AWS_ACCESS_KEY_ID' ||
        name.startsWith('TF_CLI_ARGS') ||
        name === 'TF_WORKSPACE' ||
        name === 'TF_DATA_DIR' ||
        (name.startsWith('TF_VAR_') && !ALLOWED_VARIABLES.has(name))),
  );
  if (unexpected.length > 0) {
    throw new Error(
      `Unset these first, because they can change what runs: ${unexpected.join(', ')}`,
    );
  }
}

export async function bootstrap(mode: Mode, deps: Deps): Promise<void> {
  checkEnvironment(deps);

  const step = (what: string, command: string, args: string[], capture = false) => {
    const result = deps.run(command, args, { capture });
    if (result.status !== 0) throw new Error(`Stopped: ${what} failed.`);
    return result.stdout;
  };
  const tofu = (what: string, args: string[], capture = false) =>
    step(what, 'tofu', [`-chdir=${ROOT}`, ...args], capture);
  const confirm = async (question: string, expected: string, otherwise: string) => {
    if ((await deps.ask(`${question}\nType "${expected}" to continue: `)).trim() !== expected) {
      throw new Error(otherwise);
    }
  };

  // OpenTofu loads override and variable files even when Git ignores them, so a "clean"
  // checkout could still apply something that was never reviewed.
  const ignored = step(
    'listing files',
    'git',
    ['status', '--porcelain', '--ignored', '--untracked-files=all', '--', ROOT, RULES_MODULE],
    true,
  )
    .split('\n')
    .filter((line) => line.startsWith('!! '))
    .map((line) => line.slice(3).trim())
    .filter((path) => !HARMLESS_IGNORED.some((pattern) => pattern.test(path)));
  if (ignored.length > 0) {
    throw new Error(`Remove these Git-ignored files first: ${ignored.join(', ')}`);
  }

  if (mode === 'first-time') {
    if (deps.exists(BACKEND_FILE)) {
      throw new Error('First-time setup already finished. Use "update" for later changes.');
    }
    await confirm(
      'The deploy role will trust any job that names the GitHub "dev" environment.\n' +
        'That environment must already require your approval, disallow administrator\n' +
        'bypass, and accept only the main branch (docs/setup.md).',
      'environment is protected',
      'Stopped: protect the GitHub dev environment first.',
    );
    tofu('init', ['init', '-input=false', '-lockfile=readonly']);
  } else {
    await checkMergedCommit(deps, step, confirm);
    const bucket = deps.env.TF_STATE_BUCKET ?? '';
    if (!BUCKET_NAME.test(bucket)) {
      throw new Error('Set TF_STATE_BUCKET to the state bucket that first-time setup printed.');
    }
    // Always rewritten, so an edited copy cannot point somewhere else.
    deps.writeFile(BACKEND_FILE, backendConfig(bucket));
    tofu('init', ['init', '-input=false', '-reconfigure', '-lockfile=readonly']);
    const managed = tofu('reading the state', ['state', 'list'], true).split('\n');
    if (!managed.includes(BUDGET)) {
      throw new Error('This state does not manage the project budget. Check TF_STATE_BUCKET.');
    }
  }

  try {
    // Exit code 0 means no changes, 2 means changes, anything else is a failure.
    const planned = deps.run('tofu', [
      `-chdir=${ROOT}`,
      'plan',
      '-input=false',
      '-detailed-exitcode',
      `-out=${PLAN_NAME}`,
      ...(mode === 'replace-certificate' ? [`-replace=${CERTIFICATE}`] : []),
    ]);
    if (planned.status === 0) {
      deps.log('No changes. Nothing was applied.');
    } else {
      if (planned.status !== 2) throw new Error('Stopped: plan failed.');

      const planJson = tofu('reading the plan', ['show', '-json', PLAN_NAME], true);
      const refused = mode === 'first-time' ? deletions(planJson) : protectedChanges(planJson);
      if (refused.length > 0) {
        throw new Error(`Refusing a plan that would delete or replace: ${refused.join(', ')}`);
      }
      if (mode === 'replace-certificate' && replacesIssuedCertificate(planJson)) {
        throw new Error('The certificate is issued, and the site may use it. Nothing was applied.');
      }

      await confirm(
        'Read the plan above. Apply exactly this plan?',
        'apply',
        'Stopped: apply was not confirmed. Nothing was changed.',
      );
      tofu('apply', ['apply', '-input=false', PLAN_NAME]);
    }
  } finally {
    // A saved plan can contain sensitive values.
    if (deps.exists(PLAN_FILE)) deps.removeFile(PLAN_FILE);
  }

  if (mode === 'first-time') moveStateToBucket(deps, tofu);
}

type Step = (what: string, command: string, args: string[], capture?: boolean) => string;

async function checkMergedCommit(
  deps: Deps,
  step: Step,
  confirm: (question: string, expected: string, otherwise: string) => Promise<void>,
): Promise<void> {
  const changes = step(
    'checking for changes',
    'git',
    ['status', '--porcelain', '--untracked-files=all'],
    true,
  );
  if (changes.trim() !== '') {
    throw new Error('There are uncommitted or untracked changes. Bootstrap needs a clean tree.');
  }
  step('git fetch of origin/main', 'git', ['fetch', '--quiet', 'origin', 'main']);
  if (deps.run('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main']).status !== 0) {
    throw new Error('This commit is not on origin/main. Merge through a pull request first.');
  }
  const [head, tip] = step(
    'reading commits',
    'git',
    ['rev-parse', 'HEAD', 'origin/main'],
    true,
  ).split('\n');
  if (head !== tip) {
    await confirm(
      'This commit is older than origin/main. Applying it can undo newer bootstrap changes.',
      'use older commit',
      'Stopped: not applying an older commit.',
    );
  }
}

function moveStateToBucket(
  deps: Deps,
  tofu: (what: string, args: string[], capture?: boolean) => string,
): void {
  const bucket = tofu('reading the bucket name', ['output', '-raw', 'state_bucket'], true).trim();
  if (!BUCKET_NAME.test(bucket)) {
    throw new Error('Stopped: the state bucket name is not what this project creates.');
  }

  deps.writeFile(BACKEND_FILE, backendConfig(bucket));
  try {
    // -force-copy answers the "copy existing state?" question with yes.
    tofu('moving the state', [
      'init',
      '-input=false',
      '-migrate-state',
      '-force-copy',
      '-lockfile=readonly',
    ]);
  } catch (error) {
    deps.removeFile(BACKEND_FILE);
    throw new Error(
      `${(error as Error).message} The setup was applied and is recorded in local state in ` +
        `${ROOT}. Keep those files, and ask for help before running this again.`,
      { cause: error },
    );
  }
  if (tofu('reading the moved state', ['state', 'list'], true).trim() === '') {
    throw new Error('Stopped: the moved state looks empty. Keep the local state files.');
  }

  deps.log(`
First-time setup finished.
State bucket: ${bucket}   (save it privately; later runs need TF_STATE_BUCKET)
Role identifiers for GitHub settings:  tofu -chdir=${ROOT} output -json ci_role_arns

Leftover local state files in ${ROOT} contain private values. Once you have confirmed
that "tofu -chdir=${ROOT} state list" works, delete terraform.tfstate*. Continue with
docs/setup.md.`);
}

async function main(): Promise<void> {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    await bootstrap(parseMode(process.argv.slice(2)), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      run(command, args, options = {}) {
        const result = spawnSync(command, args, {
          cwd: repoRoot,
          encoding: 'utf8',
          stdio: options.capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
        });
        if (result.error) console.error(`could not run ${command}: ${result.error.message}`);
        return { status: result.status, stdout: result.stdout ?? '' };
      },
      ask: (question) => readline.question(`\n${question}`),
      exists: (path) => existsSync(join(repoRoot, path)),
      writeFile: (path, text) => writeFileSync(join(repoRoot, path), text),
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
