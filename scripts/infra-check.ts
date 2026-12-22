// Checks all OpenTofu code without touching AWS: format, validate, offline tests, tflint,
// and a Trivy security scan. Run: npm run infra:check
//
// It never runs plan, apply, or destroy, never connects to a state backend, and needs no
// AWS credentials. It needs network access the first time, to download providers and
// Trivy's rules.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const roots = ['infra/bootstrap', 'infra/envs/dev', 'infra/envs/prod'];
const rootsWithTests = ['infra/bootstrap', 'infra/envs/dev', 'infra/envs/prod'];

export interface Step {
  name: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
}

export function checkSteps(repoRoot: string): Step[] {
  const tofu = (root: string, name: string, args: string[]): Step => ({
    name: `${name} ${root}`,
    command: 'tofu',
    args: [`-chdir=${root}`, ...args],
    // A separate data folder, so a real "tofu init" (with its backend) is left alone.
    env: { TF_DATA_DIR: join(repoRoot, 'dist', 'tofu-check', root.replace('infra/', '')) },
  });

  return [
    { name: 'format', command: 'tofu', args: ['fmt', '-check', '-recursive', 'infra'] },
    ...roots.flatMap((root) => [
      // "readonly" fails if the committed lock file does not match the pinned providers.
      tofu(root, 'init', [
        'init',
        '-backend=false',
        '-input=false',
        '-lockfile=readonly',
        '-no-color',
      ]),
      tofu(root, 'validate', ['validate', '-no-color']),
      ...(rootsWithTests.includes(root) ? [tofu(root, 'test', ['test', '-no-color'])] : []),
    ]),
    {
      name: 'tflint',
      command: 'tflint',
      args: ['--recursive', `--config=${join(repoRoot, '.tflint.hcl')}`],
    },
    {
      name: 'trivy',
      command: 'trivy',
      args: ['config', '--exit-code', '1', '--skip-dirs', '**/.terraform', 'infra'],
    },
  ];
}

/** Runs every step and returns the names of those that failed. */
export function runSteps(
  steps: Step[],
  run: (step: Step) => number | null,
  log: (line: string) => void = console.log,
): string[] {
  const failed: string[] = [];
  for (const step of steps) {
    log(`\n== ${step.name}`);
    if (run(step) !== 0) failed.push(step.name);
  }
  return failed;
}

function main(): void {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const failed = runSteps(checkSteps(repoRoot), (step) => {
    const result = spawnSync(step.command, step.args, {
      cwd: repoRoot,
      env: { ...process.env, ...step.env },
      stdio: 'inherit',
    });
    if (result.error) console.error(`could not run ${step.command}: ${result.error.message}`);
    return result.status;
  });

  if (failed.length > 0) {
    console.error(`\nFAILED: ${failed.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log('\nAll infrastructure checks passed.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
