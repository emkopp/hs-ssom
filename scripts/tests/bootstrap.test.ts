// The bootstrap script runs with the owner's admin sign-in. These tests use stand-ins for
// every command, question, and file: nothing real is run. The last tests read the .tf files.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bootstrap, parseMode, protectedChanges, type Deps } from '../bootstrap.ts';

const BUCKET = 'hs-ssom-tfstate-0123456789';
const OVERRIDE = 'infra/bootstrap/backend_override.tf';
const PLAN_FILE = 'infra/bootstrap/bootstrap.tfplan';

const change = (address: string, actions: string[]) => ({ address, change: { actions } });
const planJson = (...changes: ReturnType<typeof change>[]) =>
  JSON.stringify({ resource_changes: changes });

interface Options {
  env?: Record<string, string | undefined>;
  isTTY?: boolean;
  answers?: string[];
  files?: string[];
  /** Results by a short name of the command; anything not listed succeeds. */
  results?: Record<string, { status: number | null; stdout?: string }>;
}

/** A short name such as "tofu plan" or "git merge-base". */
function nameOf(command: string, args: string[]): string {
  const rest = args.filter((arg) => !arg.startsWith('-chdir='));
  const words = rest[0] === 'state' ? rest.slice(0, 2) : rest.slice(0, 1);
  return [command, ...words].join(' ');
}

function setup(options: Options = {}) {
  const calls: string[] = [];
  const events: string[] = [];
  const files = new Set(options.files ?? []);
  const written = new Map<string, string>();
  const answers = [...(options.answers ?? ['environment is protected', 'apply'])];
  const defaults: Record<string, { status: number; stdout?: string }> = {
    'tofu output': { status: 0, stdout: `${BUCKET}\n` },
    'tofu show': { status: 0, stdout: planJson(change('aws_budgets_budget.monthly', ['create'])) },
    'tofu state list': { status: 0, stdout: 'aws_budgets_budget.monthly\n' },
    'git status': { status: 0, stdout: '' },
    'git rev-parse': { status: 0, stdout: 'abc\nabc\n' },
  };
  const deps: Deps = {
    env: {
      AWS_PROFILE: 'example',
      TF_VAR_alert_email: 'alerts@example.com',
      TF_VAR_github_subject_prefix: 'repo:example-owner/example-repo',
      ...options.env,
    },
    isTTY: options.isTTY ?? true,
    run(command, args) {
      const name = nameOf(command, args);
      calls.push([command, ...args].join(' '));
      events.push(name);
      if (name === 'tofu plan') files.add(PLAN_FILE);
      const result = options.results?.[name] ?? defaults[name] ?? { status: 0 };
      // "plan -detailed-exitcode" reports 2 when there are changes.
      const status =
        name === 'tofu plan' && !options.results?.[name] && args.includes('-detailed-exitcode')
          ? 2
          : result.status;
      return { status, stdout: result.stdout ?? '' };
    },
    async ask() {
      events.push('ask');
      return answers.shift() ?? '';
    },
    exists: (path) => files.has(path),
    writeFile(path, text) {
      events.push(`write ${path}`);
      files.add(path);
      written.set(path, text);
    },
    removeFile(path) {
      events.push(`remove ${path}`);
      files.delete(path);
    },
    log: () => {},
  };
  const ran = (name: string) => events.includes(name);
  return { deps, calls, events, files, written, ran };
}

describe('parseMode', () => {
  it.each(['first-time', 'update', 'replace-certificate'] as const)('accepts %s', (mode) => {
    expect(parseMode([mode])).toBe(mode);
  });

  it.each([[[]], [['apply']], [['first-time', 'extra']]])('refuses %j', (args) => {
    expect(() => parseMode(args)).toThrow(/first-time|update/);
  });
});

describe('refusals in both modes', () => {
  it.each(['first-time', 'update'] as const)('%s never runs in CI', async (mode) => {
    for (const env of [{ CI: 'true' }, { GITHUB_ACTIONS: 'true' }]) {
      const t = setup({ env });
      await expect(bootstrap(mode, t.deps)).rejects.toThrow(/CI/);
      expect(t.calls).toEqual([]);
    }
  });

  it.each(['first-time', 'update'] as const)('%s needs a person at a terminal', async (mode) => {
    const t = setup({ isTTY: false });
    await expect(bootstrap(mode, t.deps)).rejects.toThrow(/terminal/);
    expect(t.calls).toEqual([]);
  });

  it.each(['AWS_PROFILE', 'TF_VAR_alert_email', 'TF_VAR_github_subject_prefix'])(
    'needs %s',
    async (name) => {
      const t = setup({ env: { [name]: undefined } });
      await expect(bootstrap('first-time', t.deps)).rejects.toThrow(name);
      expect(t.calls).toEqual([]);
    },
  );

  it.each([
    'AWS_ACCESS_KEY_ID',
    'TF_CLI_ARGS',
    'TF_CLI_ARGS_apply',
    'TF_WORKSPACE',
    'TF_DATA_DIR',
    'TF_VAR_something_else',
  ])('refuses the environment variable %s, which could change what runs', async (name) => {
    const t = setup({ env: { [name]: 'x' } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(name);
    expect(t.calls).toEqual([]);
  });

  it.each([
    'infra/bootstrap/local_override.tf',
    'infra/bootstrap/extra.auto.tfvars',
    'infra/bootstrap/terraform.tfvars',
  ])('refuses the Git-ignored file %s, which would change the setup unseen', async (path) => {
    const t = setup({ results: { 'git status': { status: 0, stdout: `!! ${path}\n` } } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(path);
    expect(t.ran('tofu init')).toBe(false);
  });
});

// The policies that bootstrap applies are written in this module too.
describe('the module that writes the policies', () => {
  it.each([
    'infra/modules/ci-access/local_override.tf',
    'infra/modules/ci-access/backend_override.tf',
  ])('may not hold the Git-ignored file %s', async (path) => {
    const t = setup({ results: { 'git status': { status: 0, stdout: `!! ${path}\n` } } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(path);
    expect(t.ran('tofu init')).toBe(false);
  });

  it('is included when Git is asked for ignored files', async () => {
    const t = setup();
    await bootstrap('first-time', t.deps);
    const listing = t.calls.find((call) => call.includes('--ignored'));
    expect(listing).toMatch(/ -- infra\/bootstrap infra\/modules\/ci-access$/);
  });
});

describe('first-time setup', () => {
  it('applies with local state first, then moves the state to the bucket', async () => {
    const t = setup();
    await bootstrap('first-time', t.deps);
    const order = t.events.filter((e) => /^(tofu|ask|write)/.test(e));
    expect(order).toEqual([
      'ask',
      'tofu init',
      'tofu plan',
      'tofu show',
      'ask',
      'tofu apply',
      'tofu output',
      `write ${OVERRIDE}`,
      'tofu init',
      'tofu state list',
    ]);
    const inits = t.calls.filter((c) => c.includes(' init '));
    expect(inits[0]).not.toContain('-migrate-state');
    expect(inits[1]).toContain('-migrate-state');
    expect(t.written.get(OVERRIDE)).toContain(`bucket       = "${BUCKET}"`);
    expect(t.written.get(OVERRIDE)).toContain('key          = "bootstrap/terraform.tfstate"');
    expect(t.written.get(OVERRIDE)).toContain('use_lockfile = true');
  });

  it('applies only the saved plan that was shown, then deletes it', async () => {
    const t = setup();
    await bootstrap('first-time', t.deps);
    expect(t.calls.find((c) => c.includes(' apply '))).toMatch(/bootstrap\.tfplan$/);
    expect(t.calls.some((c) => c.includes('-auto-approve'))).toBe(false);
    expect(t.files.has(PLAN_FILE)).toBe(false);
  });

  it('stops before doing anything unless the dev environment is confirmed', async () => {
    const t = setup({ answers: ['yes'] });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/environment/);
    expect(t.ran('tofu init')).toBe(false);
  });

  it('applies nothing without the typed confirmation', async () => {
    const t = setup({ answers: ['environment is protected', 'y'] });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/not confirmed/);
    expect(t.ran('tofu apply')).toBe(false);
    expect(t.files.has(PLAN_FILE)).toBe(false);
  });

  it.each(['tofu init', 'tofu plan', 'tofu show'])('stops when "%s" fails', async (name) => {
    const t = setup({ results: { [name]: { status: 1 } } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow();
    expect(t.ran('tofu apply')).toBe(false);
  });

  it('does not move state when apply fails, so a rerun still uses local state', async () => {
    const t = setup({ results: { 'tofu apply': { status: 1 } } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/apply/);
    expect(t.events).not.toContain(`write ${OVERRIDE}`);
    expect(t.events.filter((e) => e === 'tofu init')).toHaveLength(1);
  });

  it('stops if the bucket name is not what this project creates', async () => {
    const t = setup({ results: { 'tofu output': { status: 0, stdout: 'x"\n}' } } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/bucket/);
    expect(t.events).not.toContain(`write ${OVERRIDE}`);
  });

  it('removes the backend file if moving the state fails', async () => {
    const t = setup();
    let inits = 0;
    const run = t.deps.run;
    t.deps.run = (command, args) => {
      const result = run(command, args);
      return args.includes('init') && ++inits === 2 ? { status: 1, stdout: '' } : result;
    };
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/local state/);
    expect(t.files.has(OVERRIDE)).toBe(false);
  });

  it('refuses when setup already finished', async () => {
    const t = setup({ files: [OVERRIDE] });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/update/);
    expect(t.ran('tofu init')).toBe(false);
  });

  it('refuses a first-time plan that would delete anything', async () => {
    const plan = planJson(change('aws_iam_role.ci["ci-deploy"]', ['delete']));
    const t = setup({ results: { 'tofu show': { status: 0, stdout: plan } } });
    await expect(bootstrap('first-time', t.deps)).rejects.toThrow(/delete/);
    expect(t.ran('tofu apply')).toBe(false);
  });
});

describe('later bootstrap changes (update mode)', () => {
  const update = (options: Options = {}) =>
    setup({ answers: ['apply'], ...options, env: { TF_STATE_BUCKET: BUCKET, ...options.env } });
  const refused = async (options: Options, message: RegExp) => {
    const t = update(options);
    await expect(bootstrap('update', t.deps)).rejects.toThrow(message);
    expect(t.ran('tofu apply')).toBe(false);
    return t;
  };

  it('plans against the remote state and applies after confirmation', async () => {
    const t = update();
    await bootstrap('update', t.deps);
    expect(t.events).toContain(`write ${OVERRIDE}`);
    expect(t.calls.find((c) => c.includes(' init '))).toContain('-reconfigure');
    expect(t.ran('tofu apply')).toBe(true);
    expect(t.files.has(PLAN_FILE)).toBe(false);
  });

  it('refuses uncommitted or untracked changes', async () => {
    const t = await refused(
      { results: { 'git status': { status: 0, stdout: ' M infra/bootstrap/ci.tf\n' } } },
      /uncommitted/,
    );
    expect(t.ran('tofu init')).toBe(false);
  });

  it('refuses a commit that is not on origin/main', async () => {
    const t = await refused({ results: { 'git merge-base': { status: 1 } } }, /origin\/main/);
    expect(t.ran('tofu init')).toBe(false);
  });

  it('refuses if it cannot fetch origin/main', async () => {
    await refused({ results: { 'git fetch': { status: 128 } } }, /fetch/);
  });

  it('asks again before applying a commit that is behind origin/main', async () => {
    const behind = { 'git rev-parse': { status: 0, stdout: 'old\nnew\n' } };
    await refused({ results: behind, answers: ['no'] }, /older/);
    const t = update({ results: behind, answers: ['use older commit', 'apply'] });
    await bootstrap('update', t.deps);
    expect(t.ran('tofu apply')).toBe(true);
  });

  it.each([undefined, 'someone-elses-bucket'])('refuses the state bucket %s', async (bucket) => {
    await refused({ env: { TF_STATE_BUCKET: bucket } }, /TF_STATE_BUCKET/);
  });

  it('refuses a state that does not hold this project, such as an empty one', async () => {
    const t = await refused(
      { results: { 'tofu state list': { status: 0, stdout: '' } } },
      /budget/,
    );
    expect(t.ran('tofu plan')).toBe(false);
  });

  it.each([
    ['aws_budgets_budget.monthly', ['delete']],
    ['aws_s3_bucket.state', ['delete', 'create']],
    ['random_id.state', ['create', 'delete']],
  ])('refuses a plan that deletes or replaces %s', async (address, actions) => {
    const plan = planJson(change(address, actions));
    await refused({ results: { 'tofu show': { status: 0, stdout: plan } } }, /delete or replace/);
  });

  it('does nothing when there are no changes', async () => {
    const t = update({ results: { 'tofu plan': { status: 0 } } });
    await bootstrap('update', t.deps);
    expect(t.ran('tofu apply')).toBe(false);
    expect(t.events).not.toContain('ask');
  });

  it('applies nothing without the typed confirmation', async () => {
    await refused({ answers: [''] }, /not confirmed/);
  });
});

// For a certificate request that timed out before its validation record was added.
describe('replacing the certificate (replace-certificate mode)', () => {
  const CERTIFICATE = 'aws_acm_certificate.dev';
  const replacing = (status: string) =>
    JSON.stringify({
      resource_changes: [
        { address: CERTIFICATE, change: { actions: ['create', 'delete'], before: { status } } },
      ],
    });
  const replace = (options: Options = {}) =>
    setup({
      answers: ['apply'],
      ...options,
      env: { TF_STATE_BUCKET: BUCKET, ...options.env },
      results: {
        'tofu show': { status: 0, stdout: replacing('VALIDATION_TIMED_OUT') },
        ...options.results,
      },
    });
  const refused = async (options: Options, message: RegExp) => {
    const t = replace(options);
    await expect(bootstrap('replace-certificate', t.deps)).rejects.toThrow(message);
    expect(t.ran('tofu apply')).toBe(false);
    return t;
  };

  it('plans a replacement of only the certificate, and applies it after confirmation', async () => {
    const t = replace();
    await bootstrap('replace-certificate', t.deps);
    const plan = t.calls.find((c) => c.includes(' plan '));
    expect(plan).toContain(`-replace=${CERTIFICATE}`);
    expect(plan?.match(/-replace=/g)).toHaveLength(1);
    expect(t.ran('tofu apply')).toBe(true);
    expect(t.files.has(PLAN_FILE)).toBe(false);
  });

  it('does not replace anything in update mode', async () => {
    const t = setup({ answers: ['apply'], env: { TF_STATE_BUCKET: BUCKET } });
    await bootstrap('update', t.deps);
    expect(t.calls.some((c) => c.includes('-replace'))).toBe(false);
  });

  it('refuses to replace an issued certificate, which the site may be using', async () => {
    await refused(
      { results: { 'tofu show': { status: 0, stdout: replacing('ISSUED') } } },
      /issued/i,
    );
  });

  it('refuses uncommitted or untracked changes', async () => {
    const t = await refused(
      { results: { 'git status': { status: 0, stdout: ' M infra/bootstrap/ci.tf\n' } } },
      /uncommitted/,
    );
    expect(t.ran('tofu init')).toBe(false);
  });

  it('refuses a commit that is not on origin/main', async () => {
    await refused({ results: { 'git merge-base': { status: 1 } } }, /origin\/main/);
  });

  it('refuses a plan that would also delete a protected resource', async () => {
    const plan = planJson(change('aws_budgets_budget.monthly', ['delete']));
    await refused({ results: { 'tofu show': { status: 0, stdout: plan } } }, /delete or replace/);
  });

  it('applies nothing without the typed confirmation', async () => {
    await refused({ answers: [''] }, /not confirmed/);
  });

  it('never runs in CI', async () => {
    const t = await refused({ env: { CI: 'true' } }, /CI/);
    expect(t.calls).toEqual([]);
  });
});

describe('protectedChanges', () => {
  it('allows updates to protected resources and deletes of other ones', () => {
    const plan = planJson(
      change('aws_budgets_budget.monthly', ['update']),
      change('aws_s3_bucket.state', ['no-op']),
      change('aws_iam_policy.ci["ci-dev-read"]', ['delete', 'create']),
    );
    expect(protectedChanges(plan)).toEqual([]);
  });

  it('refuses a plan it cannot read', () => {
    expect(() => protectedChanges('not json')).toThrow();
    expect(() => protectedChanges('{}')).toThrow();
  });
});

// Production's fence is attached to dev's roles by production's root (specs/014-production,
// contracts/access.md). Either of these would make the shared root remove it.
describe('the roles that bootstrap manages', () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const folders = ['infra/bootstrap', 'infra/bootstrap/prod', 'infra/modules/ci-access'];
  const files = folders
    .filter((folder) => existsSync(join(repoRoot, folder)))
    .flatMap((folder) =>
      readdirSync(join(repoRoot, folder))
        .filter((file) => file.endsWith('.tf'))
        .map((file) => `${folder}/${file}`),
    );

  it('reads the files that write the roles', () => {
    expect(files).toEqual(
      expect.arrayContaining(['infra/bootstrap/ci.tf', 'infra/modules/ci-access/main.tf']),
    );
  });

  it.each(files)('%s does not claim the whole list of a role’s policies', (file) => {
    const code = readFileSync(join(repoRoot, file), 'utf8').replace(/^\s*(#|\/\/).*$/gm, '');
    expect(code).not.toMatch(/managed_policy_arns|aws_iam_role_policy_attachments_exclusive/);
  });
});
