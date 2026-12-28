// OWNER ONLY. Applies infra/bootstrap, or infra/bootstrap/prod, with your AWS sign-in
// (constitution II.5, II.6). Agents must not run this. See
// docs/specs/001-walking-skeleton/contracts/operations.md and
// docs/specs/014-production/contracts/access.md.
//
//   npm run infra:bootstrap -- first-time   once, to create the account-level setup
//   npm run infra:bootstrap -- update       later changes, from a commit on origin/main
//   npm run infra:bootstrap -- replace-certificate
//                                           as update, and requests the certificate again
//                                           after a request timed out unvalidated
//   npm run infra:bootstrap -- prod         production's own setup and the fences, from a
//                                           commit on origin/main. It ends with part B of
//                                           the separation check.
//
// It refuses to run in CI or without a terminal, shows the plan, and applies only that
// saved plan after you type a confirmation.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findEnvironmentIds, type Found } from './environment-ids.ts';
import { partB } from './separation-check.ts';

export type Mode = 'first-time' | 'update' | 'replace-certificate' | 'prod';

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  /**
   * Runs a command from the repository root. With capture, stdout is returned, not shown.
   * With quiet, what the command says on an error is dropped.
   */
  run(
    command: string,
    args: string[],
    options?: { capture?: boolean; quiet?: boolean },
  ): { status: number | null; stdout: string };
  ask(question: string): Promise<string>;
  /** File paths are relative to the repository root. */
  exists(path: string): boolean;
  writeFile(path: string, text: string): void;
  removeFile(path: string): void;
  log(line: string): void;
  now(): number;
  sleep(ms: number): Promise<unknown>;
}

const ROOT = 'infra/bootstrap';
// Where the root's own policies are written, so it is checked like the root.
const RULES_MODULE = 'infra/modules/ci-access';
const BACKEND_FILE = `${ROOT}/backend_override.tf`;
const PLAN_NAME = 'bootstrap.tfplan';
const PLAN_FILE = `${ROOT}/${PLAN_NAME}`;
const PROD_ROOT = `${ROOT}/prod`;
const PROD_BACKEND_FILE = `${PROD_ROOT}/backend_override.tf`;
const PROD_PLAN_FILE = `${PROD_ROOT}/${PLAN_NAME}`;
const PROD_CERTIFICATE = 'aws_acm_certificate.prod';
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
  // What "prod" leaves in the root below this one.
  /^infra\/bootstrap\/prod\/\.terraform\//,
  /^infra\/bootstrap\/prod\/backend_override\.tf$/,
];
// A plan that an interrupted "prod" run left behind is written over by the next one.
const HARMLESS_FOR_PROD = /^infra\/bootstrap\/prod\/bootstrap\.tfplan$/;

export function parseMode(args: string[]): Mode {
  const [mode, ...rest] = args;
  const known =
    mode === 'first-time' || mode === 'update' || mode === 'replace-certificate' || mode === 'prod';
  if (known && rest.length === 0) return mode;
  throw new Error(
    'Say which mode: npm run infra:bootstrap -- first-time | update | replace-certificate | prod',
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

function backendConfig(bucket: string, key = 'bootstrap/terraform.tfstate'): string {
  return `# Written by scripts/bootstrap.ts. Git ignores this file.
terraform {
  backend "s3" {
    bucket       = "${bucket}"
    key          = "${key}"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}
`;
}

function checkEnvironment(mode: Mode, deps: Deps): void {
  const { env } = deps;
  if (env.CI || env.GITHUB_ACTIONS) {
    throw new Error('Bootstrap is applied by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal.');
  }
  // Production's root has no alert email. One left over from a shared run changes nothing.
  const needed = [...ALLOWED_VARIABLES].filter(
    (name) => mode !== 'prod' || name !== 'TF_VAR_alert_email',
  );
  for (const name of ['AWS_PROFILE', ...needed]) {
    if (!env[name]) throw new Error(`Set ${name} for this run. Do not save it in a file.`);
  }
  const unexpected = Object.keys(env).filter(
    (name) =>
      env[name] !== undefined &&
      (name === 'AWS_ACCESS_KEY_ID' ||
        name.startsWith('TF_CLI_ARGS') ||
        name === 'TF_WORKSPACE' ||
        name === 'TF_DATA_DIR' ||
        // These would make "gh" answer for another repository than this one.
        (mode === 'prod' && (name === 'GH_REPO' || name === 'GH_HOST')) ||
        (name.startsWith('TF_VAR_') && !ALLOWED_VARIABLES.has(name))),
  );
  if (unexpected.length > 0) {
    throw new Error(
      `Unset these first, because they can change what runs: ${unexpected.join(', ')}`,
    );
  }
}

export async function bootstrap(mode: Mode, deps: Deps): Promise<void> {
  checkEnvironment(mode, deps);
  const root = mode === 'prod' ? PROD_ROOT : ROOT;

  const step = (what: string, command: string, args: string[], capture = false) => {
    const result = deps.run(command, args, { capture });
    if (result.status !== 0) throw new Error(`Stopped: ${what} failed.`);
    return result.stdout;
  };
  const tofu = (what: string, args: string[], capture = false) =>
    step(what, 'tofu', [`-chdir=${root}`, ...args], capture);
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
    .filter((path) => !HARMLESS_IGNORED.some((pattern) => pattern.test(path)))
    .filter((path) => mode !== 'prod' || !HARMLESS_FOR_PROD.test(path));
  if (ignored.length > 0) {
    throw new Error(`Remove these Git-ignored files first: ${ignored.join(', ')}`);
  }

  if (mode === 'prod') {
    await bootstrapProd(deps, step, tofu, confirm);
    return;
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
    const bucket = stateBucket(deps);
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
type Tofu = (what: string, args: string[], capture?: boolean) => string;
type Confirm = (question: string, expected: string, otherwise: string) => Promise<void>;

function stateBucket(deps: Deps): string {
  const bucket = deps.env.TF_STATE_BUCKET ?? '';
  if (!BUCKET_NAME.test(bucket)) {
    throw new Error('Set TF_STATE_BUCKET to the state bucket that first-time setup printed.');
  }
  return bucket;
}

/**
 * Production's own root: its boundary, its two roles, its certificate, and the fences.
 * Everything is checked before the owner is asked to approve.
 */
async function bootstrapProd(deps: Deps, step: Step, tofu: Tofu, confirm: Confirm): Promise<void> {
  await checkMergedCommit(deps, step, confirm);
  const bucket = stateBucket(deps);
  checkGitHubEnvironments(step);
  await confirm(
    'Open Settings, Environments, "prod" on GitHub. "Allow administrators to bypass\n' +
      'configured protection rules" must be off.',
    'bypass is off',
    'Stopped: turn off the bypass for administrators on the "prod" environment first.',
  );

  // Before any plan, so that a doubtful answer stops the run here.
  const ids = findEnvironmentIds((command, args, options) => deps.run(command, args, options));

  deps.writeFile(PROD_BACKEND_FILE, backendConfig(bucket, 'bootstrap-prod/terraform.tfstate'));
  tofu('init', ['init', '-input=false', '-reconfigure', '-lockfile=readonly']);
  deps.log(describeFences(ids));

  try {
    // Exit code 0 means no changes, 2 means changes, anything else is a failure.
    const planned = deps.run('tofu', [
      `-chdir=${PROD_ROOT}`,
      'plan',
      '-input=false',
      '-detailed-exitcode',
      `-out=${PLAN_NAME}`,
      `-var=state_bucket=${bucket}`,
      `-var=dev_ids=${JSON.stringify(ids.dev)}`,
      ...(ids.prod ? [`-var=prod_ids=${JSON.stringify(ids.prod)}`] : []),
    ]);
    if (planned.status === 0) {
      deps.log('No changes. Nothing was applied.');
    } else {
      if (planned.status !== 2) throw new Error('Stopped: plan failed.');

      checkProdPlan(tofu('reading the plan', ['show', '-json', PLAN_NAME], true));
      await confirm(
        "Read the plan above, every policy and both roles' trust. Apply exactly this plan?",
        'prod',
        'Stopped: apply was not confirmed. Nothing was changed.',
      );
      tofu('apply', ['apply', '-input=false', PLAN_NAME]);
      deps.log(`
Applied. These are private, so they are not printed here:
  Role identifiers for GitHub settings:  tofu -chdir=${PROD_ROOT} output -json ci_role_arns
  Record to add at Squarespace:          tofu -chdir=${PROD_ROOT} output prod_certificate_validation`);
    }
  } finally {
    // A saved plan can contain sensitive values.
    if (deps.exists(PROD_PLAN_FILE)) deps.removeFile(PROD_PLAN_FILE);
  }

  // "Production does not exist yet" is not a pass, and does not fail the first run.
  deps.log('\nSeparation check, part B. It only reads, and takes a few minutes.');
  if ((await partB(deps)) === 'fail') {
    throw new Error(
      'The separation check did not pass. Release nothing to dev until it does ' +
        '(docs/specs/014-production/contracts/access.md). npm run separation:check runs it again.',
    );
  }
}

function describeFences(ids: Found): string {
  return [
    "This plan makes the fence around dev, on production's two roles.",
    ids.prod
      ? "It also makes the fence around production, on dev's three roles."
      : 'Production does not exist yet, so there is no fence around production. Run this\n' +
        'again after the first production release.',
  ].join('\n');
}

interface GitHubEnvironment {
  protection_rules?: {
    type: string;
    prevent_self_review?: boolean;
    reviewers?: { type: string; reviewer?: { login?: string } }[];
  }[];
  deployment_branch_policy?: { custom_branch_policies?: boolean } | null;
}

/**
 * Each role trusts any job that names its GitHub environment, so the rules of both
 * environments must be there before the roles are (research R3). GitHub makes an
 * environment without any rules when a workflow names one that does not exist.
 */
function checkGitHubEnvironments(step: Step): void {
  const read = <T>(what: string, path: string) =>
    JSON.parse(step(what, 'gh', ['api', `repos/{owner}/{repo}${path}`], true)) as T;
  const owner = read<{ owner: { login: string } }>('reading the repository', '').owner.login;

  for (const name of ['prod-plan', 'prod']) {
    const what = `reading the GitHub environment "${name}"`;
    const environment = read<GitHubEnvironment>(what, `/environments/${name}`);
    const branches = environment.deployment_branch_policy?.custom_branch_policies
      ? read<{ total_count: number; branch_policies: { name: string; type?: string }[] }>(
          what,
          `/environments/${name}/deployment-branch-policies`,
        )
      : undefined;
    const [branch] = branches?.branch_policies ?? [];
    if (branches?.total_count !== 1 || branch?.name !== 'main' || branch.type !== 'branch') {
      throw new Error(
        `Stopped: the GitHub environment "${name}" must accept the branch "main" and ` +
          'nothing else.',
      );
    }
    if (name !== 'prod') continue;

    const rule = environment.protection_rules?.find((item) => item.type === 'required_reviewers');
    const reviewers = rule?.reviewers ?? [];
    if (reviewers.length !== 1 || reviewers[0]?.reviewer?.login !== owner) {
      throw new Error(
        'Stopped: the GitHub environment "prod" must have the repository owner as its only ' +
          'required reviewer.',
      );
    }
    if (rule?.prevent_self_review !== false) {
      throw new Error(
        'Stopped: turn off "prevent self-review" on the GitHub environment "prod", or the ' +
          'owner cannot approve a release.',
      );
    }
  }
}

interface ProdChange {
  address: string;
  type: string;
  change: {
    actions: string[];
    before?: { status?: string } | null;
    after_unknown?: boolean | Record<string, unknown>;
  };
}

/** Throws for a plan (as JSON) of production's root that must not be approved. */
function checkProdPlan(planJson: string): void {
  const removed = new Set(deletions(planJson));
  const changes = (JSON.parse(planJson) as { resource_changes: ProdChange[] }).resource_changes;

  // A fence is made only when its IDs are given, so a missing ID would take one away.
  const fences = [...removed].filter((address) => /\.fence_around_(dev|prod)\b/.test(address));
  if (fences.length > 0) {
    throw new Error(
      `Refusing a plan that would remove or replace a fence: ${fences.join(', ')}. ` +
        'Nothing was applied.',
    );
  }

  const refused = changes
    .filter(
      ({ address, type, change }) =>
        removed.has(address) &&
        (type === 'aws_iam_role' ||
          address === 'aws_iam_policy.boundary' ||
          (address === PROD_CERTIFICATE && change.before?.status === 'ISSUED')),
    )
    .map(({ address }) => address);
  if (refused.length > 0) {
    throw new Error(`Refusing a plan that would delete or replace: ${refused.join(', ')}`);
  }

  // The owner approves the text of each policy and trust, so all of it must be there.
  const text: Record<string, string> = {
    aws_iam_policy: 'policy',
    aws_iam_role_policy: 'policy',
    aws_iam_role: 'assume_role_policy',
  };
  const unknown = changes
    .filter(({ type, change }) => {
      const attribute = text[type];
      if (!attribute) return false;
      const after = change.after_unknown;
      return after === true || (typeof after === 'object' && after[attribute] === true);
    })
    .map(({ address }) => address);
  if (unknown.length > 0) {
    throw new Error(
      `The text of these is not known yet, so it cannot be approved: ${unknown.join(', ')}. ` +
        'Nothing was applied.',
    );
  }
}

async function checkMergedCommit(deps: Deps, step: Step, confirm: Confirm): Promise<void> {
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

function moveStateToBucket(deps: Deps, tofu: Tofu): void {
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
          stdio: options.capture
            ? ['inherit', 'pipe', options.quiet ? 'ignore' : 'inherit']
            : 'inherit',
        });
        if (result.error) console.error(`could not run ${command}: ${result.error.message}`);
        return { status: result.status, stdout: result.stdout ?? '' };
      },
      ask: (question) => readline.question(`\n${question}`),
      exists: (path) => existsSync(join(repoRoot, path)),
      writeFile: (path, text) => writeFileSync(join(repoRoot, path), text),
      removeFile: (path) => rmSync(join(repoRoot, path), { force: true }),
      log: (line) => console.log(line),
      now: Date.now,
      sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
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
