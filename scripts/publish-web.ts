// Publishes the built web app after "tofu apply". Run: node scripts/publish-web.ts dev
// The release workflow runs it, and so does the owner's rebuild. Agents must not: it
// changes stored data in AWS (II.6).
//
// - Files are only added or replaced. Old hashed files stay, so open pages keep working.
// - index.html goes last, after everything it refers to.
// - config.json comes from OpenTofu outputs, once the sign-in outputs exist
//   (specs/001-walking-skeleton/contracts/web-and-auth.md, "Runtime configuration").
import { runtimeConfigSchema, type RuntimeConfig } from '@hs-ssom/shared';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export type Outputs = Record<string, { value: unknown }>;

const CONFIG = 'config.json';
const INDEX = 'index.html';

function cacheControlFor(file: string): string {
  // Vite puts a content hash in asset names, so a name's contents never change.
  if (file.startsWith('assets/')) return 'public, max-age=31536000, immutable';
  if (file === CONFIG) return 'no-store';
  return 'no-cache';
}

/** The upload order. A config.json in the build folder is always ignored. */
export function planUploads(files: string[], options: { includeConfig: boolean }) {
  if (!files.includes(INDEX)) {
    throw new Error(`The build has no ${INDEX}. Run the web build first.`);
  }
  const others = files.filter((file) => file !== INDEX && file !== CONFIG);
  const assets = others.filter((file) => file.startsWith('assets/')).sort();
  const rest = others.filter((file) => !file.startsWith('assets/')).sort();
  return [...assets, ...rest, ...(options.includeConfig ? [CONFIG] : []), INDEX].map((file) => ({
    file,
    cacheControl: cacheControlFor(file),
  }));
}

const SIGN_IN_OUTPUTS = ['user_pool_id', 'client_id', 'auth_domain'];

/** Returns undefined while no sign-in outputs exist. Fails if only some do. */
export function buildRuntimeConfig(outputs: Outputs): RuntimeConfig | undefined {
  if (SIGN_IN_OUTPUTS.every((name) => outputs[name] === undefined)) return undefined;
  // The schema rejects any missing or invalid value.
  return runtimeConfigSchema.parse({
    region: outputs.region?.value,
    userPoolId: outputs.user_pool_id?.value,
    clientId: outputs.client_id?.value,
    authDomain: outputs.auth_domain?.value,
    signUp: outputs.sign_up?.value,
  });
}

function requiredOutput(outputs: Outputs, name: string): string {
  const value = outputs[name]?.value;
  if (typeof value !== 'string' || value === '') {
    throw new Error(`OpenTofu has no "${name}" output.`);
  }
  return value;
}

const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8',
};

export interface PublishOptions {
  distDir: string;
  /** Paths inside distDir, with forward slashes. */
  files: string[];
  outputs: Outputs;
  /** Saves the generated config.json outside the build folder and returns its path. */
  writeConfig(text: string): string;
  /** Runs the AWS CLI and returns its exit code. */
  aws(args: string[]): number | null;
  log(line: string): void;
}

export function publishWeb(options: PublishOptions): void {
  // Everything is checked before the first upload.
  const bucket = requiredOutput(options.outputs, 'web_bucket');
  const distribution = requiredOutput(options.outputs, 'distribution_id');
  const config = buildRuntimeConfig(options.outputs);
  const uploads = planUploads(options.files, { includeConfig: config !== undefined });
  const configPath = config ? options.writeConfig(JSON.stringify(config)) : undefined;

  for (const { file, cacheControl } of uploads) {
    const source = file === CONFIG && configPath ? configPath : `${options.distDir}/${file}`;
    const contentType = CONTENT_TYPES[file.slice(file.lastIndexOf('.') + 1)];
    const status = options.aws([
      's3',
      'cp',
      source,
      `s3://${bucket}/${file}`,
      '--cache-control',
      cacheControl,
      ...(contentType ? ['--content-type', contentType] : []),
      // The normal output would print the bucket name in public logs.
      '--only-show-errors',
    ]);
    if (status !== 0) throw new Error(`Upload failed: ${file}`);
    options.log(`uploaded ${file}`);
  }
  if (!config) options.log(`${CONFIG} not published: sign-in does not exist yet.`);

  const status = options.aws([
    'cloudfront',
    'create-invalidation',
    '--distribution-id',
    distribution,
    '--paths',
    '/*',
    '--query',
    'Invalidation.Status',
    '--output',
    'text',
  ]);
  if (status !== 0) throw new Error('Could not invalidate the CloudFront cache.');
}

/** Only dev is deployed in this feature. */
export function parseEnvironment(args: string[]): 'dev' {
  if (args.length !== 1 || args[0] !== 'dev') {
    throw new Error('Usage: node scripts/publish-web.ts dev');
  }
  return 'dev';
}

function main(): void {
  const environment = parseEnvironment(process.argv.slice(2));
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const distDir = join(root, 'apps', 'web', 'dist');

  const tofu = spawnSync('tofu', [`-chdir=infra/envs/${environment}`, 'output', '-json'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (tofu.status !== 0) throw new Error('Could not read the OpenTofu outputs.');

  const files = readdirSync(distDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(distDir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));

  const temporary = mkdtempSync(join(tmpdir(), 'hs-publish-'));
  try {
    publishWeb({
      distDir,
      files,
      outputs: JSON.parse(tofu.stdout) as Outputs,
      writeConfig(text) {
        const path = join(temporary, CONFIG);
        writeFileSync(path, text);
        return path;
      },
      aws: (args) => spawnSync('aws', args, { cwd: root, stdio: 'inherit' }).status,
      log: (line) => console.log(line),
    });
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
