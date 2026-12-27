// OWNER ONLY. Recreates dev after a teardown, with your AWS sign-in (constitution II.5,
// II.6). Agents must not run this. Any other change to dev goes through a pull request.
//
//   npm ci --ignore-scripts
//   npm run infra:rebuild -- dev
//
// It accepts only a clean tree at a commit on origin/main, builds, shows the plan, applies
// only that saved plan after you type "rebuild dev", and publishes the web app.
import { pathToFileURL } from 'node:url';
import {
  checkEnvironment,
  checkNoIgnoredFiles,
  confirm,
  ENVIRONMENT_ROOT,
  openState,
  parseTarget as parse,
  readOwnDomain,
  recordStatus,
  runAsOwner,
  step,
  tofu,
  withPlanFile,
  type Deps,
  type OwnDomain,
} from './owner.ts';
import { findProtectedChanges } from './plan-guard.ts';

const PLAN = 'rebuild.tfplan';

export const parseTarget = (args: string[]) => parse(args, 'infra:rebuild');

async function checkMergedCommit(deps: Deps): Promise<void> {
  const changes = step(
    deps,
    'checking for changes',
    'git',
    ['status', '--porcelain', '--untracked-files=all'],
    true,
  );
  if (changes.trim() !== '') {
    throw new Error('There are uncommitted or untracked changes. A rebuild needs a clean tree.');
  }
  step(deps, 'git fetch of origin/main', 'git', ['fetch', '--quiet', 'origin', 'main']);
  if (deps.run('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main']).status !== 0) {
    throw new Error('This commit is not on origin/main. Merge through a pull request first.');
  }
  const [head, tip] = step(
    deps,
    'reading commits',
    'git',
    ['rev-parse', 'HEAD', 'origin/main'],
    true,
  ).split('\n');
  if (head !== tip) {
    await confirm(
      deps,
      'This commit is older than origin/main, so dev would not match main.',
      'use older commit',
      'Stopped: not rebuilding from an older commit.',
    );
  }
}

/** What the owner does next. A domain's record is changed by hand, so it comes first. */
function nextSteps(domain: OwnDomain): string {
  const done = '\ndev is rebuilt. Its assigned address, user pool, and user IDs are new.';
  const guide = 'Continue with\ndocs/operations.md, "After a rebuild".';
  if (domain === 'none') return `${done} ${guide}`;
  if (domain === 'unreadable') {
    return `${done}\nCould not read whether dev uses its own domain name. If it does, add its record at\nthe domain company. ${guide}`;
  }
  return `${done}

Now add the "dev" record at Squarespace: type CNAME, host dev, data ${domain.target}
Until then https://${domain.name} does not open. ${guide}`;
}

export async function rebuild(deps: Deps): Promise<void> {
  checkEnvironment(deps);
  // npm tells the programs it starts where it is; Windows cannot start "npm" by name here.
  const npm = deps.env.npm_execpath;
  if (!npm) throw new Error('Start this with: npm run infra:rebuild -- dev');
  checkNoIgnoredFiles(deps);
  await checkMergedCommit(deps);

  step(deps, 'the build', 'node', [npm, 'run', 'build']);

  if (openState(deps).length > 0) {
    await confirm(
      deps,
      'dev still has resources. Running this by hand is only for rebuilding after a\n' +
        'teardown, including finishing a rebuild that stopped partway.',
      'finish rebuild',
      'Stopped: change an existing dev through a pull request. Nothing was changed.',
    );
  }

  await withPlanFile(deps, PLAN, async () => {
    // Exit code 0 means no changes, 2 means changes, anything else is a failure.
    const planned = deps.run('tofu', [
      `-chdir=${ENVIRONMENT_ROOT}`,
      'plan',
      '-input=false',
      '-detailed-exitcode',
      `-out=${PLAN}`,
    ]);
    if (planned.status === 0) {
      deps.log('No infrastructure changes are needed.');
      return;
    }
    if (planned.status !== 2) throw new Error('Stopped: plan failed.');

    const json = tofu(deps, 'reading the plan', ['show', '-json', PLAN], true);
    const lost = findProtectedChanges(JSON.parse(json));
    if (lost.length > 0) {
      throw new Error(
        `Refusing a plan that would delete or replace: ${lost.map((c) => c.address).join(', ')}`,
      );
    }

    await confirm(
      deps,
      'Read the plan above. Apply exactly this plan?',
      'rebuild dev',
      'Stopped: the rebuild was not confirmed. Nothing was changed.',
    );
    tofu(deps, 'apply (run this command again to finish)', ['apply', '-input=false', PLAN]);
  });

  step(deps, 'publishing the web app (run this command again to finish)', 'node', [
    'scripts/publish-web.ts',
    'dev',
  ]);
  recordStatus(deps);
  deps.log(nextSteps(readOwnDomain(deps)));
}

/** The command: the environment is refused before anything is run or read. */
export async function runRebuild(args: string[], deps: Deps): Promise<void> {
  parseTarget(args);
  await rebuild(deps);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runAsOwner((deps) => runRebuild(process.argv.slice(2), deps));
}
