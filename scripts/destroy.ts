// OWNER ONLY. Destroys the whole dev environment, including its accounts and notes, with
// your AWS sign-in (constitution II.5, II.6). Agents must not run this.
//
//   npm run infra:destroy -- dev
//
// It shows the plan and applies only that saved plan after you type "destroy dev". The
// budget, the state bucket, and CI's access belong to infra/bootstrap and are kept
// (docs/operations.md).
import { pathToFileURL } from 'node:url';
import {
  checkEnvironment,
  checkNoIgnoredFiles,
  confirm,
  listState,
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

const PLAN = 'destroy.tfplan';

export const parseTarget = (args: string[]) => parse(args, 'infra:destroy');

// These must survive a teardown (FR-017). dev's state holds none of them, so finding one
// means the wrong state is connected.
const KEPT_TYPES = new Set(['aws_budgets_budget', 'aws_iam_openid_connect_provider']);
const KEPT_ADDRESSES = new Set(['aws_s3_bucket.state']);

/** Changes that a teardown of dev must never contain. */
function unexpectedChanges(planJson: string): string[] {
  const plan = JSON.parse(planJson) as {
    resource_changes?: { address: string; type: string; change: { actions: string[] } }[];
  };
  if (!Array.isArray(plan.resource_changes)) {
    throw new Error('Could not read the plan, so nothing was destroyed.');
  }
  return plan.resource_changes
    .filter(({ address, type, change }) => {
      const onlyRemoves = change.actions.every((action) =>
        ['delete', 'no-op', 'read'].includes(action),
      );
      return !onlyRemoves || KEPT_TYPES.has(type) || KEPT_ADDRESSES.has(address);
    })
    .map((entry) => entry.address);
}

/**
 * The record at the domain company is changed by hand. Left behind, it would point at a
 * deleted site.
 */
function recordReminder(domain: OwnDomain): string {
  if (domain === 'none') return '';
  if (domain === 'unreadable') {
    return (
      'Could not read whether dev uses its own domain name. If it does, remove its record\n' +
      'first (docs/operations.md, "Own domain").\n\n'
    );
  }
  return (
    `First, remove the "dev" record at Squarespace, so that ${domain.name} does not point\n` +
    'at a deleted site. Keep the validation record.\n\n'
  );
}

export async function destroy(deps: Deps): Promise<void> {
  checkEnvironment(deps);
  checkNoIgnoredFiles(deps);

  // OpenTofu reads the function bundles even to destroy the functions.
  step(deps, 'building the function bundles', 'node', ['scripts/build.ts']);

  if (openState(deps).length === 0) {
    deps.log('Nothing to destroy: dev has no resources.');
    return;
  }

  const domain = readOwnDomain(deps);

  await withPlanFile(deps, PLAN, async () => {
    tofu(deps, 'plan', ['plan', '-destroy', '-input=false', `-out=${PLAN}`]);

    const refused = unexpectedChanges(
      tofu(deps, 'reading the plan', ['show', '-json', PLAN], true),
    );
    if (refused.length > 0) {
      throw new Error(`Refusing a plan that does more than tear down dev: ${refused.join(', ')}`);
    }

    await confirm(
      deps,
      recordReminder(domain) +
        'This destroys the dev environment. All its accounts, notes, list of people, and\n' +
        'test user entries are lost for good, and the assigned address changes.',
      'destroy dev',
      'Stopped: teardown was not confirmed. Nothing was changed.',
    );
    tofu(deps, 'apply (it is safe to run this command again)', ['apply', '-input=false', PLAN]);
  });

  const remaining = listState(deps);
  if (remaining.length > 0) {
    throw new Error(`These are still recorded: ${remaining.join(', ')}. Run the command again.`);
  }
  recordStatus(deps);
  deps.log(`
dev is destroyed. Check what is left (docs/operations.md, "Teardown"), and do not approve
a release until you rebuild: npm run infra:rebuild -- dev`);
}

/** The command: the environment is refused before anything is run or read. */
export async function runDestroy(args: string[], deps: Deps): Promise<void> {
  parseTarget(args);
  await destroy(deps);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runAsOwner((deps) => runDestroy(process.argv.slice(2), deps));
}
