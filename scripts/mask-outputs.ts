// Tells GitHub Actions to hide an environment's own values for the rest of the job, before the
// steps whose error messages could quote them (the AWS CLI, curl, the browser tests). The
// release workflows run it after the apply: node scripts/mask-outputs.ts dev|prod
//
// A mask hides only what is printed after it, and only that exact text. It does not replace
// tofu-log.ts, which prints no value in the first place.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { awsErrorParts } from './tofu-log.ts';

// Public settings, short enough that hiding them would spoil the log.
const PUBLIC = new Set(['region', 'sign_up']);

/** "%" and line breaks have a meaning in a workflow command. */
const escape = (value: string) =>
  value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

export function maskCommands(outputs: Record<string, { value: unknown }>): string[] {
  const values = Object.entries(outputs).flatMap(([name, { value }]) => {
    if (PUBLIC.has(name)) return [];
    if (typeof value !== 'string') throw new Error(`The output "${name}" is not text.`);
    if (value === '') return [];
    // curl and the browser often name only the host.
    return value.startsWith('https://') ? [value, new URL(value).host] : [value];
  });
  if (values.length === 0) throw new Error('OpenTofu has no outputs to hide.');
  return [...new Set(values)].map((value) => `::add-mask::${escape(value)}`);
}

/** What to ask tofu for, or undefined when the arguments name no environment. */
export function outputArgs(args: string[]): string[] | undefined {
  const [environment] = args;
  if (args.length !== 1 || (environment !== 'dev' && environment !== 'prod')) return undefined;
  return [`-chdir=infra/envs/${environment}`, 'output', '-json'];
}

function main(args: string[]): number {
  const read = outputArgs(args);
  if (!read) {
    console.error('Usage: node scripts/mask-outputs.ts dev|prod');
    return 1;
  }
  const tofu = spawnSync('tofu', read, { encoding: 'utf8' });
  if (tofu.status !== 0) {
    const parts = awsErrorParts(tofu.stderr ?? '');
    console.error(['Could not read the OpenTofu outputs.', ...parts].join(' '));
    return 1;
  }
  try {
    for (const line of maskCommands(JSON.parse(tofu.stdout))) console.log(line);
    return 0;
  } catch {
    // An error's own message can quote a value.
    console.error('Could not hide the values, so the release stops.');
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
