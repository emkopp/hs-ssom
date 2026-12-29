// Writes what an environment currently is to a file on this computer, which Git ignores:
//
//   npm run status -- dev     writes dev-status.local.md
//   npm run status -- prod    writes prod-status.local.md
//
// It only reads: OpenTofu's outputs, this checkout's last commit, and, when the GitHub
// command is available, the latest release. For dev it also rewrites the settings file that
// local development uses, which production never touches. Teardown and rebuild run it when
// they finish. A release runs in GitHub, so run it yourself after one.
//
// It holds addresses and IDs, never passwords, tokens, account numbers, or email
// addresses. Keep it out of the repository all the same: the repository is public.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { toEnvironment, type Environment } from './owner.ts';
import { buildRuntimeConfig, type Outputs } from './publish-web.ts';

const statusFile = (environment: Environment) => `${environment}-status.local.md`;
export const STATUS_FILE = statusFile('dev');
export const WEB_CONFIG = 'apps/web/public/config.json';

// Only these are written, so an output added later cannot put a secret in the file.
const SHOWN = [
  ['Site address', 'site_url'],
  ['Assigned address', 'assigned_url'],
  ['Own domain address', 'domain_url'],
  ['Domain record target', 'domain_target'],
  ['Sign-in address', 'auth_domain'],
  ['User pool ID', 'user_pool_id'],
  ['App client ID', 'client_id'],
  ['Sign-up', 'sign_up'],
  ['Region', 'region'],
  ['Web bucket', 'web_bucket'],
  ['CDN distribution ID', 'distribution_id'],
] as const;

export interface Deps {
  env: Record<string, string | undefined>;
  /** Runs a command from the repository root and returns what it prints. */
  run(command: string, args: string[]): { status: number | null; stdout: string };
  /** The path is relative to the repository root. */
  writeFile(path: string, text: string): void;
  now(): Date;
  log(line: string): void;
}

export function parseEnvironment(args: string[]): Environment {
  const environment = args.length === 1 ? toEnvironment(args[0]) : undefined;
  if (!environment) throw new Error('Use npm run status -- dev, or npm run status -- prod.');
  return environment;
}

/**
 * Dev's release runs on the commit it releases. Production's is started by hand with the
 * version as input, so the run's commit is only main's newest and is not shown.
 */
function latestRelease(deps: Deps, environment: Environment): string {
  const result = deps.run('gh', [
    'run',
    'list',
    '--workflow',
    environment === 'dev' ? 'release.yml' : 'release-prod.yml',
    '--limit',
    '1',
    '--json',
    'status,conclusion,headSha,updatedAt',
  ]);
  if (result.status !== 0)
    return 'Latest release: not read (is the GitHub command installed and signed in?)';
  const [run] = JSON.parse(result.stdout) as Record<string, string>[];
  if (!run) return 'Latest release: none';
  const commit = environment === 'dev' ? `commit ${run.headSha?.slice(0, 7)}, ` : '';
  return `Latest release: ${run.conclusion || run.status}, ${commit}${run.updatedAt}`;
}

export function writeStatus(deps: Deps, environment: Environment = 'dev'): void {
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('The status file is for your own computer, never CI.');
  }
  if (!deps.env.AWS_PROFILE) throw new Error('Set AWS_PROFILE for this run.');

  const read = deps.run('tofu', [`-chdir=infra/envs/${environment}`, 'output', '-json']);
  if (read.status !== 0) {
    throw new Error(
      `Could not read ${environment}. Sign in with "aws login --profile hs-ssom". Nothing was changed.`,
    );
  }
  const outputs = JSON.parse(read.stdout) as Outputs;
  const commit = deps.run('git', ['log', '-1', '--format=%h %s']);
  // The local web app signs in to dev only.
  const config =
    environment === 'dev' && outputs.site_url
      ? buildRuntimeConfig(outputs, environment)
      : undefined;

  const lines = [
    `# ${environment} status (private, local only)`,
    '',
    `Written by \`npm run status -- ${environment}\`. Git ignores this file. Do not edit it: the next`,
    'run replaces it.',
    '',
    `- Written: ${deps.now().toISOString()}`,
    `- State: ${outputs.site_url ? 'Deployed' : 'Not deployed (torn down, or never built)'}`,
    `- This checkout: ${commit.status === 0 ? commit.stdout.trim() : 'not read'}`,
    `- ${latestRelease(deps, environment)}`,
  ];

  if (outputs.site_url) {
    lines.push('', '| Item | Value |', '|------|-------|');
    for (const [label, name] of SHOWN) {
      const value = outputs[name]?.value;
      // An empty value means the environment does not use that item.
      if (typeof value === 'string' && value !== '') lines.push(`| ${label} | \`${value}\` |`);
    }
  }

  if (config) {
    deps.writeFile(WEB_CONFIG, `${JSON.stringify(config, null, 2)}\n`);
    lines.push(
      '',
      `\`${WEB_CONFIG}\` was updated to match. \`npm run dev\` reads it, for sign-in in both`,
      'the web app and the local API.',
    );
  } else if (environment === 'dev') {
    lines.push('', `Any \`${WEB_CONFIG}\` left from before points at resources that are gone.`);
  }

  const file = statusFile(environment);
  deps.writeFile(file, `${lines.join('\n')}\n`);
  deps.log(`wrote ${file}${config ? ` and ${WEB_CONFIG}` : ''}`);
}

function main(): void {
  const environment = parseEnvironment(process.argv.slice(2));
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const deps: Deps = {
    env: process.env,
    run(command, args) {
      const result = spawnSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      return { status: result.status, stdout: result.stdout ?? '' };
    },
    writeFile(path, text) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    },
    now: () => new Date(),
    log: (line) => console.log(line),
  };
  writeStatus(deps, environment);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
