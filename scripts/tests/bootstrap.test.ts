// The bootstrap script runs with the owner's admin sign-in. These tests use stand-ins for
// every command, question, and file: nothing real is run. The last tests read the .tf files.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bootstrap, parseMode, protectedChanges, type Deps } from '../bootstrap.ts';
import { idsOf, world, type World } from './fake-aws.ts';
import { separationFake, type Fake } from './fake-separation.ts';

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
    now: () => 0,
    sleep: async () => {},
  };
  const ran = (name: string) => events.includes(name);
  return { deps, calls, events, files, written, ran };
}

describe('parseMode', () => {
  it.each(['first-time', 'update', 'replace-certificate', 'prod'] as const)(
    'accepts %s',
    (mode) => {
      expect(parseMode([mode])).toBe(mode);
    },
  );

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

// Production's own root (docs/specs/014-production, T035). GitHub and AWS are stand-ins too.
describe('production’s setup (prod mode)', () => {
  const PROD_OVERRIDE = 'infra/bootstrap/prod/backend_override.tf';
  const PROD_PLAN = 'infra/bootstrap/prod/bootstrap.tfplan';
  const OWNER = 'example-owner';

  const reviewers = (...logins: string[]) => ({
    type: 'required_reviewers',
    prevent_self_review: false,
    reviewers: logins.map((login) => ({ type: 'User', reviewer: { login } })),
  });
  const environment = (...rules: object[]) => ({
    protection_rules: [...rules, { type: 'branch_policy' }],
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
  });
  const branches = (...names: string[]) => ({
    total_count: names.length,
    branch_policies: names.map((name) => ({ name, type: 'branch' })),
  });
  const github = (): Record<string, unknown> => ({
    '': { owner: { login: OWNER } },
    '/environments/prod-plan': environment(),
    '/environments/prod-plan/deployment-branch-policies': branches('main'),
    '/environments/prod': environment(reviewers(OWNER)),
    '/environments/prod/deployment-branch-policies': branches('main'),
  });

  const resource = (
    type: string,
    name: string,
    actions: string[],
    more: { before?: object; after_unknown?: unknown } = {},
  ) => ({
    address: `${type}.${name}`,
    type,
    change: { actions, ...more },
  });
  const plan = (...changes: object[]) => JSON.stringify({ resource_changes: changes });
  const firstPlan = plan(
    resource('aws_iam_policy', 'boundary', ['create'], { after_unknown: { arn: true } }),
    resource('aws_iam_role', 'ci["ci-prod-plan"]', ['create'], { after_unknown: { arn: true } }),
    resource('aws_iam_role_policy_attachment', 'ci["x"]', ['create'], {
      after_unknown: { policy_arn: true },
    }),
  );

  interface ProdOptions extends Options {
    github?: Record<string, unknown>;
    aws?: World;
    planJson?: string;
    /** To change what the policy simulator answers, or what is there. */
    simulator?: (fake: Fake) => void;
  }

  const prod = (options: ProdOptions = {}) => {
    const answers = options.answers ?? ['bypass is off', 'prod'];
    const t = setup({
      ...options,
      answers,
      env: { TF_STATE_BUCKET: BUCKET, TF_VAR_alert_email: undefined, ...options.env },
      results: {
        'tofu show': { status: 0, stdout: options.planJson ?? firstPlan },
        ...options.results,
      },
    });
    const run = t.deps.run;
    const gh = options.github ?? github();
    const fake = separationFake(options.aws ?? world('dev'));
    options.simulator?.(fake);
    let time = 0;
    t.deps.now = () => time;
    t.deps.sleep = async (ms) => {
      time += ms;
    };
    const logs: string[] = [];
    t.deps.log = (line) => logs.push(line);
    t.deps.run = (command, args, runOptions) => {
      const result = run(command, args, runOptions);
      if (command === 'aws') return fake.run(command, args);
      if (command !== 'gh') return result;
      const path = args[1]!.replace('repos/{owner}/{repo}', '');
      return path in gh
        ? { status: 0, stdout: JSON.stringify(gh[path]) }
        : { status: 1, stdout: '' };
    };
    return { ...t, logs, fake };
  };

  const refused = async (options: ProdOptions, message: RegExp) => {
    const t = prod(options);
    await expect(bootstrap('prod', t.deps)).rejects.toThrow(message);
    expect(t.ran('tofu apply')).toBe(false);
    expect(t.files.has(PROD_PLAN)).toBe(false);
    return t;
  };
  const planned = (t: { calls: string[] }) => t.calls.find((c) => c.includes(' plan '));
  const vars = (t: { calls: string[] }, name: string) =>
    planned(t)?.match(new RegExp(`-var=${name}=(\\{[^}]*\\}|\\S+)`))?.[1];

  it('plans production’s root against its own state, and applies after "prod"', async () => {
    const t = prod();
    await bootstrap('prod', t.deps);
    const tofu = t.calls.filter((c) => c.startsWith('tofu'));
    expect(tofu.every((c) => c.startsWith('tofu -chdir=infra/bootstrap/prod '))).toBe(true);
    expect(t.written.get(PROD_OVERRIDE)).toContain(`bucket       = "${BUCKET}"`);
    expect(t.written.get(PROD_OVERRIDE)).toContain(
      'key          = "bootstrap-prod/terraform.tfstate"',
    );
    expect(t.written.get(PROD_OVERRIDE)).toContain('use_lockfile = true');
    expect(t.written.has(OVERRIDE)).toBe(false);
    expect(t.calls.find((c) => c.includes(' apply '))).toMatch(/bootstrap\.tfplan$/);
    expect(vars(t, 'state_bucket')).toBe(BUCKET);
    expect(t.files.has(PROD_PLAN)).toBe(false);
  });

  it('applies nothing unless "prod" is typed', async () => {
    await refused({ answers: ['bypass is off', 'apply'] }, /not confirmed/);
  });

  it('asks about the bypass setting before anything is planned', async () => {
    const t = await refused({ answers: ['yes'] }, /bypass/);
    expect(t.ran('tofu init')).toBe(false);
  });

  it.each([
    ['CI', { CI: 'true' }, /CI/],
    ['no profile', { AWS_PROFILE: undefined }, /AWS_PROFILE/],
    ['no subject', { TF_VAR_github_subject_prefix: undefined }, /github_subject_prefix/],
    ['IDs given by hand', { TF_VAR_dev_ids: '{}' }, /TF_VAR_dev_ids/],
    ['another bucket', { TF_VAR_state_bucket: 'x' }, /TF_VAR_state_bucket/],
    ['another repository', { GH_REPO: 'someone/else' }, /GH_REPO/],
    ['no state bucket', { TF_STATE_BUCKET: undefined }, /TF_STATE_BUCKET/],
  ])('refuses %s', async (_, env, message) => {
    const t = await refused({ env }, message);
    expect(t.ran('tofu init')).toBe(false);
  });

  it('refuses without a terminal', async () => {
    await refused({ isTTY: false }, /terminal/);
  });

  it.each([
    [' M infra/bootstrap/prod/ci.tf\n', /uncommitted/],
    ['!! infra/bootstrap/prod/extra.auto.tfvars\n', /prod\/extra\.auto\.tfvars/],
    ['!! infra/bootstrap/prod/local_override.tf\n', /prod\/local_override\.tf/],
  ])('refuses the working tree "%s"', async (stdout, message) => {
    await refused({ results: { 'git status': { status: 0, stdout } } }, message);
  });

  it('refuses a commit that is not on origin/main', async () => {
    await refused({ results: { 'git merge-base': { status: 1 } } }, /origin\/main/);
  });

  const LEFT_BEHIND =
    '!! infra/bootstrap/prod/.terraform/providers/x\n' +
    '!! infra/bootstrap/prod/backend_override.tf\n';

  // The git stand-in answers both "changes" and "ignored files"; "!!" lines are ignored ones.
  const leftBehind = { 'git status': { status: 0, stdout: LEFT_BEHIND } };

  it.each(['update', 'prod'] as const)(
    '%s accepts the ignored files that prod mode leaves behind',
    async (mode) => {
      const t =
        mode === 'prod' ? prod() : setup({ answers: ['apply'], env: { TF_STATE_BUCKET: BUCKET } });
      const run = t.deps.run;
      t.deps.run = (command, args, options) =>
        args.includes('--ignored')
          ? { status: 0, stdout: leftBehind['git status'].stdout }
          : run(command, args, options);
      await bootstrap(mode, t.deps);
      expect(t.ran('tofu apply')).toBe(true);
    },
  );

  describe('the GitHub environments', () => {
    const withGithub = (path: string, value: unknown) => {
      const answers = github();
      if (value === undefined) delete answers[path];
      else answers[path] = value;
      return answers;
    };
    const stops = async (path: string, value: unknown, message: RegExp) => {
      const t = await refused({ github: withGithub(path, value) }, message);
      expect(t.ran('tofu init')).toBe(false);
      expect(t.events).not.toContain('ask');
    };

    it('stops when prod has no reviewer', async () => {
      await stops('/environments/prod', environment(), /prod.*reviewer/s);
    });

    it('stops when someone else could approve prod', async () => {
      await stops('/environments/prod', environment(reviewers(OWNER, 'other')), /reviewer/);
      await stops('/environments/prod', environment(reviewers('other')), /reviewer/);
    });

    it('stops when the owner could not approve their own release', async () => {
      const rule = { ...reviewers(OWNER), prevent_self_review: true };
      await stops('/environments/prod', environment(rule), /self-review/);
    });

    it.each(['prod-plan', 'prod'])('stops when %s does not exist', async (name) => {
      await stops(`/environments/${name}`, undefined, new RegExp(`GitHub environment "${name}"`));
    });

    it.each(['prod-plan', 'prod'])('stops when %s accepts any branch', async (name) => {
      const open = { protection_rules: [reviewers(OWNER)], deployment_branch_policy: null };
      await stops(`/environments/${name}`, open, /main/);
    });

    it.each(['prod-plan', 'prod'])('stops when %s accepts more than main', async (name) => {
      const path = `/environments/${name}/deployment-branch-policies`;
      await stops(path, branches('main', 'dev'), /main/);
      await stops(path, branches(), /main/);
      await stops(path, branches('*'), /main/);
      await stops(
        path,
        { total_count: 1, branch_policies: [{ name: 'main', type: 'tag' }] },
        /main/,
      );
    });
  });

  describe('the IDs', () => {
    it('gives dev’s IDs only, and says so, before production exists', async () => {
      const t = prod();
      await bootstrap('prod', t.deps);
      expect(JSON.parse(vars(t, 'dev_ids')!)).toEqual(idsOf('dev'));
      expect(planned(t)).not.toContain('prod_ids');
      expect(t.logs.join('\n')).toMatch(/fence around dev/i);
      expect(t.logs.join('\n')).toMatch(/no fence around production/i);
    });

    it('gives both, and says so, once production exists', async () => {
      const t = prod({ aws: world('dev', 'prod') });
      await bootstrap('prod', t.deps);
      expect(JSON.parse(vars(t, 'dev_ids')!)).toEqual(idsOf('dev'));
      expect(JSON.parse(vars(t, 'prod_ids')!)).toEqual(idsOf('prod'));
      expect(t.logs.join('\n')).toMatch(/fence around production, on dev/i);
      for (const id of [...Object.values(idsOf('dev')), ...Object.values(idsOf('prod'))]) {
        expect(t.logs.join('\n')).not.toContain(id);
      }
    });

    it('refuses before any plan when one of dev’s is missing', async () => {
      const state = world('dev');
      state.apis = [];
      const t = await refused({ aws: state }, /dev/);
      expect(t.ran('tofu plan')).toBe(false);
    });
  });

  describe('what the plan may not do', () => {
    it.each([
      ['a role', resource('aws_iam_role', 'ci["ci-prod-deploy"]', ['delete'])],
      ['a role, replaced', resource('aws_iam_role', 'ci["ci-prod-plan"]', ['delete', 'create'])],
      ['the boundary', resource('aws_iam_policy', 'boundary', ['create', 'delete'])],
      [
        'an issued certificate',
        resource('aws_acm_certificate', 'prod', ['create', 'delete'], {
          before: { status: 'ISSUED' },
        }),
      ],
    ])('delete or replace %s', async (_, change) => {
      await refused({ planJson: plan(change) }, /delete or replace/);
    });

    it('allows a certificate that was never issued to be replaced', async () => {
      const change = resource('aws_acm_certificate', 'prod', ['create', 'delete'], {
        before: { status: 'FAILED' },
      });
      const t = prod({ planJson: plan(change) });
      await bootstrap('prod', t.deps);
      expect(t.ran('tofu apply')).toBe(true);
    });

    // Without its IDs a fence is not wanted, so a plan would quietly take it away.
    it.each(['fence_around_prod', 'fence_around_dev'])('remove %s', async (name) => {
      for (const change of [
        resource('aws_iam_policy', `${name}[0]`, ['delete']),
        resource('aws_iam_policy', `${name}[0]`, ['delete', 'create']),
        resource('aws_iam_role_policy_attachment', `${name}["ci-deploy"]`, ['delete']),
      ]) {
        const t = await refused({ planJson: plan(change) }, /fence/);
        expect(t.events.filter((e) => e === 'ask')).toHaveLength(1);
      }
    });

    it('allows a fence to take new IDs', async () => {
      const t = prod({
        planJson: plan(resource('aws_iam_policy', 'fence_around_dev[0]', ['update'])),
      });
      await bootstrap('prod', t.deps);
      expect(t.ran('tofu apply')).toBe(true);
    });

    it.each([
      ['a policy’s text', 'aws_iam_policy', { policy: true }, ['create']],
      ['a changed policy’s text', 'aws_iam_policy', { policy: true }, ['update']],
      ['a role’s trust', 'aws_iam_role', { assume_role_policy: true }, ['create']],
      ['everything about a policy', 'aws_iam_policy', true, ['create']],
    ])('leave %s unknown', async (_, type, after_unknown, actions) => {
      const change = resource(type, 'ci["x"]', actions, { after_unknown });
      const t = await refused({ planJson: plan(change) }, /not known yet/);
      expect(t.events.filter((e) => e === 'ask')).toHaveLength(1);
    });

    it('cannot be read', async () => {
      await refused({ planJson: '{}' }, /read the plan/);
    });
  });

  it('does nothing when there are no changes', async () => {
    const t = prod({ results: { 'tofu plan': { status: 0 } } });
    await bootstrap('prod', t.deps);
    expect(t.ran('tofu apply')).toBe(false);
  });

  it.each(['tofu init', 'tofu plan', 'tofu show'])('stops when "%s" fails', async (name) => {
    await refused({ results: { [name]: { status: 1 } } }, /failed/);
  });

  describe('ends with part B of the separation check', () => {
    const both = () => world('dev', 'prod');
    const allow = (fake: Fake) => {
      fake.decide = () => 'allowed';
    };

    it.each([
      ['after applying', {}],
      ['when there was nothing to apply', { results: { 'tofu plan': { status: 0 } } }],
    ])('%s', async (_, more) => {
      const t = prod({ ...more, aws: both() });
      await bootstrap('prod', t.deps);
      expect(t.fake.simulations.length).toBeGreaterThan(0);
      expect(t.logs.join('\n')).toMatch(/part B: passed/);
    });

    it('runs after the apply, not before', async () => {
      const t = prod({ aws: both() });
      const run = t.deps.run;
      t.deps.run = (command, args, options) => {
        if (args.includes('simulate-principal-policy')) expect(t.ran('tofu apply')).toBe(true);
        return run(command, args, options);
      };
      await bootstrap('prod', t.deps);
      expect(t.fake.simulations.length).toBeGreaterThan(0);
    });

    it('does not fail the command before production exists', async () => {
      const t = prod();
      await bootstrap('prod', t.deps);
      expect(t.logs.join('\n')).toMatch(/production does not exist yet/i);
      expect(t.logs.join('\n')).not.toMatch(/part B: passed/);
    });

    it.each([
      ['after applying', {}],
      ['with nothing to apply', { results: { 'tofu plan': { status: 0 } } }],
    ])('fails the command for any other result, %s', async (_, more) => {
      const t = prod({ ...more, aws: both(), simulator: allow });
      await expect(bootstrap('prod', t.deps)).rejects.toThrow(/separation check/i);
      expect(t.files.has(PROD_PLAN)).toBe(false);
    });

    it('does not run when applying failed', async () => {
      const t = prod({ aws: both(), results: { 'tofu apply': { status: 1 } } });
      await expect(bootstrap('prod', t.deps)).rejects.toThrow(/apply failed/);
      expect(t.fake.simulations).toEqual([]);
    });
  });
});

// Production's fence is attached to dev's roles by production's root (docs/specs/014-production,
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
