// Teardown and rebuild run with the owner's AWS sign-in (constitution II.5, II.6). These
// tests use stand-ins for every command, question, and file: nothing real is run.
import { describe, expect, it } from 'vitest';

interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  run(
    command: string,
    args: string[],
    options?: { capture?: boolean },
  ): { status: number | null; stdout: string };
  ask(question: string): Promise<string>;
  exists(path: string): boolean;
  removeFile(path: string): void;
  log(line: string): void;
}

interface DestroyModule {
  parseTarget(args: string[]): 'dev';
  destroy(deps: Deps): Promise<void>;
}

interface RebuildModule {
  parseTarget(args: string[]): 'dev';
  rebuild(deps: Deps): Promise<void>;
}

// Variables keep the typecheck passing until T098 and T099 create the modules.
const load = async <T>(path: string) => (await import(/* @vite-ignore */ path)) as T;
const destroyModule = () => load<DestroyModule>('../destroy.ts');
const rebuildModule = () => load<RebuildModule>('../rebuild.ts');

const BUCKET = 'hs-ssom-tfstate-0123456789';
const TABLE = 'module.data.aws_dynamodb_table.notes';

const change = (address: string, type: string, actions: string[]) => ({
  address,
  type,
  change: { actions },
});
const planJson = (...changes: ReturnType<typeof change>[]) =>
  JSON.stringify({ format_version: '1.2', resource_changes: changes });
const teardownPlan = planJson(change(TABLE, 'aws_dynamodb_table', ['delete']));
const rebuildPlan = planJson(change(TABLE, 'aws_dynamodb_table', ['create']));

type Result = { status: number | null; stdout?: string };

interface Options {
  env?: Record<string, string | undefined>;
  isTTY?: boolean;
  answers?: string[];
  /** Results by a short name of the command; an array is used up one call at a time. */
  results?: Record<string, Result | Result[]>;
}

/** A short name such as "tofu plan", "git status", or "node publish-web.ts". */
function nameOf(command: string, args: string[]): string {
  const rest = args.filter((arg) => !arg.startsWith('-chdir='));
  if (command === 'node') {
    const script = (rest[0] ?? '').split('/').pop();
    return `node ${script}`;
  }
  if (command === 'git' && rest[0] === 'status' && rest.includes('--ignored')) {
    return 'git ignored';
  }
  return [command, ...rest.slice(0, rest[0] === 'state' ? 2 : 1)].join(' ');
}

function setup(defaults: Record<string, Result | Result[]>, options: Options = {}) {
  const commands: string[] = [];
  const events: string[] = [];
  const questions: string[] = [];
  const logs: string[] = [];
  const files = new Set<string>();
  const answers = [...(options.answers ?? [])];
  const results = new Map(
    Object.entries({ ...defaults, ...options.results }).map(([name, result]) => [
      name,
      Array.isArray(result) ? [...result] : result,
    ]),
  );
  const deps: Deps = {
    env: {
      AWS_PROFILE: 'example',
      TF_STATE_BUCKET: BUCKET,
      TF_VAR_alert_email: 'alerts@example.com',
      npm_execpath: '/npm/npm-cli.js',
      ...options.env,
    },
    isTTY: options.isTTY ?? true,
    run(command, args) {
      const name = nameOf(command, args);
      commands.push([command, ...args].join(' '));
      events.push(name);
      const out = args.find((arg) => arg.startsWith('-out='));
      const directory = args.find((arg) => arg.startsWith('-chdir='))?.slice('-chdir='.length);
      if (out) files.add(`${directory}/${out.slice('-out='.length)}`);
      const entry = results.get(name);
      const result = (Array.isArray(entry) ? entry.shift() : entry) ?? { status: 0 };
      return { status: result.status, stdout: result.stdout ?? '' };
    },
    async ask(question) {
      events.push('ask');
      questions.push(question);
      return answers.shift() ?? '';
    },
    exists: (path) => files.has(path),
    removeFile(path) {
      events.push('remove plan');
      files.delete(path);
    },
    log: (line) => logs.push(line),
  };
  const ran = (name: string) => events.includes(name);
  return { deps, commands, events, questions, logs, files, ran };
}

const TARGET = 'assigned.example.net';

/** What "tofu output -json" prints; an empty domain_url means dev uses no domain. */
const outputs = (domainUrl: string) => ({
  status: 0,
  stdout: JSON.stringify({
    domain_url: { value: domainUrl },
    domain_target: { value: TARGET },
  }),
});
const withDomain = { 'tofu output': outputs('https://dev.hs-ssom.org') };

const destroying = (options: Options = {}) =>
  setup(
    {
      'tofu output': outputs(''),
      'tofu state list': [
        { status: 0, stdout: `${TABLE}\n` },
        { status: 0, stdout: '' },
      ],
      'tofu show': { status: 0, stdout: teardownPlan },
    },
    { answers: ['destroy dev'], ...options },
  );

const rebuilding = (options: Options = {}) =>
  setup(
    {
      'git status': { status: 0, stdout: '' },
      'git rev-parse': { status: 0, stdout: 'abc\nabc\n' },
      'tofu output': outputs(''),
      'tofu state list': { status: 0, stdout: '' },
      // "plan -detailed-exitcode" reports 2 when there are changes.
      'tofu plan': { status: 2 },
      'tofu show': { status: 0, stdout: rebuildPlan },
    },
    { answers: ['rebuild dev'], ...options },
  );

const commands = [
  ['teardown', destroying, async (deps: Deps) => (await destroyModule()).destroy(deps)],
  ['rebuild', rebuilding, async (deps: Deps) => (await rebuildModule()).rebuild(deps)],
] as const;

describe.each([
  ['teardown', destroyModule],
  ['rebuild', rebuildModule],
] as const)('%s: which environment', (_name, module) => {
  it('accepts dev', async () => {
    expect((await module()).parseTarget(['dev'])).toBe('dev');
  });

  it.each([
    [[]],
    [['prod']],
    [['bootstrap']],
    [['staging']],
    [['Dev']],
    [['dev', '-auto-approve']],
  ])('refuses %j', async (args) => {
    const { parseTarget } = await module();
    expect(() => parseTarget(args)).toThrow(/dev/);
  });
});

describe.each(commands)('%s: the status file', (_name, make, start) => {
  it('is rewritten once the work is done', async () => {
    const t = make();
    await start(t.deps);
    expect(t.commands).toContain('node scripts/status.ts dev');
    expect(t.events.indexOf('tofu apply')).toBeLessThan(t.events.indexOf('node status.ts'));
  });

  it('failing to write it does not fail the command, and says how to retry', async () => {
    const t = make({ results: { 'node status.ts': { status: 1 } } });
    await expect(start(t.deps)).resolves.toBeUndefined();
    expect(t.logs.join('\n')).toMatch(/npm run status -- dev/);
  });

  it('is left alone when nothing was confirmed', async () => {
    const t = make({ answers: ['no'] });
    await expect(start(t.deps)).rejects.toThrow(/not confirmed/);
    expect(t.ran('node status.ts')).toBe(false);
  });
});

describe.each(commands)('%s: who may run it', (_name, make, start) => {
  it.each([
    ['in CI', { env: { CI: 'true' } }, /CI/],
    ['in GitHub Actions', { env: { GITHUB_ACTIONS: 'true' } }, /CI/],
    ['without a terminal', { isTTY: false }, /terminal/],
    ['without an AWS profile', { env: { AWS_PROFILE: undefined } }, /AWS_PROFILE/],
    ['without the state bucket', { env: { TF_STATE_BUCKET: undefined } }, /TF_STATE_BUCKET/],
    ['with another bucket', { env: { TF_STATE_BUCKET: 'someone-else' } }, /TF_STATE_BUCKET/],
    ['without the alert email', { env: { TF_VAR_alert_email: undefined } }, /TF_VAR_alert_email/],
    ['with extra OpenTofu arguments', { env: { TF_CLI_ARGS_apply: '-x' } }, /TF_CLI_ARGS_apply/],
    ['with another workspace', { env: { TF_WORKSPACE: 'x' } }, /TF_WORKSPACE/],
    ['with an extra variable', { env: { TF_VAR_other: 'x' } }, /TF_VAR_other/],
    ['with access keys', { env: { AWS_ACCESS_KEY_ID: 'x' } }, /AWS_ACCESS_KEY_ID/],
  ])('refuses %s, and runs nothing', async (_case, options, message) => {
    const t = make(options);
    await expect(start(t.deps)).rejects.toThrow(message);
    expect(t.events).toEqual([]);
  });

  it('refuses Git-ignored files that would change what gets applied', async () => {
    const t = make({
      results: { 'git ignored': { status: 0, stdout: '!! infra/envs/dev/extra_override.tf\n' } },
    });
    await expect(start(t.deps)).rejects.toThrow(/extra_override\.tf/);
    expect(t.ran('tofu plan')).toBe(false);
  });

  it('accepts the downloaded providers folder, which Git ignores', async () => {
    const t = make({
      results: { 'git ignored': { status: 0, stdout: '!! infra/envs/dev/.terraform/x\n' } },
    });
    await expect(start(t.deps)).resolves.toBeUndefined();
  });

  it('works on dev only, in the named state bucket', async () => {
    const t = make();
    await start(t.deps);
    const tofu = t.commands.filter((line) => line.startsWith('tofu'));
    expect(tofu.every((line) => line.startsWith('tofu -chdir=infra/envs/dev '))).toBe(true);
    expect(tofu.find((line) => line.includes(' init '))).toContain(
      `-backend-config=bucket=${BUCKET}`,
    );
    expect(tofu.some((line) => line.includes('-auto-approve'))).toBe(false);
  });

  it.each(['', 'yes', 'y', 'dev'])(
    'changes nothing when the confirmation is "%s", and removes the plan',
    async (answer) => {
      const t = make({ answers: [answer] });
      await expect(start(t.deps)).rejects.toThrow(/not confirmed/);
      expect(t.ran('tofu apply')).toBe(false);
      expect(t.ran('node publish-web.ts')).toBe(false);
      expect(t.files.size).toBe(0);
    },
  );

  it('applies exactly the plan that was shown, then removes it', async () => {
    const t = make();
    await start(t.deps);
    const plan = t.commands.find((line) => line.includes(' plan '));
    const name = /-out=(\S+)/.exec(plan ?? '')?.[1];
    expect(t.commands.find((line) => line.includes(' apply '))?.endsWith(` ${name}`)).toBe(true);
    expect(t.events.indexOf('ask')).toBeLessThan(t.events.indexOf('tofu apply'));
    expect(t.files.size).toBe(0);
  });

  it('removes the plan even when apply fails', async () => {
    const t = make({ results: { 'tofu apply': { status: 1 } } });
    await expect(start(t.deps)).rejects.toThrow(/apply/);
    expect(t.files.size).toBe(0);
  });
});

describe('teardown', () => {
  const destroy = async (deps: Deps) => (await destroyModule()).destroy(deps);

  it('builds the function bundles, then plans a destroy and applies it', async () => {
    const t = destroying();
    await destroy(t.deps);
    expect(t.events.indexOf('node build.ts')).toBeLessThan(t.events.indexOf('tofu plan'));
    expect(t.commands.find((line) => line.includes(' plan '))).toContain('-destroy');
    expect(t.ran('tofu apply')).toBe(true);
    // One command: nothing else is needed afterwards to finish.
    expect(t.logs.join('\n')).toMatch(/rebuild/);
  });

  it('asks once, for the words "destroy dev", and says that data is lost', async () => {
    const t = destroying();
    await destroy(t.deps);
    expect(t.questions).toHaveLength(1);
    expect(t.questions[0]).toContain('destroy dev');
    expect(t.questions[0]).toMatch(/accounts.*notes/s);
  });

  it('does nothing when there is nothing to destroy', async () => {
    const t = destroying({ results: { 'tofu state list': { status: 0, stdout: '' } } });
    await destroy(t.deps);
    expect(t.ran('tofu plan')).toBe(false);
    expect(t.questions).toEqual([]);
    expect(t.logs.join('\n')).toMatch(/nothing to destroy/i);
  });

  it('does not count lookups as resources that remain', async () => {
    const lookups = [
      'data.aws_caller_identity.current',
      'module.monitoring.data.aws_region.current',
    ].join('\n');
    const t = destroying({
      results: {
        'tofu state list': [
          { status: 0, stdout: [TABLE, lookups].join('\n') },
          { status: 0, stdout: lookups },
        ],
      },
    });
    await expect(destroy(t.deps)).resolves.toBeUndefined();
  });

  it.each([
    ['the budget', change('aws_budgets_budget.monthly', 'aws_budgets_budget', ['delete'])],
    [
      "CI's sign-in",
      change('aws_iam_openid_connect_provider.g', 'aws_iam_openid_connect_provider', ['delete']),
    ],
    ['the state bucket', change('aws_s3_bucket.state', 'aws_s3_bucket', ['delete'])],
    ['anything but deletion', change(TABLE, 'aws_dynamodb_table', ['create'])],
  ])('refuses a plan that touches %s', async (_what, entry) => {
    const t = destroying({ results: { 'tofu show': { status: 0, stdout: planJson(entry) } } });
    await expect(destroy(t.deps)).rejects.toThrow(/Refusing/);
    expect(t.ran('tofu apply')).toBe(false);
    expect(t.files.size).toBe(0);
  });

  it('fails, naming them, when resources remain afterwards', async () => {
    const t = destroying({
      results: { 'tofu state list': { status: 0, stdout: `${TABLE}\n` } },
    });
    await expect(destroy(t.deps)).rejects.toThrow(TABLE);
  });

  it.each(['node build.ts', 'tofu init', 'tofu state list', 'tofu plan', 'tofu show'])(
    'stops when "%s" fails',
    async (name) => {
      const t = destroying({ results: { [name]: { status: 1 } } });
      await expect(destroy(t.deps)).rejects.toThrow(/Stopped/);
      expect(t.ran('tofu apply')).toBe(false);
    },
  );
});

describe('rebuild', () => {
  const rebuild = async (deps: Deps) => (await rebuildModule()).rebuild(deps);

  it('refuses a changed tree', async () => {
    const t = rebuilding({ results: { 'git status': { status: 0, stdout: ' M file\n' } } });
    await expect(rebuild(t.deps)).rejects.toThrow(/uncommitted or untracked/);
    expect(t.ran('tofu plan')).toBe(false);
  });

  it('refuses a commit that is not on origin/main, after fetching it', async () => {
    const t = rebuilding({ results: { 'git merge-base': { status: 1 } } });
    await expect(rebuild(t.deps)).rejects.toThrow(/origin\/main/);
    expect(t.events.indexOf('git fetch')).toBeLessThan(t.events.indexOf('git merge-base'));
    expect(t.ran('tofu plan')).toBe(false);
  });

  it('asks again before using an older commit', async () => {
    const t = rebuilding({
      results: { 'git rev-parse': { status: 0, stdout: 'abc\ndef\n' } },
      answers: ['no'],
    });
    await expect(rebuild(t.deps)).rejects.toThrow(/older commit/);
    expect(t.ran('tofu plan')).toBe(false);
  });

  it('builds, applies, then publishes the web app', async () => {
    const t = rebuilding();
    await rebuild(t.deps);
    const order = ['node npm-cli.js', 'tofu plan', 'tofu apply', 'node publish-web.ts'];
    const positions = order.map((name) => t.events.indexOf(name));
    expect(positions.every((at) => at >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(t.commands).toContain('node /npm/npm-cli.js run build');
    expect(t.commands).toContain('node scripts/publish-web.ts dev');
    expect(t.logs.join('\n')).toMatch(/After a rebuild/);
  });

  it('refuses to start without npm', async () => {
    const t = rebuilding({ env: { npm_execpath: undefined } });
    await expect(rebuild(t.deps)).rejects.toThrow(/npm run infra:rebuild/);
    expect(t.ran('tofu plan')).toBe(false);
  });

  // The local exception is for rebuilding after a teardown, not for releasing (II.5).
  it('asks before touching an environment that still exists', async () => {
    const t = rebuilding({
      results: { 'tofu state list': { status: 0, stdout: `${TABLE}\n` } },
      answers: ['rebuild dev'],
    });
    await expect(rebuild(t.deps)).rejects.toThrow(/pull request/);
    expect(t.ran('tofu plan')).toBe(false);
  });

  it('can finish a rebuild that stopped partway, when told to', async () => {
    const t = rebuilding({
      results: { 'tofu state list': { status: 0, stdout: `${TABLE}\n` } },
      answers: ['finish rebuild', 'rebuild dev'],
    });
    await rebuild(t.deps);
    expect(t.ran('tofu apply')).toBe(true);
  });

  it('publishes the web app when only that step was left', async () => {
    const t = rebuilding({
      results: {
        'tofu state list': { status: 0, stdout: `${TABLE}\n` },
        'tofu plan': { status: 0 },
      },
      answers: ['finish rebuild'],
    });
    await rebuild(t.deps);
    expect(t.ran('tofu apply')).toBe(false);
    expect(t.ran('node publish-web.ts')).toBe(true);
    expect(t.files.size).toBe(0);
  });

  it.each([['delete'], ['delete', 'create'], ['forget', 'create']])(
    'refuses a plan that would lose data (%s %s)',
    async (...actions) => {
      const plan = planJson(
        change(TABLE, 'aws_dynamodb_table', actions.filter(Boolean) as string[]),
      );
      const t = rebuilding({ results: { 'tofu show': { status: 0, stdout: plan } } });
      await expect(rebuild(t.deps)).rejects.toThrow(/Refusing/);
      expect(t.ran('tofu apply')).toBe(false);
      expect(t.files.size).toBe(0);
    },
  );

  it.each(['git fetch', 'node npm-cli.js', 'tofu init', 'tofu plan', 'tofu show'])(
    'stops when "%s" fails',
    async (name) => {
      const t = rebuilding({ results: { [name]: { status: 1 } } });
      await expect(rebuild(t.deps)).rejects.toThrow(/Stopped/);
      expect(t.ran('tofu apply')).toBe(false);
    },
  );

  it('does not publish when apply fails', async () => {
    const t = rebuilding({ results: { 'tofu apply': { status: 1 } } });
    await expect(rebuild(t.deps)).rejects.toThrow();
    expect(t.ran('node publish-web.ts')).toBe(false);
  });
});

// docs/specs/002-custom-domain, FR-012: the "dev" record is at the domain company and is changed
// by hand, so the commands say when.
describe("teardown: dev's own domain name", () => {
  const destroy = async (deps: Deps) => (await destroyModule()).destroy(deps);

  it('says to remove the record first, in the question that asks for confirmation', async () => {
    const t = destroying({ results: withDomain });
    await destroy(t.deps);
    expect(t.questions[0]).toMatch(/remove the "dev" record/i);
    expect(t.questions[0]).toContain('dev.hs-ssom.org');
    expect(t.questions[0]).toMatch(/keep the validation record/i);
    expect(t.events.indexOf('tofu output')).toBeLessThan(t.events.indexOf('ask'));
  });

  it('says nothing about a record when dev uses no domain', async () => {
    const t = destroying();
    await destroy(t.deps);
    expect([...t.questions, ...t.logs].join('\n')).not.toMatch(/record|hs-ssom\.org/i);
  });

  it.each([{ status: 1 }, { status: 0, stdout: 'not JSON' }])(
    'warns, and still asks, when the setting cannot be read (%o)',
    async (result) => {
      const t = destroying({ results: { 'tofu output': result } });
      await destroy(t.deps);
      expect(t.questions[0]).toMatch(/could not read.*record/is);
      expect(t.ran('tofu apply')).toBe(true);
    },
  );
});

describe("rebuild: dev's own domain name", () => {
  const rebuild = async (deps: Deps) => (await rebuildModule()).rebuild(deps);

  it('prints what the record must point at, once everything is done', async () => {
    const t = rebuilding({ results: withDomain });
    await rebuild(t.deps);
    expect(t.logs.at(-1)).toContain(TARGET);
    expect(t.logs.at(-1)).toMatch(/"dev"/);
    expect(t.logs.at(-1)).toMatch(/After a rebuild/);
    expect(t.events.indexOf('tofu apply')).toBeLessThan(t.events.indexOf('tofu output'));
  });

  it('says nothing about a record when dev uses no domain', async () => {
    const t = rebuilding();
    await rebuild(t.deps);
    expect(t.logs.join('\n')).not.toMatch(/record|hs-ssom\.org/i);
    expect(t.logs.join('\n')).not.toContain(TARGET);
  });

  it('does not fail when the setting cannot be read, and says what to check', async () => {
    const t = rebuilding({ results: { 'tofu output': { status: 1 } } });
    await expect(rebuild(t.deps)).resolves.toBeUndefined();
    expect(t.logs.at(-1)).toMatch(/could not read.*record/is);
  });
});

// Production is never torn down or rebuilt by hand (FR-017, FR-018, SC-005).
describe.each([
  ['teardown', destroyModule, 'runDestroy', destroying],
  ['rebuild', rebuildModule, 'runRebuild', rebuilding],
] as const)('%s: production', (_name, module, entry, make) => {
  it.each([[['prod']], [['prod', 'dev']], [['dev', 'prod']]])(
    'refuses %j, and runs and asks nothing',
    async (args) => {
      const t = make();
      const loaded = (await module()) as unknown as Record<
        string,
        (args: string[], deps: Deps) => Promise<void>
      >;
      await expect(loaded[entry]!(args, t.deps)).rejects.toThrow(
        /This command never runs on prod$/,
      );
      expect(t.events).toEqual([]);
      expect(t.questions).toEqual([]);
    },
  );
});
