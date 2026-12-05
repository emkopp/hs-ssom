// "npm run dev": starts the local database, the API, and the web app together
// (contracts/operations.md). Stop all of it with Ctrl+C. The database container keeps
// running; "docker compose down" stops it.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { localAuthEnv } from './local-auth.ts';
import { createLocalTables } from './local-tables.ts';
import { WEB_CONFIG } from './status.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const compose = spawnSync('docker', ['compose', 'up', '-d'], { cwd: root, stdio: 'inherit' });
if (compose.status !== 0) {
  console.error('Could not start the local database. Is Docker running?');
  process.exit(1);
}

// The database needs a moment before it accepts requests.
for (let attempt = 1; ; attempt += 1) {
  try {
    await createLocalTables(process.env.DYNAMODB_ENDPOINT);
    break;
  } catch (error) {
    if (attempt === 30) throw error;
    await sleep(1000);
  }
}

const configFile = join(root, WEB_CONFIG);
const auth = localAuthEnv(
  process.env,
  existsSync(configFile) ? readFileSync(configFile, 'utf8') : undefined,
);
if (auth.warning) console.warn(auth.warning);

// Each is run with this Node program directly, which also works on Windows.
const start = (args: string[], cwd: string, env = process.env) =>
  spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
const children: ChildProcess[] = [
  // "--watch" restarts the API when a file it uses changes.
  start(['--watch', 'apps/api/src/local/server.ts'], root, auth.env),
  start([join(root, 'node_modules/vite/bin/vite.js')], join(root, 'apps/web')),
];

let stopping = false;
const stop = (code: number) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
};
// If either one stops, stop the other too, rather than leave half of the app running.
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
