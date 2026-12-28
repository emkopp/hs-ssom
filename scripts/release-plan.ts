// Production's release plan (docs/specs/014-production, contracts/release.md "plan" and "What may
// be printed"). The release runs the first two from the newest main:
//
//   node scripts/release-plan.ts level <compatibility.json> <live.json|none>
//   tofu show -json release.tfplan | node scripts/release-plan.ts summary <commit> <run> <live.json|none>
//
// "level" refuses a version that must not run any more. "summary" prints what a public log may
// hold: the version, the one now live, and the address and action of each change.
//
// The owner reads the full plan, and the output of applying it, on their own computer:
//
//   npm run release:plan -- prod <run>
//
// Those files hold private values, so that command never runs in CI.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { listPlanChanges } from './plan-summary.ts';

/** builds/prod/live.json: what production runs now (data-model.md). */
export interface LiveRecord {
  commit: string;
  level: number;
  run: number;
  time: string;
}

export class Refusal extends Error {}

const COMMIT = /^[0-9a-f]{40}$/;
const isLevel = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 1;

function json(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null ? { ...parsed } : {};
  } catch {
    return {};
  }
}

export function parseLevel(file: string): number {
  const { level } = json(file);
  if (!isLevel(level)) throw new Refusal('This version has no usable compatibility.json level.');
  return level;
}

export function parseLive(file: string): LiveRecord {
  const { commit, level, run, time } = json(file);
  if (
    typeof commit !== 'string' ||
    !COMMIT.test(commit) ||
    !isLevel(level) ||
    typeof run !== 'number' ||
    typeof time !== 'string'
  ) {
    throw new Refusal('live.json cannot be read, so the release stops.');
  }
  return { commit, level, run, time };
}

export function checkLevel(level: number, live: LiveRecord | undefined): void {
  if (live && level < live.level) {
    throw new Refusal(
      `This version cannot run any more: its compatibility level is ${level}, and production ` +
        `is at level ${live.level}. Release a version of level ${live.level} or higher.`,
    );
  }
}

export function publicSummary(
  plan: unknown,
  { version, run, live }: { version: string; run: string; live?: LiveRecord },
): string[] {
  if (!COMMIT.test(version) || !/^\d+$/.test(run)) {
    throw new Refusal('The version or the run number is not one.');
  }
  const changes = listPlanChanges(plan);
  return [
    '## Production release plan',
    '',
    `Version: ${version}`,
    `Live now: ${live?.commit ?? 'none'}`,
    '',
    '```',
    ...(changes.length > 0 ? changes : ['No changes.']),
    '```',
    '',
    'To see the full plan, run this on your computer:',
    '',
    `    npm run release:plan -- prod ${run}`,
  ];
}

const SAVED = ['plan.txt', 'apply.txt'] as const;
type Saved = (typeof SAVED)[number];

/** Each saved file of a run, from the newest attempt that has it. */
export function latestFiles(keys: string[], run: string): Partial<Record<Saved, string>> {
  const found: Partial<Record<Saved, string>> = {};
  for (const name of SAVED) {
    const pattern = new RegExp(`^plans/prod/${run}-(\\d+)/${name.replace('.', '\\.')}$`);
    const newest = keys
      .flatMap((key) => {
        const attempt = pattern.exec(key)?.[1];
        return attempt ? [{ key, attempt: Number(attempt) }] : [];
      })
      .sort((a, b) => b.attempt - a.attempt)[0];
    if (newest) found[name] = newest.key;
  }
  return found;
}

export interface ShowDeps {
  env: Record<string, string | undefined>;
  /** Runs the AWS CLI. Its own error text is not shown: it names the bucket. */
  aws(args: string[]): { status: number | null; stdout: string };
  log(line: string): void;
}

export function showPlan(deps: ShowDeps, args: string[]): void {
  const [environment, run = '', ...rest] = args;
  if (environment !== 'prod' || !/^\d+$/.test(run) || rest.length > 0) {
    throw new Refusal('Usage: npm run release:plan -- prod <run>');
  }
  const { env } = deps;
  if (env.CI || env.GITHUB_ACTIONS) {
    throw new Refusal('The full plan is for your own computer, never in CI.');
  }
  if (!env.AWS_PROFILE) throw new Refusal('Set AWS_PROFILE for this run.');
  const bucket = env.TF_STATE_BUCKET ?? '';
  if (!/^hs-ssom-tfstate-[0-9a-f]{10}$/.test(bucket)) {
    throw new Refusal("Set TF_STATE_BUCKET to this project's state bucket for this run.");
  }
  const read = (commandArgs: string[]) => {
    const result = deps.aws(commandArgs);
    if (result.status !== 0) {
      throw new Refusal(
        'Could not read from AWS. Sign in with "aws login --profile hs-ssom" and try again.',
      );
    }
    return result.stdout;
  };

  const listed = read([
    's3api',
    'list-objects-v2',
    '--bucket',
    bucket,
    '--prefix',
    `plans/prod/${run}-`,
    '--query',
    'Contents[].Key',
    '--output',
    'json',
  ]);
  const found = latestFiles((JSON.parse(listed || 'null') as string[] | null) ?? [], run);
  if (!found['plan.txt']) {
    throw new Refusal(`No saved plan for run ${run}. Saved plans are removed after 7 days.`);
  }
  for (const name of SAVED) {
    const key = found[name];
    if (!key) {
      deps.log(`There is no ${name} yet.`);
      continue;
    }
    deps.log(`----- ${key} -----`);
    deps.log(read(['s3', 'cp', `s3://${bucket}/${key}`, '-']));
  }
}

const readLive = (path: string | undefined) => {
  if (path === 'none') return undefined;
  let file: string;
  try {
    file = readFileSync(path ?? '', 'utf8');
  } catch {
    file = '';
  }
  return parseLive(file);
};

async function main(args: string[]): Promise<void> {
  const [command, ...rest] = args;
  if (command === 'show') {
    showPlan(
      {
        env: process.env,
        aws(awsArgs) {
          const result = spawnSync('aws', [...awsArgs, '--no-cli-pager'], {
            encoding: 'utf8',
            maxBuffer: 64 * 1024 * 1024,
          });
          return { status: result.status, stdout: result.stdout ?? '' };
        },
        log: (line) => console.log(line),
      },
      rest,
    );
  } else if (command === 'level' && rest.length === 2) {
    checkLevel(parseLevel(readFileSync(rest[0]!, 'utf8')), readLive(rest[1]));
    console.log('Compatibility: this version may run.');
  } else if (command === 'summary' && rest.length === 3) {
    const [version, run, live] = rest as [string, string, string];
    const plan: unknown = JSON.parse(await text(process.stdin));
    for (const line of publicSummary(plan, { version, run, live: readLive(live) })) {
      console.log(line);
    }
  } else {
    throw new Refusal(
      'Usage: node scripts/release-plan.ts level <file> <live|none> | summary <commit> <run> <live|none>',
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    // Another error's message can quote the plan or a path.
    console.error(
      error instanceof Refusal ? error.message : 'Could not read the plan, so the release stops.',
    );
    process.exitCode = 1;
  }
}
