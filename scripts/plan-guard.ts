// Stops a release whose plan would delete or replace the user pool, a table, or the bucket
// of course documents, because that loses accounts, notes, courses, or teachers' files. The owner can allow it for one release (docs/setup.md).
//
//   tofu -chdir=infra/envs/dev show -json release.tfplan | node scripts/plan-guard.ts
//
// Plan JSON holds values in plain text and the release logs are public, so pipe it straight
// in, and print only resource addresses and actions.
import { resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const PROTECTED_TYPES = new Set(['aws_cognito_user_pool', 'aws_dynamodb_table']);
// The web bucket is rebuilt from source on every release, so it is not protected. The
// course documents' bucket is the one named "files", in whichever module holds it.
const PROTECTED_BUCKET = /(^|\.)aws_s3_bucket\.files(\[[^\]]*\])?$/;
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

async function main(): Promise<number> {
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
      'Plan guard: the user pool, tables, and course documents are neither deleted nor replaced.',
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
  process.exitCode = await main();
}
