// Runs "tofu init", "plan", or "apply" for a workflow, whose logs are public. OpenTofu's own
// output quotes IDs, bucket names, addresses, ARNs, and outputs, so none of it is printed.
// This prints only what it picks out of the machine-readable output:
//   - plan: the summary of plan-summary.ts;
//   - apply: each resource's address and action, and the counts;
//   - a failure: the resource, the file and line, OpenTofu's title, and the AWS error code.
//
//   node scripts/tofu-log.ts -chdir=infra/envs/dev plan -input=false -out=release.tfplan
//
// It exits as tofu did. There is no switch that prints the raw output. Production's release
// gives "--full-output=FILE" before the command: all that tofu said goes to that file, which
// the workflow saves in the private state bucket. The log is the same with and without it.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { scrubAddress, summarizePlan } from './plan-summary.ts';

export type Runner = (
  args: string[],
  onLine: (line: string, stream: 'stdout' | 'stderr') => void,
) => Promise<number>;

export interface Options {
  run: Runner;
  log(line: string): void;
}

const COMMANDS = new Set(['init', 'plan', 'apply']);
const WITHHELD = 'withheld, because this log is public';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function parse(line: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return isObject(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The names that the AWS SDK puts in an error. Each pattern admits no ID, name, or ARN. */
export function awsErrorParts(text: string): string[] {
  const operation = /operation error ([A-Za-z0-9 ]{1,40}?): ([A-Za-z]{1,60})\b/.exec(text);
  const code = /api error ([A-Za-z]{1,60}(?:\.[A-Za-z]{1,60})?)/.exec(text);
  const status = /StatusCode: (\d{3})\b/.exec(text);
  const action = /not authorized to perform:? ([a-z0-9-]{1,40}:[A-Za-z*]{1,60})/.exec(text);
  return [
    ...(operation ? [`${operation[1]} ${operation[2]}`] : []),
    ...(code ? [`error ${code[1]}`] : []),
    ...(status ? [`status ${status[1]}`] : []),
    ...(action ? [`not allowed: ${action[1]}`] : []),
  ];
}

/**
 * As much of a message's title as cannot hold a value: one of OpenTofu's own titles, which are
 * words only, or the start of the AWS provider's "reading S3 Bucket (name): ...".
 */
function safeTitle(summary: unknown): string {
  if (typeof summary === 'string') {
    if (summary.length <= 100 && /^[A-Z][A-Za-z_]*(?: [A-Za-z_,']+)*\.?$/.test(summary)) {
      return summary;
    }
    const doing = /^([a-z]+ing(?: (?:[A-Za-z]{1,20}|S3|V2|EC2))+?) ?[(:]/.exec(summary);
    if (doing) return doing[1]!;
  }
  return `(message ${WITHHELD})`;
}

function describeError(diagnostic: Record<string, unknown>): string[] {
  const lines = [`Error: ${safeTitle(diagnostic.summary)}`];
  if (typeof diagnostic.address === 'string') {
    lines.push(`  resource: ${scrubAddress(diagnostic.address)}`);
  }
  const range = isObject(diagnostic.range) ? diagnostic.range : {};
  const start = isObject(range.start) ? range.start : {};
  if (typeof range.filename === 'string' && /^[\w./\\-]+\.(tf|hcl|tofu)$/.test(range.filename)) {
    lines.push(`  at: ${range.filename} line ${Number(start.line)}`);
  }
  const parts = awsErrorParts(`${String(diagnostic.summary)} ${String(diagnostic.detail)}`);
  if (parts.length > 0) lines.push(`  AWS: ${parts.join(', ')}`);
  return lines;
}

const word = (value: unknown) =>
  typeof value === 'string' && /^[a-z-]+$/.test(value) ? value : 'change';

/** One line about a resource being applied, if the message is one. */
function progress(message: Record<string, unknown>): string | undefined {
  const hook = isObject(message.hook) ? message.hook : {};
  const resource = isObject(hook.resource) ? hook.resource : {};
  if (typeof resource.addr !== 'string') return undefined;
  const what = `${scrubAddress(resource.addr)}: ${word(hook.action)}`;
  const after = ` after ${Number(hook.elapsed_seconds)}s`;
  if (message.type === 'apply_start') return `${what} started`;
  if (message.type === 'apply_progress') return `${what} still going${after}`;
  if (message.type === 'apply_complete') return `${what} complete${after}`;
  if (message.type === 'apply_errored') return `${what} failed`;
  return undefined;
}

/** A message as tofu would have shown it to a person, with what an error says about itself. */
function fullText(line: string, message: Record<string, unknown> | undefined): string {
  if (typeof message?.['@message'] !== 'string') return line;
  const diagnostic = isObject(message.diagnostic) ? message.diagnostic : {};
  const { address, detail } = diagnostic;
  return [
    message['@message'],
    ...(typeof address === 'string' ? [`  resource: ${address}`] : []),
    ...(typeof detail === 'string' && detail !== '' ? [detail] : []),
  ].join('\n');
}

/** Runs one command, printing only safe lines. Returns its exit status. */
async function runCleaned(
  command: string,
  args: string[],
  options: Options,
  fullOutput?: string,
): Promise<number> {
  const warnings = new Set<string>();
  const unread: string[] = [];
  let errors = 0;
  if (fullOutput) writeFileSync(fullOutput, '');

  const status = await options.run(args, (line, stream) => {
    const message = stream === 'stdout' ? parse(line) : undefined;
    // Written line by line, so that a run that is cut off leaves what it had.
    if (fullOutput) appendFileSync(fullOutput, `${fullText(line, message)}\n`);
    if (!message) {
      unread.push(line);
      return;
    }
    if (message.type === 'diagnostic' && isObject(message.diagnostic)) {
      if (message.diagnostic.severity === 'warning') {
        warnings.add(safeTitle(message.diagnostic.summary));
      } else {
        errors += 1;
        for (const text of describeError(message.diagnostic)) options.log(text);
      }
      return;
    }
    if (command !== 'apply') return;
    const changes = isObject(message.changes) ? message.changes : {};
    if (message.type === 'change_summary' && changes.operation === 'apply') {
      const counts = [
        `${Number(changes.add)} added`,
        `${Number(changes.change)} changed`,
        `${Number(changes.remove)} destroyed`,
        `${Number(changes.import)} imported`,
        `${Number(changes.forget)} forgotten`,
      ];
      options.log(`Apply complete! Resources: ${counts.join(', ')}.`);
      return;
    }
    const text = progress(message);
    if (text) options.log(text);
  });

  for (const title of warnings) options.log(`Warning: ${title}`);
  if (status === 0) return 0;

  if (errors === 0) {
    options.log(`tofu ${command} failed with status ${status}. Its output is ${WITHHELD}.`);
    const parts = awsErrorParts(unread.join(' '));
    if (parts.length > 0) options.log(`  AWS: ${parts.join(', ')}`);
  } else {
    options.log(`The rest of each message is ${WITHHELD}.`);
  }
  options.log('To see it all, run the same command on your computer (docs/setup.md).');
  return status;
}

/** Reads the saved plan and prints its summary. */
async function printSummary(chdir: string[], planFile: string, options: Options): Promise<number> {
  const json: string[] = [];
  const status = await options.run([...chdir, 'show', '-json', planFile], (line, stream) => {
    if (stream === 'stdout') json.push(line);
  });
  try {
    if (status !== 0) throw new Error('tofu show failed');
    for (const line of summarizePlan(JSON.parse(json.join('\n')))) options.log(line);
    return 0;
  } catch {
    // The parser's own message can quote the input.
    options.log('The plan could not be summarised, so this step fails.');
    return 1;
  }
}

/** Node's error for a program that does not start lists its arguments, so it is not shown. */
function started({ run, log }: Options): Options {
  return {
    log,
    async run(args, onLine) {
      try {
        return await run(args, onLine);
      } catch {
        log('Could not run tofu.');
        return 127;
      }
    },
  };
}

export async function runTofu(args: string[], given: Options): Promise<number> {
  const options = started(given);
  const at = args.findIndex((arg) => !arg.startsWith('-'));
  const command = args[at];
  if (command === undefined || !COMMANDS.has(command)) {
    throw new Error('Usage: node scripts/tofu-log.ts [-chdir=DIR] init|plan|apply [options]');
  }
  const own = '--full-output=';
  const before = args.slice(0, at);
  const chdir = before.filter((arg) => !arg.startsWith(own));
  const fullOutput = before.find((arg) => arg.startsWith(own))?.slice(own.length);
  const rest = args.slice(at + 1);

  if (command !== 'plan') {
    const status = await runCleaned(
      command,
      [...chdir, command, '-json', ...rest],
      options,
      fullOutput,
    );
    if (status === 0 && command === 'init') options.log('tofu init: ok');
    return status;
  }

  // The summary is read from a saved plan. One that nobody asked to keep is removed.
  const asked = rest.find((arg) => arg.startsWith('-out='))?.slice('-out='.length);
  const temporary = asked === undefined ? mkdtempSync(join(tmpdir(), 'hs-plan-')) : undefined;
  const planFile = asked ?? join(temporary!, 'plan');
  try {
    const out = asked === undefined ? [`-out=${planFile}`] : [];
    const status = await runCleaned(
      command,
      [...chdir, command, '-json', ...rest, ...out],
      options,
      fullOutput,
    );
    return status === 0 ? await printSummary(chdir, planFile, options) : status;
  } finally {
    if (temporary) rmSync(temporary, { recursive: true, force: true });
  }
}

const runTofuProgram: Runner = (args, onLine) =>
  new Promise((done, fail) => {
    const child = spawn('tofu', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    createInterface({ input: child.stdout }).on('line', (line) => onLine(line, 'stdout'));
    createInterface({ input: child.stderr }).on('line', (line) => onLine(line, 'stderr'));
    child.on('error', fail);
    // "close" comes after both outputs have ended.
    child.on('close', (status) => done(status ?? 1));
  });

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runTofu(process.argv.slice(2), {
    run: runTofuProgram,
    log: (line) => console.log(line),
  });
}
