// "npm run dev:shell": opens a PowerShell with the owner's settings for dev already set.
// Type "exit" to leave it, which also clears them.
//
// A script cannot set variables in the terminal that started it, so this opens a new
// shell inside it. The values are private and come from the tables in
// aws-account.local.md, which Git ignores: the repository is public.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = 'aws-account.local.md';

// Each variable, and how the first column of its table row starts.
const ROWS = {
  AWS_PROFILE: 'Local AWS sign-in profile',
  TF_VAR_alert_email: 'Budget alert recipient',
  TF_VAR_github_subject_prefix: 'GitHub subject prefix',
  TF_STATE_BUCKET: 'State bucket',
};

/** The first `value` in the second column of the row whose first column starts with label. */
function readRow(text: string, label: string): string | undefined {
  const row = text.split(/\r?\n/).find((line) => line.startsWith(`| ${label}`));
  return row?.split('|')[2]?.match(/`([^`]+)`/)?.[1];
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, FILE);
const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
const settings = Object.fromEntries(
  Object.entries(ROWS).map(([name, label]) => [name, readRow(text, label)]),
);
const missing = Object.entries(ROWS).filter(([name]) => !settings[name]);

if (missing.length > 0) {
  const labels = missing.map(([, label]) => `"${label}"`).join(', ');
  console.error(`Could not read these table rows from ${FILE}: ${labels}`);
  process.exitCode = 1;
} else {
  const names = Object.keys(ROWS).join(', ');
  console.log(`Set for dev: ${names}. Type "exit" to leave and clear them.`);

  // Ctrl+C is for whatever runs in the new shell, not for this script.
  process.on('SIGINT', () => {});
  const shell = spawn('pwsh', ['-NoLogo', '-NoExit'], {
    cwd: root,
    env: { ...process.env, ...settings },
    stdio: 'inherit',
  });
  shell.on('error', (error) => {
    console.error(`Could not open PowerShell: ${error.message}`);
    process.exitCode = 1;
  });
}
