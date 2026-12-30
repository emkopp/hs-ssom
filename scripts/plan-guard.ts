// Stops a release whose plan would delete or replace the user pool, a table, the bucket of
// course documents, or the bucket of shared content, because that loses accounts, notes,
// courses, teachers' files, or people's pictures. The owner can allow it for one release
// (docs/setup.md).
//
//   tofu -chdir=infra/envs/dev show -json release.tfplan | node scripts/plan-guard.ts
//   tofu -chdir=infra/envs/prod show -json release.tfplan | node scripts/plan-guard.ts prod
//
// With "prod", production's rules apply as well (docs/specs/014-production,
// contracts/release.md "plan"), and no override turns any of them off.
//
// Plan JSON holds values in plain text and the release logs are public, so pipe it straight
// in, and print only resource addresses and actions.
import { resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const PROTECTED_TYPES = new Set(['aws_cognito_user_pool', 'aws_dynamodb_table']);
// The web bucket is rebuilt from source on every release, so it is not protected. The course
// documents' bucket is the one named "files", and that of shared content "shared" (ADR 0032),
// in whichever module holds them.
const PROTECTED_BUCKET = /(^|\.)aws_s3_bucket\.(files|shared)(\[[^\]]*\])?$/;
// "forget" drops a resource from state, which a replacement can do instead of deleting.
const LOSING_ACTIONS = new Set(['delete', 'forget']);

export interface ProtectedChange {
  address: string;
  actions: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const incomplete = () => new Error('The input is not a complete plan in OpenTofu JSON form.');

/** Changes that would lose data. Throws when it cannot tell, so that the release stops. */
export function findProtectedChanges(plan: unknown): ProtectedChange[] {
  if (!isObject(plan) || typeof plan.format_version !== 'string' || plan.errored === true) {
    throw incomplete();
  }
  if (!Array.isArray(plan.resource_changes)) throw incomplete();

  return plan.resource_changes.flatMap((entry: unknown) => {
    if (!isObject(entry) || typeof entry.address !== 'string' || !isObject(entry.change)) {
      throw incomplete();
    }
    const { actions } = entry.change;
    if (typeof entry.type !== 'string' || !Array.isArray(actions)) throw incomplete();
    const loses = actions.some((action) => LOSING_ACTIONS.has(String(action)));
    const protectedResource =
      PROTECTED_TYPES.has(entry.type) ||
      (entry.type === 'aws_s3_bucket' && PROTECTED_BUCKET.test(entry.address));
    return loses && protectedResource
      ? [{ address: entry.address, actions: actions.map(String) }]
      : [];
  });
}

type Attributes = Record<string, unknown>;

const DISTRIBUTION = 'aws_cloudfront_distribution';
const FILE_VERSIONS = /(^|\.)aws_s3_bucket_versioning\.(files|shared)(\[[^\]]*\])?$/;
const FILE_LIFECYCLE = /(^|\.)aws_s3_bucket_lifecycle_configuration\.(files|shared)(\[[^\]]*\])?$/;
/** The folder of each bucket whose old versions a restore needs. */
const FOLDERS: Record<string, string> = { files: 'files/', shared: 'people/' };

const attributes = (value: unknown): Attributes => (isObject(value) ? value : {});
/** The first block of a nested block list, which plan JSON writes as an array. */
const block = (value: unknown): Attributes => attributes(Array.isArray(value) ? value[0] : value);
/** Whether "after_unknown" marks anything inside a value. */
const unknown = (value: unknown): boolean =>
  value === true ||
  (typeof value === 'object' && value !== null && Object.values(value).some(unknown));

/** How long an old file under a folder is kept: the shortest rule that reaches it. */
function fileVersionDays(configuration: Attributes, folder: string): number {
  const rules = Array.isArray(configuration.rule) ? configuration.rule.map(attributes) : [];
  const days = rules.flatMap((rule) => {
    if (rule.status !== 'Enabled') return [];
    const prefix = block(rule.filter).prefix ?? rule.prefix ?? '';
    // A rule reaches the folder when its prefix is inside it or around it.
    if (!(folder.startsWith(String(prefix)) || String(prefix).startsWith(folder))) return [];
    const expiry = block(rule.noncurrent_version_expiration).noncurrent_days;
    return typeof expiry === 'number' ? [expiry] : [];
  });
  return Math.min(...days, Number.POSITIVE_INFINITY);
}

/** Why a change would switch off or shorten a protection, or undefined. */
function weakened(type: string, address: string, change: Attributes): string | undefined {
  const before = isObject(change.before) ? change.before : undefined;
  const after = attributes(change.after);
  const notKnown = attributes(change.after_unknown);
  const actions = (change.actions as unknown[]).map(String);

  if (type === 'aws_s3_bucket_versioning' && FILE_VERSIONS.test(address)) {
    if (actions.some((action) => LOSING_ACTIONS.has(action))) return 'switches off file versions';
    return block(after.versioning_configuration).status === 'Enabled'
      ? undefined
      : 'switches off file versions';
  }
  // A new resource has nothing to switch off or shorten.
  if (!before || !isObject(change.after)) return undefined;

  if (type === 'aws_cognito_user_pool' && before.deletion_protection === 'ACTIVE') {
    if (after.deletion_protection !== 'ACTIVE') return 'switches off deletion protection';
  }
  if (type === 'aws_dynamodb_table') {
    if (before.deletion_protection_enabled === true && after.deletion_protection_enabled !== true) {
      return 'switches off deletion protection';
    }
    const was = block(before.point_in_time_recovery);
    if (was.enabled === true) {
      const now = block(after.point_in_time_recovery);
      const hidden = block(notKnown.point_in_time_recovery);
      if (
        notKnown.point_in_time_recovery === true ||
        unknown(hidden.enabled) ||
        now.enabled !== true
      ) {
        return 'switches off continuous backup';
      }
      if (
        unknown(hidden.recovery_period_in_days) ||
        (typeof was.recovery_period_in_days === 'number' &&
          !(Number(now.recovery_period_in_days) >= was.recovery_period_in_days))
      ) {
        return 'shortens the time of continuous backup';
      }
    }
  }
  const bucket =
    type === 'aws_s3_bucket_lifecycle_configuration' ? FILE_LIFECYCLE.exec(address)?.[2] : '';
  if (bucket) {
    const folder = FOLDERS[bucket]!;
    if (
      unknown(notKnown.rule) ||
      fileVersionDays(after, folder) < fileVersionDays(before, folder)
    ) {
      return 'shortens the time old file versions are kept';
    }
  }
  return undefined;
}

/**
 * Why production's release must stop, one line for each reason, holding addresses, actions,
 * and fixed words only. Throws when it cannot tell, as findProtectedChanges does.
 */
export function findProductionRefusals(plan: unknown): string[] {
  const lost = findProtectedChanges(plan).map(
    ({ address, actions }) => `${address} (${actions.join(', ')})`,
  );
  // findProtectedChanges has checked the shape of the plan and of every entry.
  const { resource_changes: changes, variables } = plan as {
    resource_changes: { address: string; type: string; change: Attributes }[];
    variables?: unknown;
  };

  const settings = changes.flatMap(({ address, type, change }) => {
    const actions = (change.actions as unknown[]).map(String);
    if (type === DISTRIBUTION && actions.some((action) => LOSING_ACTIONS.has(action))) {
      return [`${address} (${actions.join(', ')})`];
    }
    const why = weakened(type, address, change);
    return why ? [`${address} ${why}`] : [];
  });

  // Production's root always has this variable, so a plan that does not say is refused too.
  const preview = attributes(attributes(variables).preview_only).value;
  return [
    ...lost,
    ...settings,
    ...(preview === false || preview === 'false'
      ? []
      : ['the plan was made with preview_only, or does not say (preview_only)']),
  ];
}

function mainProduction(plan: unknown): number {
  const refusals = findProductionRefusals(plan);
  if (refusals.length === 0) {
    console.log('Plan guard: nothing that production protects is deleted, replaced, or weakened.');
    return 0;
  }
  console.log('Plan guard: production refuses this plan:');
  for (const refusal of refusals) console.log(`  ${refusal}`);
  console.error('The release stops here. Production has no override.');
  return 1;
}

async function main(args: string[]): Promise<number> {
  if (args.length > 0 && !(args.length === 1 && args[0] === 'prod')) {
    console.error('Usage: node scripts/plan-guard.ts [prod]');
    return 1;
  }
  if (args[0] === 'prod') {
    try {
      return mainProduction(JSON.parse(await text(process.stdin)));
    } catch {
      // The parser's own message can quote the input.
      console.error(
        'Plan guard: could not read the plan, so the release stops. Start a new release.',
      );
      return 1;
    }
  }

  let changes: ProtectedChange[];
  try {
    changes = findProtectedChanges(JSON.parse(await text(process.stdin)));
  } catch {
    // The parser's own message can quote the input.
    console.error(
      'Plan guard: could not read the plan, so the release stops. Re-run all jobs; if it fails again, plan on your computer (docs/setup.md).',
    );
    return 1;
  }

  if (changes.length === 0) {
    console.log(
      'Plan guard: the user pool, tables, and private buckets are neither deleted nor replaced.',
    );
    return 0;
  }

  console.log('Plan guard: this plan would delete or replace:');
  for (const { address, actions } of changes) console.log(`  ${address} (${actions.join(', ')})`);

  if (process.env.ALLOW_DATA_REPLACEMENT === 'true') {
    console.log('Allowed by the override for this release. The data in them will be lost.');
    return 0;
  }
  console.error(
    'The release stops here. If losing this data is intended, see "Releases that replace data" in docs/setup.md.',
  );
  return 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
