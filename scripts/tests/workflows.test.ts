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
import { parseLive } from '../release-plan.ts';
import { bundleKey, E2E_STEP, RELEASE_JOB } from '../release-proof.ts';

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
  outputs?: Record<string, string>;
  needs?: string | string[];
  if?: string;
  environment?: string;
  permissions?: Record<string, string>;
  steps?: Step[];
}
interface Workflow {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  concurrency?: { group: string; 'cancel-in-progress': boolean; queue?: string };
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
  it('are the expected files', () => {
    expect(files().sort()).toEqual([
      'checks.yml',
      'pr.yml',
      'release-prod.yml',
      'release.yml',
      'separation-check.yml',
    ]);
  });

  it('pin every action to a full commit', () => {
    for (const { step } of allSteps()) {
      if (step.uses) expect(step.uses).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
    }
  });

  it('use only the action commits recorded in the verification record', () => {
    const record = readFileSync(
      join(repoRoot, 'docs/specs/001-walking-skeleton/verification.md'),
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
    for (const { file, id, job } of allJobs().filter((j) => usesAws(j.job))) {
      // Production's plan job needs no package at all, so it installs none.
      if (file === 'release-prod.yml' && id === 'plan') {
        expect(script(job)).not.toMatch(/\b(npm|npx|yarn|pnpm)\b/);
      } else {
        expect(script(job)).toContain('npm ci --ignore-scripts');
      }
      expect(script(job)).not.toMatch(/npm (ci|install|i)\b(?! --ignore-scripts)/);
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
    { file: 'release-prod.yml', id: 'plan', role: 'AWS_ROLE_PROD_PLAN' },
    { file: 'release-prod.yml', id: 'release', role: 'AWS_ROLE_PROD_DEPLOY' },
    { file: 'separation-check.yml', id: 'pull-request', role: 'AWS_ROLE_PR_PLAN' },
    { file: 'separation-check.yml', id: 'dev-plan', role: 'AWS_ROLE_MAIN_PLAN' },
    { file: 'separation-check.yml', id: 'dev-release', role: 'AWS_ROLE_DEPLOY' },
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

  // Production's plan also goes to the scripts of main, and its readable copy to a file that
  // only the private bucket gets. No other file may use these forms.
  const PRODUCTION = [
    /show -json release\.tfplan 2>\/dev\/null \| node \.\.\/main\/scripts\/plan-guard\.ts prod$/,
    /show -json release\.tfplan 2>\/dev\/null \| node \.\.\/main\/scripts\/release-plan\.ts summary "\$VERSION" "\$GITHUB_RUN_ID" "\$LIVE" >> "\$GITHUB_STEP_SUMMARY"$/,
    /show -no-color release\.tfplan > "\$RUNNER_TEMP\/plan\.txt" 2>\/dev\/null$/,
  ];

  it('reads state only into a variable, the plan guard, or a private file', () => {
    for (const { file, step } of allSteps()) {
      for (const line of stateReads(joined(step.run ?? ''))) {
        if (file === 'release-prod.yml' && PRODUCTION.some((form) => form.test(line))) continue;
        expect(line).toMatch(ALLOWED);
      }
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
      const documents = ['README.md', 'docs/a/diagram.svg', 'docs/specs/009-x/tasks.md'];
      expect(decide('pull_request', documents)).toBe('docs_only=true');
    });

    it.each([
      ['code', 'apps/web/src/app.tsx'],
      ['a workflow', '.github/workflows/pr.yml'],
      [
        'the API schema the contract tests read',
        'docs/specs/001-walking-skeleton/contracts/api.openapi.yaml',
      ],
      ['the record the workflow tests read', 'docs/specs/001-walking-skeleton/verification.md'],
      [
        'a diagram that the site shows',
        'docs/architecture/cloud-reference-architecture/a.model.json',
      ],
      ['the guide whose steps the site shows', 'docs/architecture/README.md'],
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

  // docs/specs/014-production research R5: a plan from an empty state, which reads nothing of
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

  // Its variables are given stand-ins, so that the plan needs nothing of production's and
  // includes both fences, which are made only when IDs are given.
  it('previews production’s own setup from an empty state, always', () => {
    const job = workflow().jobs.preview!;
    const preview = job.steps!.find((s) => s.name === 'Preview production setup')!;

    expect(preview.if).toBeUndefined();
    expect(preview.run).toContain('set -euo pipefail');
    expect(preview.run).toContain('cat > infra/bootstrap/prod/backend_override.tf');
    expect(preview.run).toContain('backend "local" {}');
    expect(preview.run).toMatch(
      /tofu-log\.ts -chdir=infra\/bootstrap\/prod init [^\n]*-lockfile=readonly/,
    );
    expect(preview.run).toMatch(/tofu-log\.ts -chdir=infra\/bootstrap\/prod plan /);
    expect(preview.run).not.toMatch(/tofu[^\n]*\bapply\b|exit 0/);

    // The only secret is the subject prefix, which GitHub masks. No state bucket, by any name.
    expect(Object.keys(preview.env!).sort()).toEqual([
      'TF_VAR_dev_ids',
      'TF_VAR_github_subject_prefix',
      'TF_VAR_prod_ids',
      'TF_VAR_state_bucket',
    ]);
    expect(preview.env!.TF_VAR_github_subject_prefix).toBe('${{ secrets.OIDC_SUBJECT_PREFIX }}');
    expect(preview.env!.TF_VAR_state_bucket).toBe('hs-ssom-tfstate-0000000000');
    const standIns = {
      api: 'preview',
      user_pool: 'preview',
      distribution: 'preview',
      access_control: 'preview',
      header_policy: 'preview',
    };
    expect(JSON.parse(preview.env!.TF_VAR_dev_ids!)).toEqual(standIns);
    expect(JSON.parse(preview.env!.TF_VAR_prod_ids!)).toEqual(standIns);
    expect(JSON.stringify(preview)).not.toMatch(/STATE_BUCKET|backend-config|"s3"/);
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
    for (const id of ['apply', 'publish', 'smoke', 'e2e', 'keep']) {
      expect(Object.values(last.env!)).toContain('$' + '{{ steps.' + id + '.outcome }}');
    }
  });

  it('keeps the saved plan in the private state bucket', () => {
    expect(script(workflow().jobs.plan!)).toMatch(/aws s3 cp [^\n]*s3:\/\/\$STATE_BUCKET\//);
  });

  // docs/specs/014-production, contracts/release.md "What dev's release adds".
  describe('the tested bundle', () => {
    const bash =
      process.platform === 'win32'
        ? join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'bin', 'bash.exe')
        : 'bash';
    const steps = () => workflow().jobs[RELEASE_JOB]!.steps!;
    const keep = () => steps().find((s) => s.id === 'keep')!;
    const commit = 'a'.repeat(40);

    /**
     * Runs the step as written, with made-up files and an "aws" that writes down what it was
     * asked and copies the file it was given.
     */
    const run = (awsStatus = 0) => {
      const folder = mkdtempSync(join(tmpdir(), 'bundle-'));
      try {
        for (const file of [
          'dist/lambda/made-up.zip',
          'apps/web/dist/index.html',
          'infra/envs/dev/release.tfplan',
          'release.tar.gz',
        ]) {
          mkdirSync(dirname(join(folder, file)), { recursive: true });
          writeFileSync(join(folder, file), 'made-up');
        }
        // The answer of S3 can name the encryption key, which holds the account number.
        const fake = [
          'aws() {',
          '  printf "%s\\n" "$@" > asked',
          '  while [ $# -gt 0 ]; do if [ "$1" = "--body" ]; then cp "$2" sent.tar.gz; fi; shift; done',
          '  echo made-up-answer',
          `  return ${awsStatus}`,
          '}',
        ].join('\n');
        const result = spawnSync(bash, ['-c', `${fake}\n${keep().run!}`], {
          cwd: folder,
          // Relative, because tar reads "C:" as the name of another computer.
          env: {
            ...process.env,
            RUNNER_TEMP: '.',
            STATE_BUCKET: 'made-up-bucket',
            GITHUB_SHA: commit,
            GITHUB_RUN_ID: '123',
            GITHUB_RUN_ATTEMPT: '2',
          },
          encoding: 'utf8',
        });
        return {
          status: result.status,
          output: result.stdout + result.stderr,
          asked: readFileSync(join(folder, 'asked'), 'utf8').trim().split('\n'),
          held: execFileSync(bash, ['-c', 'tar -tzf sent.tar.gz'], {
            cwd: folder,
            encoding: 'utf8',
          })
            .split('\n')
            .filter((name) => name !== '' && !name.endsWith('/'))
            .sort(),
        };
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    };

    it('is kept right after the end-to-end tests, only when they succeeded', () => {
      const all = steps();
      const at = all.findIndex((s) => s.name === E2E_STEP);
      expect(all[at]!.id).toBe('e2e');
      expect(all[at + 1]!.id).toBe('keep');
      // With no status function, GitHub also requires every earlier step to have succeeded.
      // A fast release skips the tests, so their outcome is not "success".
      expect(keep().if).toBe("steps.e2e.outcome == 'success'");
      expect(keep()).not.toHaveProperty('continue-on-error');
      expect(keep().env).toEqual({ STATE_BUCKET: '${{ secrets.TF_STATE_BUCKET }}' });
    });

    // The proof in scripts/release-proof.ts gives production this name.
    it('is named as the production release will ask for it', () => {
      const { status, asked } = run();
      expect(status).toBe(0);
      expect(asked.slice(0, 2)).toEqual(['s3api', 'put-object']);
      const after = (flag: string) => asked[asked.indexOf(flag) + 1];
      expect(after('--bucket')).toBe('made-up-bucket');
      expect(after('--key')).toBe(
        bundleKey(commit, { kind: 'tested', run: 123, attempt: 2 }, false),
      );
    });

    it('is written only if the name is free, with its checksum', () => {
      const { asked } = run();
      expect(asked[asked.indexOf('--if-none-match') + 1]).toBe('*');
      expect(asked[asked.indexOf('--checksum-algorithm') + 1]).toBe('SHA256');
    });

    it('holds the functions and the web app, and no plan', () => {
      expect(run().held).toEqual(['apps/web/dist/index.html', 'dist/lambda/made-up.zip']);
    });

    it('prints nothing of the answer', () => {
      expect(run().output).toBe('');
    });

    it('fails the release when it cannot be written', () => {
      expect(run(254).status).not.toBe(0);
    });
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

// docs/specs/014-production, contracts/release.md. The steps that decide what is written are run as
// written, with made-up values and stand-ins for "aws", "tofu", and "node".
describe('release-prod.yml', () => {
  const workflow = () => load('release-prod.yml');
  const jobs = () => workflow().jobs;
  const stepsOf = (id: string) => jobs()[id]!.steps!;
  const step = (id: string, name: string) => {
    const found = stepsOf(id).find((s) => s.name === name);
    expect(found, name).toBeDefined();
    return found!;
  };
  const at = (id: string, name: string) => {
    const index = stepsOf(id).findIndex((s) => s.name === name);
    expect(index, name).toBeGreaterThan(-1);
    return index;
  };
  const bash =
    process.platform === 'win32'
      ? join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'bin', 'bash.exe')
      : 'bash';
  const commit = 'a'.repeat(40);
  const role = /secrets\.AWS_ROLE_[A-Z_]+/g;

  it('starts only by hand, with the version as its one input', () => {
    expect(Object.keys(workflow().on)).toEqual(['workflow_dispatch']);
    expect(workflow().on.workflow_dispatch).toEqual({
      inputs: { version: { description: expect.any(String), required: true, type: 'string' } },
    });
    for (const trigger of ['push:', 'schedule', 'workflow_run', 'workflow_call', 'pull_request']) {
      expect(read('release-prod.yml')).not.toContain(trigger);
    }
  });

  it('has no override of any rule', () => {
    const text = read('release-prod.yml');
    expect(text).not.toMatch(/ALLOW_|preview_only|-var\b|-var-file|-target|-replace|-lock=false/);
    expect(text.match(/TF_VAR_\w+/g)).toEqual(['TF_VAR_alert_email']);
    expect(text.match(/inputs\.\w+/g)!.every((name) => name === 'inputs.version')).toBe(true);
    for (const { steps = [] } of Object.values(jobs())) {
      for (const one of steps) expect(one).not.toHaveProperty('continue-on-error');
    }
  });

  it('runs releases one after another, and never cancels one', () => {
    expect(workflow().concurrency).toEqual({
      group: 'release-prod',
      queue: 'max',
      'cancel-in-progress': false,
    });
  });

  it('has three jobs, in order, with the two environments of production', () => {
    expect(Object.keys(jobs())).toEqual(['check', 'plan', 'release']);
    const { check, plan, release } = jobs();
    expect(check!.needs).toBeUndefined();
    expect(plan!.needs).toBe('check');
    expect(release!.needs).toEqual(['check', 'plan']);
    expect(check!.environment).toBeUndefined();
    expect(plan!.environment).toBe('prod-plan');
    expect(release!.environment).toBe('prod');
    // "Re-run failed jobs" does not run "check" again, so each later job asks for the owner too.
    for (const job of [plan!, release!]) {
      expect(job.if).toBe(
        "github.ref == 'refs/heads/main' && github.actor == github.repository_owner && " +
          'github.triggering_actor == github.repository_owner',
      );
    }
  });

  it('gives "actions: read" to the check only, and no sign-in to it', () => {
    const { check, plan, release } = jobs();
    expect(check!.permissions).toEqual({ actions: 'read', contents: 'read' });
    expect(plan!.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
    expect(release!.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
    expect(usesAws(check!)).toBe(false);
    expect(JSON.stringify(check)).not.toContain('secrets.');
    for (const file of files().filter((f) => f !== 'release-prod.yml')) {
      expect(read(file)).not.toContain('actions:');
    }
  });

  it('gives each job its own role and no other', () => {
    expect([...new Set(JSON.stringify(jobs().plan).match(role))]).toEqual([
      'secrets.AWS_ROLE_PROD_PLAN',
      'secrets.AWS_ROLE_PROD_PLAN_ID',
    ]);
    expect([...new Set(JSON.stringify(jobs().release).match(role))]).toEqual([
      'secrets.AWS_ROLE_PROD_DEPLOY',
      'secrets.AWS_ROLE_PROD_DEPLOY_ID',
    ]);
  });

  it('asks the proof of main, and passes on the run and attempt that it names', () => {
    const checkout = stepsOf('check').filter((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkout.map((s) => s.with)).toEqual([{ ref: 'main', 'persist-credentials': false }]);
    const prove = step('check', 'Check that this version may be released');
    expect(prove.id).toBe('proof');
    expect(prove.run!.trim()).toBe('node scripts/release-proof.ts prove "$VERSION"');
    expect(prove.env).toEqual({
      VERSION: '${{ inputs.version }}',
      GH_TOKEN: '${{ github.token }}',
    });
    expect(jobs().check!.outputs).toEqual({
      run: '${{ steps.proof.outputs.run }}',
      attempt: '${{ steps.proof.outputs.attempt }}',
    });
    expect(script(jobs().check!)).not.toContain('npm');
  });

  it.each(['plan', 'release'])('checks out main and the version, apart (%s)', (id) => {
    const checkouts = stepsOf(id).filter((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkouts.map((s) => s.with)).toEqual([
      { ref: 'main', path: 'main', 'persist-credentials': false },
      { ref: '${{ inputs.version }}', path: 'version', 'persist-credentials': false },
    ]);
  });

  // The guard, the proof, and what keeps the log clean come from main. The infrastructure
  // code, the publishing script, and the live checks come from the version.
  it('runs the guard and the log cleaners from main, and the rest from the version', () => {
    for (const id of ['plan', 'release']) {
      for (const one of stepsOf(id)) {
        if (!one.run || one.name === 'Require the AWS settings' || one.name === 'Release status') {
          continue;
        }
        expect(one, one.name).toMatchObject({ 'working-directory': 'version' });
        for (const [used] of one.run.matchAll(/\S*scripts\/[\w-]+\.ts/g)) {
          const own = /(publish-web|live-check)\.ts$/.test(used);
          expect(used.startsWith('../main/scripts/'), used).toBe(!own);
        }
      }
    }
  });

  it('installs packages of the version only, before signing in, and builds nothing', () => {
    const install = step('release', 'Install packages');
    expect(install.run!.trim()).toBe('npm ci --ignore-scripts');
    const signIn = stepsOf('release').findIndex((s) => s.uses?.startsWith('aws-actions/'));
    expect(at('release', 'Install packages')).toBeLessThan(signIn);
    for (const job of Object.values(jobs())) expect(script(job)).not.toContain('npm run build');
  });

  it('plans, guards, saves, and only then writes the summary', () => {
    const order = [
      'Fetch the bundle and check the version',
      'Plan production',
      'Protect production',
      'Save the plan privately',
      'Write the summary',
    ].map((name) => at('plan', name));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const one of stepsOf('plan')) expect(one.if).toBeUndefined();
    expect(step('plan', 'Plan production').run).toMatch(
      /tofu-log\.ts -chdir=infra\/envs\/prod plan [^\n]*-out=release\.tfplan/,
    );
    const guard = step('plan', 'Protect production').run!;
    expect(guard).toContain('set -euo pipefail');
    expect(guard).toMatch(/2>\/dev\/null \| node \.\.\/main\/scripts\/plan-guard\.ts prod\n$/);
  });

  it('applies exactly the saved plan, and plans nothing again', () => {
    const run = script(jobs().release!);
    expect(run.indexOf('sha256sum --check')).toBeGreaterThan(-1);
    expect(run.indexOf('sha256sum --check')).toBeLessThan(run.indexOf('tar -xzf'));
    expect(run).toMatch(/-chdir=infra\/envs\/prod apply [^\n]*release\.tfplan/);
    expect(run).not.toMatch(/-chdir=\S+ plan\b/);
    expect(step('release', 'Fetch the saved plan').env).toEqual({
      STATE_BUCKET: '${{ secrets.TF_STATE_BUCKET }}',
      PLAN_KEY: '${{ needs.plan.outputs.plan_key }}',
      PLAN_SHA256: '${{ needs.plan.outputs.plan_sha256 }}',
    });
  });

  it('hides production’s values after the apply, before anything could quote them', () => {
    const mask = step('release', 'Hide production’s values in this log');
    expect(mask.run!.trim()).toBe('node ../main/scripts/mask-outputs.ts prod');
    expect(mask.if).toBeUndefined();
    const index = at('release', 'Hide production’s values in this log');
    expect(index).toBeGreaterThan(at('release', 'Apply the saved plan'));
    for (const later of [
      'Publish the web app',
      'Check the live site',
      'Keep the released bundle',
    ]) {
      expect(index).toBeLessThan(at('release', later));
    }
  });

  it('publishes, checks the live site, and only then keeps the bundle', () => {
    expect(step('release', 'Publish the web app').run!.trim()).toBe(
      'node scripts/publish-web.ts prod',
    );
    expect(step('release', 'Check the live site').run!.trim()).toBe(
      'node scripts/live-check.ts prod',
    );
    expect(at('release', 'Publish the web app')).toBeLessThan(at('release', 'Check the live site'));
    expect(at('release', 'Check the live site')).toBeLessThan(
      at('release', 'Keep the released bundle'),
    );
    for (const name of ['Publish the web app', 'Check the live site', 'Keep the released bundle']) {
      expect(step('release', name).if).toBeUndefined();
    }
  });

  it('ends with a summary of the steps, whatever happened', () => {
    const last = stepsOf('release').at(-1)!;
    expect(last).toMatchObject({ name: 'Release status', if: 'always()' });
    expect(Object.values(last.env!).join()).not.toContain('secrets.');
    for (const id of ['apply', 'output', 'publish', 'live', 'keep']) {
      expect(Object.values(last.env!)).toContain('$' + '{{ steps.' + id + '.outcome }}');
    }
  });

  // AWS refuses "aws s3 cp" to these places.
  it('writes to the state bucket only with "put-object", adding only, except live.json', () => {
    const text = read('release-prod.yml');
    expect(text).not.toMatch(/aws s3 (cp|mv|sync|rm)\b|delete-object|copy-object/);
    const puts = allSteps()
      .filter((s) => s.file === 'release-prod.yml')
      .flatMap(({ step: one }) => (one.run ?? '').replace(/\\\r?\n\s*/g, ' ').split('\n'))
      .filter((line) => line.includes('put-object'));
    expect(puts).toHaveLength(4);
    for (const line of puts) {
      expect(line).toContain('--checksum-algorithm SHA256');
      if (!line.includes('builds/prod/live.json')) expect(line).toContain("--if-none-match '*'");
    }
  });

  /**
   * Runs a step as written in a made-up checkout. "aws" knows the files in "have", refuses to
   * replace those in "taken", and keeps what it was given. Its error text names the bucket.
   */
  interface Setup {
    have?: string[];
    taken?: string[];
    denied?: string[];
    checksum?: 'right' | 'wrong' | 'none';
    tool?: number;
    env?: Record<string, string>;
    files?: Record<string, string>;
  }
  const FAKES = [
    'aws() {',
    '  local key="" body="" prefix="" all="$*" last="${!#}"',
    '  echo "$all" >> "$CALLS"',
    '  local operation="$2"',
    '  while [ $# -gt 0 ]; do',
    '    case "$1" in --key) key="$2" ;; --body) body="$2" ;; --prefix) prefix="$2" ;; esac',
    '    shift',
    '  done',
    '  case " $DENIED " in *" $key$prefix "*)',
    '    echo "An error occurred (AccessDenied) on made-up-bucket" >&2; return 254 ;;',
    '  esac',
    '  case "$operation" in',
    '    list-objects-v2) case " $HAVE " in *" $prefix "*) echo 1 ;; *) echo 0 ;; esac ;;',
    '    get-object)',
    '      cp "$SOURCE/$(echo "$key" | tr / _)" "$last"',
    '      case "$CHECKSUM" in',
    '        right) openssl dgst -sha256 -binary "$last" | base64 ;;',
    '        wrong) echo bWFkZS11cA== ;;',
    '        none) echo None ;;',
    '      esac ;;',
    '    put-object)',
    '      case " $TAKEN " in *" $key "*)',
    '        echo "An error occurred (PreconditionFailed) when calling the PutObject operation: made-up-bucket" >&2',
    '        return 254 ;;',
    '      esac',
    '      cp "$body" "$SENT/$(echo "$key" | tr / _)"',
    '      echo made-up-answer ;;',
    '  esac',
    '}',
    'tofu() {',
    '  case "$*" in *-json*) cat ../plan.json ;; *) echo "made-up plan text" ;; esac',
    '}',
  ].join('\n');

  const run = (job: string, name: string, setup: Setup = {}) => {
    const folder = mkdtempSync(join(tmpdir(), 'prod-'));
    try {
      const write = (file: string, text: string) => {
        mkdirSync(dirname(join(folder, file)), { recursive: true });
        writeFileSync(join(folder, file), text);
      };
      write('main/package.json', '{"type":"module"}');
      for (const file of ['release-proof.ts', 'release-plan.ts', 'plan-summary.ts']) {
        write(`main/scripts/${file}`, readFileSync(join(repoRoot, 'scripts', file), 'utf8'));
      }
      write('version/infra/envs/prod/compatibility.json', '{"level": 2}');
      write('plan.json', JSON.stringify({ format_version: '1.2', resource_changes: [] }));
      mkdirSync(join(folder, 'sent'));
      mkdirSync(join(folder, 'source'));
      for (const [file, text] of Object.entries(setup.files ?? {})) write(file, text);
      write('version/calls', '');
      write('version/output', '');
      write('version/summary', '');
      // A bundle to fetch, made the way the releases make one.
      write('bundle/dist/lambda/made-up.zip', 'made-up');
      write('bundle/apps/web/dist/index.html', 'made-up');
      execFileSync(bash, ['-c', 'tar -czf ../bundle.tar.gz dist apps'], {
        cwd: join(folder, 'bundle'),
      });
      const bundle = readFileSync(join(folder, 'bundle.tar.gz'));
      for (const key of setup.have ?? []) {
        const source = join(folder, 'source', key.replaceAll('/', '_'));
        if (!key.endsWith('live.json')) writeFileSync(source, bundle);
      }
      const wanted = step(job, name);
      const given = Object.fromEntries(Object.keys(wanted.env ?? {}).map((n) => [n, 'made-up']));
      const fakes =
        setup.tool === undefined
          ? FAKES
          : `${FAKES}\nnode() { echo "$*" >> "$CALLS"; case "$*" in *" apply "*) return ${setup.tool} ;; esac; }`;
      const result = spawnSync(bash, ['-c', `${fakes}\n${wanted.run!}`], {
        cwd: join(folder, 'version'),
        env: {
          ...process.env,
          ...given,
          // Relative, because tar reads "C:" as the name of another computer.
          RUNNER_TEMP: '.',
          GITHUB_OUTPUT: 'output',
          GITHUB_STEP_SUMMARY: 'summary',
          GITHUB_RUN_ID: '123',
          GITHUB_RUN_ATTEMPT: '2',
          CALLS: 'calls',
          SENT: '../sent',
          SOURCE: '../source',
          HAVE: (setup.have ?? []).join(' '),
          TAKEN: (setup.taken ?? []).join(' '),
          DENIED: (setup.denied ?? []).join(' '),
          CHECKSUM: setup.checksum ?? 'right',
          STATE_BUCKET: 'made-up-bucket',
          VERSION: commit,
          ...setup.env,
        },
        encoding: 'utf8',
      });
      const text = (file: string) => readFileSync(join(folder, 'version', file), 'utf8');
      return {
        status: result.status,
        log: result.stdout + result.stderr,
        calls: text('calls').split('\n').filter(Boolean),
        output: text('output'),
        summary: text('summary'),
        sent: Object.fromEntries(
          readdirSync(join(folder, 'sent')).map((file) => [
            file,
            readFileSync(join(folder, 'sent', file), 'utf8'),
          ]),
        ),
        unpacked: readdirSync(join(folder, 'version')).filter((f) => f === 'dist' || f === 'apps'),
      };
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };

  describe('fetching the bundle', () => {
    const fetch = (setup: Setup) =>
      run('plan', 'Fetch the bundle and check the version', {
        env: { RUN: '77', ATTEMPT: '1' },
        ...setup,
      });
    const released = `builds/prod/${commit}.tar.gz`;
    const tested = `builds/tested/${commit}/77-1.tar.gz`;
    const live = 'builds/prod/live.json';
    const liveRecord = (level: number) => ({
      'source/builds_prod_live.json': JSON.stringify({
        commit: 'b'.repeat(40),
        level,
        run: 5,
        time: '2026-01-01T00:00:00Z',
      }),
    });

    it('takes the released bundle, when production has run the version', () => {
      const result = fetch({ have: [released], env: { RUN: '', ATTEMPT: '' } });
      expect(result.log).toContain('may run');
      expect(result.status).toBe(0);
      expect(result.calls.filter((c) => c.includes('get-object'))).toEqual([
        expect.stringContaining(`--key ${released} --checksum-mode ENABLED`),
      ]);
      expect(result.unpacked.sort()).toEqual(['apps', 'dist']);
      expect(result.output).toBe('live=none\n');
    });

    it('otherwise takes the tested bundle that the check named', () => {
      const result = fetch({ have: [tested] });
      expect(result.status).toBe(0);
      expect(result.calls.find((c) => c.includes('get-object'))).toContain(`--key ${tested} `);
    });

    it('refuses a version with neither', () => {
      const result = fetch({ env: { RUN: '', ATTEMPT: '' } });
      expect(result.status).not.toBe(0);
      expect(result.log).toContain('no full dev run');
      expect(result.calls.some((c) => c.includes('get-object'))).toBe(false);
    });

    it.each(['wrong', 'none'] as const)('refuses a %s checksum, before unpacking', (checksum) => {
      const result = fetch({ have: [tested], checksum });
      expect(result.status).not.toBe(0);
      expect(result.log).toContain('checksum');
      expect(result.unpacked).toEqual([]);
    });

    it.each([
      ['the released bundle cannot be looked for', { denied: [released] }],
      ['live.json cannot be looked for', { have: [tested], denied: [live] }],
      ['the bundle cannot be read', { have: [tested], denied: [tested] }],
    ])('stops when %s, without AWS’s words', (_, setup) => {
      const result = fetch(setup);
      expect(result.status).not.toBe(0);
      expect(result.log).not.toContain('made-up-bucket');
    });

    it('refuses a version below the live level', () => {
      const result = fetch({ have: [tested, live], files: liveRecord(3) });
      expect(result.status).not.toBe(0);
      expect(result.log).toContain('cannot run any more');
    });

    it('accepts the live level, and hands the record on', () => {
      const result = fetch({ have: [tested, live], files: liveRecord(2) });
      expect(result.status).toBe(0);
      expect(result.output).toBe('live=./live.json\n');
    });
  });

  describe('saving the plan', () => {
    const files = {
      'version/infra/envs/prod/release.tfplan': 'made-up',
      'version/dist/lambda/made-up.zip': 'made-up',
      'version/apps/web/dist/index.html': 'made-up',
    };
    const save = (setup: Setup = {}) => run('plan', 'Save the plan privately', { files, ...setup });

    it('adds the bundle and a readable plan under this attempt, printing nothing of them', () => {
      const result = save();
      expect(result.status).toBe(0);
      expect(Object.keys(result.sent).sort()).toEqual([
        'plans_prod_123-2_plan.txt',
        'plans_prod_123-2_release.tar.gz',
      ]);
      expect(result.sent['plans_prod_123-2_plan.txt']).toBe('made-up plan text\n');
      expect(result.output).toMatch(
        /^plan_key=plans\/prod\/123-2\/release\.tar\.gz\nplan_sha256=[0-9a-f]{64}\n$/,
      );
      expect(result.log).not.toMatch(/made-up/);
    });

    // Only the released bundle may be there already.
    it.each(['release.tar.gz', 'plan.txt'])('fails when %s is there already (412)', (file) => {
      const result = save({ taken: [`plans/prod/123-2/${file}`] });
      expect(result.status).not.toBe(0);
      expect(result.output).toBe('');
      expect(result.log).not.toContain('made-up-bucket');
    });
  });

  it('writes the summary with the version and the command that shows the plan', () => {
    const result = run('plan', 'Write the summary', { env: { LIVE: 'none' } });
    expect(result.status).toBe(0);
    expect(result.summary).toContain(`Version: ${commit}`);
    expect(result.summary).toContain('Live now: none');
    expect(result.summary).toContain('npm run release:plan -- prod 123');
  });

  describe('applying', () => {
    const apply = (tool: number) => run('release', 'Apply the saved plan', { tool });

    it('keeps the full output in a private file, and out of the log', () => {
      const result = apply(0);
      expect(result.status).toBe(0);
      expect(result.calls.at(-1)).toBe(
        '../main/scripts/tofu-log.ts --full-output=./apply.txt -chdir=infra/envs/prod apply ' +
          '-input=false -no-color -lock-timeout=2m release.tfplan',
      );
    });

    it('fails when applying failed, and says how to read the rest', () => {
      const result = apply(1);
      expect(result.status).not.toBe(0);
      expect(result.calls.at(-1)).toContain(' apply ');
      expect(result.log).toContain('npm run release:plan -- prod 123');
    });

    it('says what to do when production changed', () => {
      const run = step('release', 'Apply the saved plan').run!;
      expect(run).toContain('set -euo pipefail');
      expect(run).toContain('Saved plan is stale');
      expect(run).toContain('Production changed. Start a new release.');
      expect(run).toContain('npm run release:plan -- prod $GITHUB_RUN_ID');
    });
  });

  describe('the output of applying', () => {
    const files = { 'version/apply.txt': 'made-up apply output' };
    const name = 'Save the output of applying';

    it('is saved also when applying failed', () => {
      expect(step('release', name).if).toBe("always() && steps.apply.outcome != 'skipped'");
      expect(step('release', name).id).toBe('output');
      expect(at('release', name)).toBe(at('release', 'Apply the saved plan') + 1);
    });

    it('is added under this job’s own attempt, and never printed', () => {
      const result = run('release', name, { files });
      expect(result.status).toBe(0);
      expect(result.sent).toEqual({ 'plans_prod_123-2_apply.txt': 'made-up apply output' });
      expect(result.log).not.toContain('made-up');
      expect(result.summary).toBe('');
    });

    it.each([
      ['is there already (412)', { files, taken: ['plans/prod/123-2/apply.txt'] }],
      ['is refused', { files, denied: ['plans/prod/123-2/apply.txt'] }],
      ['does not exist', {}],
    ])('lets the release go on, and says so, when the file %s', (_, setup) => {
      const result = run('release', name, setup);
      expect(result.status).toBe(0);
      expect(result.summary).toContain('could not be saved');
      expect(result.log).not.toContain('made-up-bucket');
    });
  });

  describe('keeping the released bundle', () => {
    const files = {
      'version/dist/lambda/made-up.zip': 'made-up',
      'version/apps/web/dist/index.html': 'made-up',
    };
    const keep = (setup: Setup = {}) =>
      run('release', 'Keep the released bundle', { files, ...setup });
    const key = `builds/prod/${commit}.tar.gz`;

    it('adds the bundle, then replaces the live record', () => {
      const result = keep();
      expect(result.status).toBe(0);
      const puts = result.calls.filter((c) => c.includes('put-object'));
      expect(puts[0]).toContain(`--key ${key} `);
      expect(puts[0]).toContain('--if-none-match *');
      expect(puts[1]).toContain('--key builds/prod/live.json ');
      expect(puts[1]).not.toContain('--if-none-match');
      expect(parseLive(result.sent['builds_prod_live.json']!)).toMatchObject({
        commit,
        level: 2,
        run: 123,
        time: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/),
      });
      expect(result.log).not.toContain('made-up-bucket');
    });

    it('passes when the bundle is kept already (412), and still records the version', () => {
      const result = keep({ taken: [key] });
      expect(result.status).toBe(0);
      expect(result.log).toContain('already');
      expect(result.sent['builds_prod_live.json']).toContain(commit);
      expect(result.log).not.toContain('made-up-bucket');
    });

    it.each([
      ['the bundle', key],
      ['the live record', 'builds/prod/live.json'],
    ])('fails on any other error, when writing %s', (_, denied) => {
      const result = keep({ denied: [denied] });
      expect(result.status).not.toBe(0);
      expect(result.sent).not.toHaveProperty('builds_prod_live.json');
      expect(result.log).not.toContain('made-up-bucket');
    });
  });
});

// Real attempts on production with dev's roles (docs/specs/014-production, contracts/access.md
// "Part A").
describe('separation-check.yml', () => {
  const workflow = () => load('separation-check.yml');
  const jobs = [
    { id: 'pull-request', role: 'AWS_ROLE_PR_PLAN' },
    { id: 'dev-plan', role: 'AWS_ROLE_MAIN_PLAN' },
    { id: 'dev-release', role: 'AWS_ROLE_DEPLOY' },
  ];
  const condition = (id: string) => workflow().jobs[id]!.if?.replace(/\s+/g, ' ').trim();
  const byHand = "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'";

  it('is started by hand or by a pull request to main, and by nothing else', () => {
    expect(workflow().on).toEqual({
      workflow_dispatch: null,
      pull_request: { branches: ['main'] },
    });
  });

  it('has the three jobs', () => {
    expect(Object.keys(workflow().jobs)).toEqual(jobs.map((job) => job.id));
  });

  it('runs the pull request job only for the branch "separation-check" of this repository', () => {
    expect(condition('pull-request')).toBe(
      "github.event_name == 'pull_request' && github.head_ref == 'separation-check' && " +
        'github.event.pull_request.head.repo.full_name == github.repository',
    );
  });

  it.each(['dev-plan', 'dev-release'])('runs %s only by hand, on main', (id) => {
    expect(condition(id)).toBe(byHand);
  });

  it('names the "dev" environment for the deploy role alone', () => {
    expect(Object.entries(workflow().jobs).map(([id, job]) => [id, job.environment])).toEqual([
      ['pull-request', undefined],
      ['dev-plan', undefined],
      ['dev-release', 'dev'],
    ]);
  });

  it.each(jobs)('gives $id one role, its two secrets, and the state bucket', ({ id, role }) => {
    const job = workflow().jobs[id]!;
    expect(roleSecrets(job)).toEqual([`secrets.${role}`, `secrets.${role}_ID`]);
    expect([...new Set(JSON.stringify(job).match(/secrets\.\w+/g))].sort()).toEqual(
      [`secrets.${role}`, `secrets.${role}_ID`, 'secrets.TF_STATE_BUCKET'].sort(),
    );
    const required = job.steps!.find((s) => s.name === 'Require the AWS settings')!;
    expect(required.env).toEqual({
      ROLE: `\${{ secrets.${role} }}`,
      ROLE_ID: `\${{ secrets.${role}_ID }}`,
      STATE_BUCKET: '${{ secrets.TF_STATE_BUCKET }}',
    });
  });

  it.each(jobs)('runs part A as $id', ({ id }) => {
    const job = workflow().jobs[id]!;
    expect(job.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
    const run = job.steps!.find((s) => s.run?.includes('separation-check.ts'))!;
    expect(run.run).toBe(`node scripts/separation-check.ts attempts ${id}`);
    expect(run.env).toEqual({ STATE_BUCKET: '${{ secrets.TF_STATE_BUCKET }}' });
    expect(run.if).toBeUndefined();
  });
});
