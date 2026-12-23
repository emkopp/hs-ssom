// Safety rules for the GitHub Actions workflows. The repository is public, so a mistake
// here could hand AWS access to a stranger. These tests read the workflow files; they do
// not prove how GitHub behaves.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Step {
  name?: string;
  if?: string;
  id?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
}
interface Job {
  uses?: string;
  needs?: string | string[];
  if?: string;
  environment?: string;
  permissions?: Record<string, string>;
  steps?: Step[];
}
interface Workflow {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  concurrency?: { group: string; 'cancel-in-progress': boolean };
  jobs: Record<string, Job>;
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const folder = join(repoRoot, '.github', 'workflows');
const read = (file: string) => readFileSync(join(folder, file), 'utf8');
const load = (file: string) => parse(read(file)) as Workflow;

const files = () => readdirSync(folder).filter((file) => file.endsWith('.yml'));
const allJobs = () =>
  files().flatMap((file) =>
    Object.entries(load(file).jobs).map(([id, job]) => ({ file, id, job })),
  );
const allSteps = () =>
  allJobs().flatMap(({ file, id, job }) => (job.steps ?? []).map((step) => ({ file, id, step })));
const usesAws = (job: Job) =>
  (job.steps ?? []).some((s) => s.uses?.startsWith('aws-actions/configure-aws-credentials@'));
const script = (job: Job) => (job.steps ?? []).map((s) => s.run ?? '').join('\n');
/** The role secrets a job refers to, each listed once. */
const roleSecrets = (job: Job) => [
  ...new Set(JSON.stringify(job).match(/secrets\.AWS_ROLE_[A-Z_]+/g) ?? []),
];

describe('all workflows', () => {
  it('are the three expected files', () => {
    expect(files().sort()).toEqual(['checks.yml', 'pr.yml', 'release.yml']);
  });

  it('pin every action to a full commit', () => {
    for (const { step } of allSteps()) {
      if (step.uses) expect(step.uses).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
    }
  });

  it('use only the action commits recorded in the verification record', () => {
    const record = readFileSync(
      join(repoRoot, 'specs/001-walking-skeleton/verification.md'),
      'utf8',
    );
    for (const { step } of allSteps()) {
      if (!step.uses) continue;
      const [action, commit] = step.uses.split('@');
      expect(record).toMatch(new RegExp(`\\\`${action}\\\` \\|[^\\n]*\\\`${commit}\\\``));
    }
  });

  it('give read-only repository access by default', () => {
    for (const file of files()) {
      expect(load(file).permissions).toEqual({ contents: 'read' });
    }
  });

  it('never use pull_request_target', () => {
    for (const file of files()) {
      expect(Object.keys(load(file).on)).not.toContain('pull_request_target');
    }
  });

  it('never leave the repository token on disk', () => {
    const checkouts = allSteps().filter((s) => s.step.uses?.startsWith('actions/checkout@'));
    expect(checkouts.length).toBeGreaterThan(0);
    for (const { step } of checkouts) expect(step.with?.['persist-credentials']).toBe(false);
  });

  // Text from a pull request placed inside a script could run as a command.
  it('never put ${{ }} expressions inside a script', () => {
    for (const { step } of allSteps()) expect(step.run ?? '').not.toContain('${{');
  });

  it('never upload files as public workflow artifacts or share caches', () => {
    for (const { step } of allSteps()) {
      expect(step.uses ?? '').not.toMatch(/upload-artifact|actions\/cache/);
      if (step.uses?.startsWith('actions/setup-node@')) {
        expect(step.with?.['package-manager-cache']).toBe(false);
      }
    }
  });

  it('give an identity token only to jobs that sign in to AWS', () => {
    for (const { job } of allJobs()) {
      expect(job.permissions?.['id-token'] === 'write').toBe(usesAws(job));
    }
  });

  it('run no install scripts in jobs that can reach AWS', () => {
    for (const { job } of allJobs().filter((j) => usesAws(j.job))) {
      expect(script(job)).toContain('npm ci --ignore-scripts');
    }
  });

  it('hide the account ID when signing in', () => {
    for (const { step } of allSteps()) {
      if (step.uses?.startsWith('aws-actions/')) {
        expect(step.with).toMatchObject({ 'aws-region': 'us-east-2', 'mask-aws-account-id': true });
      }
    }
  });

  it('never destroy anything or skip the review of a plan', () => {
    for (const file of files()) {
      expect(read(file)).not.toMatch(/tofu[^\n]*\bdestroy\b|-auto-approve/);
    }
  });
});

// The sign-in action prints the role's unique ID, and has no setting to stop it. GitHub masks
// the value of a secret that the job uses, so each job names the ID of its own role.
describe('the role ID in the logs', () => {
  const signingIn = [
    { file: 'pr.yml', id: 'preview', role: 'AWS_ROLE_PR_PLAN' },
    { file: 'release.yml', id: 'plan', role: 'AWS_ROLE_MAIN_PLAN' },
    { file: 'release.yml', id: 'release', role: 'AWS_ROLE_DEPLOY' },
  ];
  const bash =
    process.platform === 'win32'
      ? join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'bin', 'bash.exe')
      : 'bash';
  const stepsOf = (file: string, id: string) => load(file).jobs[id]!.steps!;
  const signInAt = (steps: Step[]) =>
    steps.findIndex((s) => s.uses?.startsWith('aws-actions/configure-aws-credentials@'));
  const requireStep = (file: string, id: string) =>
    stepsOf(file, id).find((s) => s.name === 'Require the AWS settings')!;

  it('is known for every job that signs in', () => {
    const names = allJobs()
      .filter(({ job }) => usesAws(job))
      .map(({ file, id }) => `${file} ${id}`);
    expect(names.sort()).toEqual(signingIn.map(({ file, id }) => `${file} ${id}`).sort());
  });

  describe.each(signingIn)('$file $id', ({ file, id, role }) => {
    it('requires the ID of its own role and no other, before it signs in', () => {
      const steps = stepsOf(file, id);
      const signIn = steps[signInAt(steps)]!;
      expect(signIn.with?.['role-to-assume']).toBe(`\${{ secrets.${role} }}`);

      const at = steps.findIndex((s) => s.name === 'Require the AWS settings');
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(signInAt(steps));
      const required = steps[at]!;
      expect(required.if).toBeUndefined();
      expect(required.env!.ROLE_ID).toBe(`\${{ secrets.${role}_ID }}`);
      expect(JSON.stringify(load(file).jobs[id]).match(/secrets\.AWS_ROLE_\w+_ID\b/g)).toEqual([
        `secrets.${role}_ID`,
      ]);
    });

    // The step is run as written, with made-up values for everything it is given.
    const check = (roleId: string) => {
      const step = requireStep(file, id);
      const given = Object.fromEntries(Object.keys(step.env!).map((name) => [name, 'made-up']));
      const result = spawnSync(bash, ['-c', step.run!], {
        env: { ...process.env, ...given, ROLE_ID: roleId },
        encoding: 'utf8',
      });
      return { status: result.status, output: result.stdout + result.stderr };
    };

    it('passes a role’s unique ID', () => {
      expect(check('AROAMADEUPMADEUP12345')).toEqual({ status: 0, output: '' });
    });

    it('stops when it is missing', () => {
      const result = check('');
      expect(result.status).toBe(1);
      expect(result.output).toContain('ROLE_ID');
    });

    it.each([
      ['an ARN', 'arn:aws:iam::123456789012:role/made-up'],
      ['a role name', 'hs-ssom-ci-made-up'],
      ['a user’s ID', 'AIDAMADEUPMADEUP12345'],
      ['the ID with a session name', 'AROAMADEUPMADEUP12345:made-up'],
      ['the ID with a line break', 'AROAMADEUPMADEUP12345\n'],
      ['the ID with text before it', 'made-up AROAMADEUPMADEUP12345'],
      ['an ID that is too short', 'AROASHORT'],
    ])('refuses %s, without printing it', (_, value) => {
      const result = check(value);
      expect(result.status).toBe(1);
      expect(result.output).toContain(`${role}_ID`);
      expect(result.output).toContain('public log');
      expect(result.output).not.toContain(value.trim());
    });
  });
});

// These logs are public, and OpenTofu's own output quotes IDs, names, addresses, and ARNs.
describe('what the logs may show', () => {
  // A command continued with "\\" is one command, so it is matched as one.
  const joined = (run: string) => run.replace(/\\\r?\n\s*/g, ' ');
  const runs = () => allSteps().flatMap(({ step }) => (step.run ? [joined(step.run)] : []));
  const RAW = /\btofu\s+(-chdir=\S+\s+)?(init|plan|apply|refresh|import|state)\b/;
  const ALLOWED =
    /=\$\(tofu -chdir=\S+ output -raw \w+\)$|show -json release\.tfplan 2>\/dev\/null \| node scripts\/plan-guard\.ts$/;
  const stateReads = (run: string) =>
    run.split('\n').filter((line) => /\btofu\s.*\b(show|output)\b/.test(line));

  it('sees a command that is continued on the next line', () => {
    const show = joined('tofu -chdir=infra/envs/dev \\\n  show release.tfplan');
    expect(stateReads(show)).toHaveLength(1);
    expect(stateReads(show)[0]).not.toMatch(ALLOWED);
    expect(joined('tofu \\\r\n  apply release.tfplan')).toMatch(RAW);
  });

  it('runs init, plan, and apply only through the script that cleans their output', () => {
    for (const run of runs()) {
      expect(run).not.toMatch(RAW);
    }
    expect(
      runs()
        .join('\n')
        .match(/node scripts\/tofu-log\.ts /g)!.length,
    ).toBeGreaterThan(5);
  });

  it('reads state only into a variable or the plan guard', () => {
    for (const run of runs()) {
      for (const line of stateReads(run)) expect(line).toMatch(ALLOWED);
    }
  });

  it('keeps the failure of a command whose output is piped on', () => {
    for (const run of runs().filter((r) => /tofu-log\.ts [^\n]*\|/.test(r))) {
      expect(run).toContain('set -euo pipefail');
    }
  });

  it('masks dev’s values after the apply, before anything else could quote them', () => {
    const steps = load('release.yml').jobs.release!.steps!;
    const at = (text: string) => steps.findIndex((s) => s.run?.includes(text) === true);
    const mask = at('node scripts/mask-outputs.ts dev');
    expect(mask).toBeGreaterThan(at('tofu-log.ts -chdir=infra/envs/dev apply'));
    expect(mask).toBeLessThan(at('node scripts/publish-web.ts dev'));
    expect(steps[mask]!.if).toBeUndefined();
  });
});

describe('checks.yml', () => {
  it('can be called by other workflows, with no secrets and no AWS access', () => {
    const workflow = load('checks.yml');
    expect(Object.keys(workflow.on)).toEqual(['workflow_call']);
    expect(read('checks.yml')).not.toContain('secrets.');
    expect(Object.values(workflow.jobs).some(usesAws)).toBe(false);
  });

  it('runs every required check', () => {
    const run = script(load('checks.yml').jobs.checks!);
    for (const command of [
      'npm run check',
      'npm test',
      'npm run test:integration',
      'npm run build',
      'npm run infra:check',
    ]) {
      expect(run).toContain(command);
    }
  });

  describe('a pull request that changes only documents', () => {
    // As in "the fast tag" below: on Windows, use the bash that comes with Git.
    const bash =
      process.platform === 'win32'
        ? join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'bin', 'bash.exe')
        : 'bash';
    const steps = () => load('checks.yml').jobs.checks!.steps!;
    const detect = () => steps().find((s) => s.id === 'changes')!;

    /** Runs the step in a new repository whose last commit adds these files. */
    const decide = (event: string, changed: string[]) => {
      const repo = mkdtempSync(join(tmpdir(), 'changes-'));
      const git = (...args: string[]) =>
        execFileSync(
          'git',
          ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args],
          { cwd: repo, stdio: 'pipe' },
        );
      git('init');
      git('commit', '--allow-empty', '-m', 'base');
      for (const file of changed) {
        mkdirSync(dirname(join(repo, file)), { recursive: true });
        writeFileSync(join(repo, file), 'text');
      }
      git('add', '-A');
      git('commit', '--allow-empty', '-m', 'change');
      writeFileSync(join(repo, '.output'), '');
      execFileSync(bash, ['-c', detect().run!], {
        cwd: repo,
        env: { ...process.env, EVENT: event, GITHUB_OUTPUT: '.output' },
        stdio: 'pipe',
      });
      const result = readFileSync(join(repo, '.output'), 'utf8').trim();
      rmSync(repo, { recursive: true, force: true });
      return result;
    };

    it('is recognised', () => {
      const documents = ['README.md', 'docs/a/diagram.svg', 'specs/009-x/tasks.md'];
      expect(decide('pull_request', documents)).toBe('docs_only=true');
    });

    it.each([
      ['code', 'apps/web/src/app.tsx'],
      ['a workflow', '.github/workflows/pr.yml'],
      [
        'the API schema the contract tests read',
        'specs/001-walking-skeleton/contracts/api.openapi.yaml',
      ],
      ['the record the workflow tests read', 'specs/001-walking-skeleton/verification.md'],
    ])('is not when it also changes %s', (_, file) => {
      expect(decide('pull_request', ['README.md', file])).toBe('docs_only=false');
    });

    it('is never assumed outside a pull request, or when nothing changed', () => {
      expect(decide('push', ['README.md'])).toBe('docs_only=false');
      expect(decide('pull_request', [])).toBe('docs_only=false');
    });

    it('skips only lint, typecheck, and the tests', () => {
      const skipped = steps().filter((s) => s.if === "steps.changes.outputs.docs_only != 'true'");
      expect(skipped.map((s) => s.name)).toEqual([
        'Format, lint, and typecheck',
        'Unit, web, and contract tests',
        'Integration tests with DynamoDB Local',
        'Browser tests without AWS',
      ]);
      const instead = steps().find((s) => s.if === "steps.changes.outputs.docs_only == 'true'");
      expect(instead?.run).toBe('npm run format:check');
    });
  });

  it('uses the tool versions in the verification record and checks the Trivy download', () => {
    const text = read('checks.yml');
    expect(text).toContain('tofu_version: 1.13.10');
    expect(text).toContain('tflint_version: v0.66.0');
    expect(text).toContain('0.76.2');
    expect(text).toContain('sha256sum --check');
  });
});

describe('pr.yml', () => {
  const workflow = () => load('pr.yml');

  it('runs for pull requests to main', () => {
    expect(workflow().on).toEqual({ pull_request: { branches: ['main'] } });
  });

  it('gives AWS access only to pull requests from this repository', () => {
    expect(workflow().jobs.preview!.if).toBe(
      'github.event.pull_request.head.repo.full_name == github.repository',
    );
    expect(roleSecrets(workflow().jobs.preview!)).toEqual([
      'secrets.AWS_ROLE_PR_PLAN',
      'secrets.AWS_ROLE_PR_PLAN_ID',
    ]);
  });

  it('previews dev without a lock, and bootstrap when it changed', () => {
    const run = script(workflow().jobs.preview!);
    expect(run).toMatch(/tofu-log\.ts -chdir=infra\/envs\/dev plan [^\n]*-lock=false/);
    expect(run).toMatch(/tofu-log\.ts -chdir=infra\/bootstrap plan [^\n]*-lock=false/);
    expect(run).toContain('unchanged');
    expect(run).not.toMatch(/tofu[^\n]*\bapply\b/);
  });

  // The rules that bootstrap applies are written in the module.
  it('previews bootstrap when its folder or the module of its rules changed', () => {
    const preview = workflow().jobs.preview!.steps!.find((s) => s.name === 'Preview bootstrap')!;
    expect(preview.run).toContain(
      'if git diff --quiet "$BASE_SHA" HEAD -- infra/bootstrap infra/modules/ci-access; then',
    );
  });

  // specs/014-production research R5: a plan from an empty state, which reads nothing of
  // production's.
  it('previews production from an empty state, never from its real state', () => {
    const job = workflow().jobs.preview!;
    const preview = job.steps!.find((s) => s.name === 'Preview production')!;

    expect(preview.if).toBeUndefined();
    expect(preview.run).toContain('cat > infra/envs/prod/backend_override.tf');
    expect(preview.run).toContain('backend "local" {}');
    expect(preview.run).toMatch(
      /tofu-log\.ts -chdir=infra\/envs\/prod plan [^\n]*-var preview_only=true/,
    );
    expect(preview.run).not.toMatch(/tofu[^\n]*\bapply\b/);

    // Given only the alert address: no state bucket, by any name, so it cannot reach the state.
    expect(preview.env).toEqual({ TF_VAR_alert_email: '${{ secrets.ALERT_EMAIL }}' });
    expect(JSON.stringify(preview)).not.toMatch(/STATE_BUCKET|backend-config|tfstate|"s3"/);
    expect(job).not.toHaveProperty('env');
  });

  it('previews alongside the checks, not after them', () => {
    expect(workflow().jobs.preview!.needs).toBeUndefined();
  });

  // GitHub counts a skipped required check as passing, so the gate must always run.
  it('has a gate that always runs and fails unless every job succeeded', () => {
    const gate = workflow().jobs.gate!;
    expect(gate.if).toBe('always()');
    expect(gate.needs).toEqual(['checks', 'preview']);
    expect(gate.steps![0]!.env).toEqual({
      CHECKS: '${{ needs.checks.result }}',
      PREVIEW: '${{ needs.preview.result }}',
    });
    expect(script(gate)).toContain('[ "$CHECKS" = "success" ] && [ "$PREVIEW" = "success" ]');
  });
});

describe('release.yml', () => {
  const workflow = () => load('release.yml');

  it('runs for pushes to main, or when started by hand', () => {
    expect(Object.keys(workflow().on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(workflow().on.push).toEqual({ branches: ['main'] });
    expect(workflow().on.workflow_dispatch).toMatchObject({
      inputs: { allow_data_replacement: { type: 'boolean', default: false } },
    });
  });

  // Starting by hand offers every branch.
  it('releases nothing but main', () => {
    expect(workflow().jobs.plan!.if).toContain("github.ref == 'refs/heads/main'");
    expect(workflow().jobs.release!.needs).toContain('plan');
  });

  it('runs one release at a time and never cancels one part way', () => {
    expect(workflow().concurrency).toEqual({ group: 'release-dev', 'cancel-in-progress': false });
  });

  // Without "always" or "cancelled" in its condition, GitHub also skips a job when an
  // earlier one was skipped. These conditions then have to require success themselves.
  it('checks, then plans, then releases, skipping the checks only for a fast release', () => {
    const { checks, plan, release } = workflow().jobs;
    expect(checks!.needs).toBe('mode');
    expect(checks!.if).toBe("needs.mode.outputs.fast != 'true'");
    expect(plan!.needs).toEqual(['mode', 'checks']);
    expect(plan!.if!.replace(/\s+/g, ' ').trim()).toBe(
      "!cancelled() && github.ref == 'refs/heads/main' && needs.mode.result == 'success' && " +
        "(needs.checks.result == 'success' || " +
        "(needs.mode.outputs.fast == 'true' && needs.checks.result == 'skipped'))",
    );
    expect(release!.needs).toEqual(['mode', 'plan']);
    expect(release!.if).toBe("!cancelled() && needs.plan.result == 'success'");
  });

  describe('the fast tag', () => {
    // The runner uses bash. On Windows, plain "bash" would start the Linux subsystem, so
    // the one that comes with Git is used.
    const bash =
      process.platform === 'win32'
        ? join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'bin', 'bash.exe')
        : 'bash';
    const step = () => workflow().jobs.mode!.steps![0]!;
    const decide = (message: string) => {
      const folder = mkdtempSync(join(tmpdir(), 'mode-'));
      const output = join(folder, 'output');
      writeFileSync(output, '');
      execFileSync(bash, ['-c', step().run!], {
        env: { ...process.env, MESSAGE: message, GITHUB_OUTPUT: output.replaceAll('\\', '/') },
      });
      const result = readFileSync(output, 'utf8').trim();
      rmSync(folder, { recursive: true });
      return result;
    };

    it('takes the message from the pushed commit, which a run started by hand lacks', () => {
      expect(step().env).toEqual({ MESSAGE: '${{ github.event.head_commit.message }}' });
    });

    it('counts only in the title', () => {
      expect(decide('Change a page [fast ci] (#30)')).toBe('fast=true');
      expect(decide('Change a page (#30)\n\nNot a [fast ci] release.')).toBe('fast=false');
      expect(decide('')).toBe('fast=false');
      expect(decide('$(exit 1) fast ci')).toBe('fast=false');
    });

    it('skips only the browser tests in the release job', () => {
      const skippable = (workflow().jobs.release!.steps ?? []).filter(
        (one) => one.if === "needs.mode.outputs.fast != 'true'",
      );
      expect(skippable.map((one) => one.name)).toEqual([
        'Install the test browser',
        'End-to-end tests',
      ]);
    });
  });

  it('puts only the release job in the dev environment, with the deploy role', () => {
    const { plan, release } = workflow().jobs;
    expect(release!.environment).toBe('dev');
    expect(plan!.environment).toBeUndefined();
    expect(roleSecrets(plan!)).toEqual([
      'secrets.AWS_ROLE_MAIN_PLAN',
      'secrets.AWS_ROLE_MAIN_PLAN_ID',
    ]);
    expect(roleSecrets(release!)).toEqual([
      'secrets.AWS_ROLE_DEPLOY',
      'secrets.AWS_ROLE_DEPLOY_ID',
    ]);
  });

  it('applies exactly the saved plan, after checking it is unchanged', () => {
    const run = script(workflow().jobs.release!);
    expect(run.indexOf('sha256sum --check')).toBeGreaterThan(-1);
    expect(run.indexOf('sha256sum --check')).toBeLessThan(run.indexOf('tar -xzf'));
    expect(run).toMatch(/tofu-log\.ts -chdir=infra\/envs\/dev apply [^\n]*release\.tfplan/);
    expect(run).not.toMatch(/tofu[^\n]*\bplan\b/);
  });

  const guardStep = () =>
    workflow().jobs.plan!.steps!.find((s) => s.run?.includes('scripts/plan-guard.ts'))!;

  it('checks the plan for lost data before saving it or asking for approval', () => {
    const run = script(workflow().jobs.plan!);
    expect(run.indexOf('scripts/plan-guard.ts')).toBeGreaterThan(
      run.indexOf('-out=release.tfplan'),
    );
    expect(run.indexOf('scripts/plan-guard.ts')).toBeLessThan(run.indexOf('aws s3 cp'));
  });

  // Plan JSON holds sensitive values in plain text.
  it('pipes the plan to the guard without writing or printing it', () => {
    const run = guardStep().run!;
    expect(run).toContain('set -euo pipefail');
    expect(run.trim()).toMatch(
      /show -json release\.tfplan 2>\/dev\/null \| node scripts\/plan-guard\.ts$/,
    );
    expect(script(workflow().jobs.plan!).match(/show -json/g)).toHaveLength(1);
  });

  // The step is run as written, with a "tofu" that fails and quotes a made-up value.
  it('stops when the plan cannot be shown, without printing why tofu failed', () => {
    const bash =
      process.platform === 'win32'
        ? join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'bin', 'bash.exe')
        : 'bash';
    const fake = 'tofu() { echo "made-up-web-bucket" >&2; return 1; }';
    const result = spawnSync(bash, ['-c', `${fake}\n${guardStep().run!}`], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('could not read the plan');
    expect(result.stdout + result.stderr).not.toContain('made-up-web-bucket');
  });

  it('lets only the owner override the guard, and only on the first attempt', () => {
    expect(guardStep().env!.ALLOW_DATA_REPLACEMENT).toBe(
      "${{ github.event_name == 'workflow_dispatch' && inputs.allow_data_replacement && " +
        'github.actor == github.repository_owner && ' +
        'github.triggering_actor == github.repository_owner && github.run_attempt == 1 }}',
    );
    expect(read('release.yml').match(/inputs\.allow_data_replacement/g)).toHaveLength(1);
  });

  it('says what to do when the saved plan is stale, and still fails', () => {
    const run = workflow().jobs.release!.steps!.find(
      (s) => s.name === 'Apply the saved plan',
    )!.run!;
    expect(run).toContain('set -euo pipefail');
    expect(run).toContain('Saved plan is stale');
    expect(run).toContain('Re-run all jobs');
    expect(run).toContain('exit 1');
  });

  it('ends with a summary of what was released, whatever happened', () => {
    const last = workflow().jobs.release!.steps!.at(-1)!;
    expect(last).toMatchObject({ name: 'Release status', if: 'always()' });
    expect(last.run).toContain('$GITHUB_STEP_SUMMARY');
    expect(last.run).toContain('$GITHUB_SHA');
    expect(Object.values(last.env!).join()).not.toContain('secrets.');
    for (const id of ['apply', 'publish', 'smoke', 'e2e']) {
      expect(Object.values(last.env!)).toContain('$' + '{{ steps.' + id + '.outcome }}');
    }
  });

  it('keeps the saved plan in the private state bucket', () => {
    expect(script(workflow().jobs.plan!)).toMatch(/aws s3 cp [^\n]*s3:\/\/\$STATE_BUCKET\//);
  });

  it('publishes the web app and smoke tests the site over HTTPS and HTTP', () => {
    const run = script(workflow().jobs.release!);
    expect(run).toContain('node scripts/publish-web.ts dev');
    expect(run).toContain('id="root"');
    expect(run).toContain('301');
  });

  const smokeTest = () => workflow().jobs.release!.steps!.find((s) => s.id === 'smoke')!.run!;

  // contracts/domain.md: "domain_url" is empty while dev uses no domain.
  it('also smoke tests the own domain, over HTTPS and HTTP, when dev has one', () => {
    const run = smokeTest();
    expect(run).toMatch(/domain=\$\(tofu -chdir=infra\/envs\/dev output -raw domain_url\)/);
    const part = run.slice(run.indexOf('if [ -n "$domain" ]'));
    expect(part).toMatch(/curl -fsS [^\n]*--retry-all-errors "\$domain\/"/);
    expect(part).toContain('id="root"');
    expect(part).toContain('"http://${domain#https://}/"');
    expect(part).toContain('[ "$status" = "301" ]');
    expect(part).toContain('"https://${domain#https://}/"');
  });

  // contracts/domain.md: once the domain is the main address, the assigned one redirects.
  it('requires the assigned address to redirect to the main one, when they differ', () => {
    const run = smokeTest();
    expect(run).toMatch(/assigned=\$\(tofu -chdir=infra\/envs\/dev output -raw assigned_url\)/);
    const start = run.indexOf('if [ "$assigned" != "$url" ]');
    expect(start).toBeGreaterThan(-1);
    const part = run.slice(start, run.indexOf('\nfi', start));
    // The same path and query, and a temporary redirect.
    expect(part).toContain('want="302 $url/notes?check=1"');
    expect(part).toContain('"$assigned/notes?check=1"');
    expect(part).toContain('[ "$answer" = "$want" ]');
    // The assigned address stays out of the public log.
    expect(part).not.toMatch(/echo[^\n]*\$(assigned|answer)/);
  });

  it('checks that the API refuses a request without a token', () => {
    const run = script(workflow().jobs.release!);
    expect(run).toContain('"$url/api/notes"');
    // Exactly 401: a 200, or S3's 403, would mean the request did not reach the API.
    expect(run).toContain('[ "$status" = "401" ]');
    expect(run).not.toMatch(/api\/notes[^\n]*(authorization|bearer)/i);
  });

  const stepIndex = (job: Job, matches: (step: Step) => boolean) =>
    (job.steps ?? []).findIndex(matches);

  it('runs the end-to-end tests on the released site, after the smoke test', () => {
    const job = workflow().jobs.release!;
    const smoke = stepIndex(job, (s) => s.run?.includes('scripts/check-config.ts') === true);
    const tests = stepIndex(job, (s) => s.run?.includes('npm run test:e2e') === true);
    expect(tests).toBeGreaterThan(smoke);
    expect(job.steps![tests]!.run).toMatch(/E2E_BASE_URL="?\$\([^\n]*output -raw site_url\)/);
  });

  // A flag on the command line would override the settings that keep recordings off.
  it('adds no options that could record or report test credentials', () => {
    const run = script(workflow().jobs.release!);
    expect(run).not.toMatch(/(test:e2e|playwright test)[^\n]* --/);
    for (const step of workflow().jobs.release!.steps ?? []) {
      expect(Object.keys(step.env ?? {}).join()).not.toMatch(/DEBUG|PWDEBUG|E2E_TEST_USERS/);
    }
  });

  // The download runs before AWS access exists in the job's environment.
  it('installs the test browser before signing in to AWS', () => {
    const job = workflow().jobs.release!;
    const install = stepIndex(job, (s) => s.run?.includes('playwright install') === true);
    const signIn = stepIndex(job, (s) => s.uses?.startsWith('aws-actions/') === true);
    expect(install).toBeGreaterThan(-1);
    expect(install).toBeLessThan(signIn);
  });

  it('requires a valid config.json on the released site', () => {
    const run = script(workflow().jobs.release!);
    expect(run).toMatch(/curl -fsS [^\n]*"\$url\/config\.json" \| node scripts\/check-config\.ts/);
    expect(run.indexOf('node scripts/publish-web.ts dev')).toBeLessThan(
      run.indexOf('scripts/check-config.ts'),
    );
  });
});
