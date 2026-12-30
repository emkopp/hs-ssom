// The release stops before approval if its plan would delete or replace the user pool, a
// table, or the bucket of course documents, because that loses accounts, notes, courses, or
// teachers' files (contracts/operations.md "Delivery pipeline").
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

interface GuardModule {
  findProtectedChanges(plan: unknown): { address: string; actions: string[] }[];
  findProductionRefusals(plan: unknown): string[];
}

// Held in a variable so the typecheck passes before the file exists.
const modulePath = '../plan-guard.ts';
const load = async () => (await import(/* @vite-ignore */ modulePath)) as GuardModule;

const script = fileURLToPath(new URL('../plan-guard.ts', import.meta.url));

const change = (type: string, actions: string[], address = `module.x.${type}.this`) => ({
  address,
  type,
  mode: 'managed',
  // Plan JSON holds values in plain text, including sensitive ones.
  change: { actions, before: { secret: 'do-not-print' }, after: null },
});
const plan = (...changes: unknown[]) => ({ format_version: '1.2', resource_changes: changes });

const protectedTypes = ['aws_cognito_user_pool', 'aws_dynamodb_table'];
const destructive = [['delete'], ['delete', 'create'], ['create', 'delete'], ['create', 'forget']];

describe('finding changes that would lose data', () => {
  it.each(protectedTypes.flatMap((type) => destructive.map((actions) => ({ type, actions }))))(
    'reports $type with $actions',
    async ({ type, actions }) => {
      const { findProtectedChanges } = await load();
      expect(findProtectedChanges(plan(change(type, actions)))).toEqual([
        { address: `module.x.${type}.this`, actions },
      ]);
    },
  );

  it.each([['no-op'], ['create'], ['update'], ['read']])('allows %s on a table', async (action) => {
    const { findProtectedChanges } = await load();
    expect(findProtectedChanges(plan(change('aws_dynamodb_table', [action])))).toEqual([]);
  });

  describe('the bucket of course documents', () => {
    const files = 'module.data.aws_s3_bucket.files';

    it.each(destructive)('reports %j', async (...actions) => {
      const { findProtectedChanges } = await load();
      expect(findProtectedChanges(plan(change('aws_s3_bucket', actions, files)))).toEqual([
        { address: files, actions },
      ]);
    });

    it('also finds it under a counted or keyed module', async () => {
      const { findProtectedChanges } = await load();
      const address = 'module.data["one"].aws_s3_bucket.files[0]';
      expect(findProtectedChanges(plan(change('aws_s3_bucket', ['delete'], address)))).toEqual([
        { address, actions: ['delete'] },
      ]);
    });

    it.each(['no-op', 'create', 'update'])('allows %s', async (action) => {
      const { findProtectedChanges } = await load();
      expect(findProtectedChanges(plan(change('aws_s3_bucket', [action], files)))).toEqual([]);
    });

    it('allows replacing the web bucket, which is rebuilt from source', async () => {
      const { findProtectedChanges } = await load();
      const web = plan(
        change('aws_s3_bucket', ['delete', 'create'], 'module.web.aws_s3_bucket.web'),
      );
      expect(findProtectedChanges(web)).toEqual([]);
    });

    it('does not mistake other resources or names for it', async () => {
      const { findProtectedChanges } = await load();
      const others = plan(
        change('aws_s3_bucket_lifecycle_configuration', ['delete'], `${files}_x`),
        change('aws_s3_bucket_policy', ['delete'], 'module.data.aws_s3_bucket_policy.files'),
        change('aws_s3_bucket', ['delete'], 'module.data.aws_s3_bucket.files_extra'),
        change('aws_s3_bucket', ['delete'], 'module.data.aws_s3_bucket.profiles'),
      );
      expect(findProtectedChanges(others)).toEqual([]);
    });
  });

  it('allows deleting and replacing other resources', async () => {
    const { findProtectedChanges } = await load();
    const others = plan(
      change('aws_cognito_user_pool_client', ['delete', 'create']),
      change('aws_lambda_function', ['delete']),
    );
    expect(findProtectedChanges(others)).toEqual([]);
  });

  it.each([
    ['nothing', undefined],
    ['an empty object', {}],
    ['a plan with no list of changes', { format_version: '1.2' }],
    ['a plan that failed part way', { ...plan(), errored: true }],
    ['a change with no actions', plan({ address: 'a', type: 'aws_dynamodb_table', change: {} })],
  ])('refuses to judge %s', async (_name, input) => {
    const { findProtectedChanges } = await load();
    expect(() => findProtectedChanges(input)).toThrow(/not a complete plan/);
  });
});

describe('running the guard in the release', () => {
  const run = (input: string, allow?: string) => {
    const env = { ...process.env };
    delete env.ALLOW_DATA_REPLACEMENT;
    if (allow !== undefined) env.ALLOW_DATA_REPLACEMENT = allow;
    const result = spawnSync(process.execPath, [script], { input, env, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };
  const replacing = JSON.stringify(plan(change('aws_dynamodb_table', ['delete', 'create'])));

  it('passes a plan that keeps the data', () => {
    const result = run(JSON.stringify(plan(change('aws_dynamodb_table', ['update']))));
    expect(result.status).toBe(0);
  });

  it('stops a plan that would delete the bucket of course documents', () => {
    const deleting = JSON.stringify(
      plan(change('aws_s3_bucket', ['delete'], 'module.data.aws_s3_bucket.files')),
    );
    const result = run(deleting);
    expect(result.status).toBe(1);
    expect(result.output).toContain('module.data.aws_s3_bucket.files (delete)');
  });

  it.each([undefined, '', 'false', 'TRUE', '1'])('stops a replacement when override is %j', (v) => {
    const result = run(replacing, v);
    expect(result.status).toBe(1);
    expect(result.output).toContain('module.x.aws_dynamodb_table.this (delete, create)');
    expect(result.output).toContain('docs/setup.md');
  });

  it('passes a replacement only with the override, and still names it', () => {
    const result = run(replacing, 'true');
    expect(result.status).toBe(0);
    expect(result.output).toContain('module.x.aws_dynamodb_table.this (delete, create)');
    expect(result.output).toMatch(/override/i);
  });

  it.each(['', 'not json do-not-print', '{}'])('stops for unreadable input %j', (input) => {
    const result = run(input, 'true');
    expect(result.status).toBe(1);
    expect(result.output).toContain('Re-run all jobs; if it fails again, plan on your computer');
    expect(result.output).not.toContain('do-not-print');
  });

  // The release log is public.
  it('never prints values from the plan', () => {
    for (const allow of ['true', 'false']) {
      expect(run(replacing, allow).output).not.toContain('do-not-print');
    }
  });
});

// Production's rules (docs/specs/014-production, contracts/release.md "plan" step 5). They add to
// dev's, and no override turns any of them off.
type Values = Record<string, unknown> | null;

const prodChange = (
  type: string,
  actions: string[],
  before: Values,
  after: Values,
  extra: { address?: string; after_unknown?: unknown } = {},
) => ({
  address: extra.address ?? `module.data.${type}.this`,
  type,
  mode: 'managed',
  change: { actions, before, after, after_unknown: extra.after_unknown ?? {} },
});

const prodPlan = (...changes: unknown[]) => ({
  ...plan(...changes),
  variables: { preview_only: { value: false }, alert_email: { value: 'do-not-print' } },
});

const table = (protection: boolean, pitr: boolean | null = true, days = 31) => ({
  name: 'do-not-print',
  deletion_protection_enabled: protection,
  point_in_time_recovery: pitr === null ? [] : [{ enabled: pitr, recovery_period_in_days: days }],
});
const pool = (protection: string) => ({ name: 'do-not-print', deletion_protection: protection });
const versioning = (status: string) => ({
  bucket: 'do-not-print',
  versioning_configuration: [{ status }],
});
const lifecycle = (...days: [prefix: string, days: number | null][]) => ({
  bucket: 'do-not-print',
  rule: days.map(([prefix, noncurrent]) => ({
    id: prefix,
    status: 'Enabled',
    filter: [{ prefix }],
    noncurrent_version_expiration: noncurrent === null ? [] : [{ noncurrent_days: noncurrent }],
  })),
});

const TABLE = 'aws_dynamodb_table';
const POOL = 'aws_cognito_user_pool';
const VERSIONING = 'aws_s3_bucket_versioning';
const LIFECYCLE = 'aws_s3_bucket_lifecycle_configuration';
const versioningAt = { address: 'module.data.aws_s3_bucket_versioning.files[0]' };
const lifecycleAt = { address: 'module.data.aws_s3_bucket_lifecycle_configuration.files' };

describe("production's rules", () => {
  const refusals = async (input: unknown) => (await load()).findProductionRefusals(input);

  it.each([
    ['the user pool', POOL, 'module.auth.aws_cognito_user_pool.this'],
    ['a table', TABLE, 'module.data.aws_dynamodb_table.people'],
    ['the files bucket', 'aws_s3_bucket', 'module.data.aws_s3_bucket.files'],
    [
      'the distribution',
      'aws_cloudfront_distribution',
      'module.web.aws_cloudfront_distribution.web',
    ],
  ])('refuses to delete, replace, or forget %s', async (_name, type, address) => {
    for (const actions of [...destructive, ['forget']]) {
      const found = await refusals(prodPlan(prodChange(type, actions, {}, null, { address })));
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(address);
    }
  });

  it.each([
    ['deletion protection of a table', prodChange(TABLE, ['update'], table(true), table(false))],
    [
      'deletion protection of the user pool',
      prodChange(POOL, ['update'], pool('ACTIVE'), pool('INACTIVE')),
    ],
    ['continuous backup', prodChange(TABLE, ['update'], table(true), table(true, false))],
    [
      'the whole continuous backup block',
      prodChange(TABLE, ['update'], table(true), table(true, null)),
    ],
    ['a shorter backup window', prodChange(TABLE, ['update'], table(true), table(true, true, 30))],
    [
      'file versions suspended',
      prodChange(
        VERSIONING,
        ['update'],
        versioning('Enabled'),
        versioning('Suspended'),
        versioningAt,
      ),
    ],
    [
      'file versions never switched on',
      prodChange(VERSIONING, ['create'], null, versioning('Disabled'), versioningAt),
    ],
    [
      'the versioning resource deleted',
      prodChange(VERSIONING, ['delete'], versioning('Enabled'), null, versioningAt),
    ],
    [
      'the versioning resource forgotten',
      prodChange(VERSIONING, ['forget'], versioning('Enabled'), null, versioningAt),
    ],
    [
      'old files kept for less time',
      prodChange(
        LIFECYCLE,
        ['update'],
        lifecycle(['files/', 31]),
        lifecycle(['files/', 30]),
        lifecycleAt,
      ),
    ],
    [
      'a new rule that ends old files sooner',
      prodChange(
        LIFECYCLE,
        ['update'],
        lifecycle(['files/', 31]),
        lifecycle(['files/', 31], ['', 1]),
        lifecycleAt,
      ),
    ],
    [
      'deletion protection not known yet',
      prodChange(
        TABLE,
        ['update'],
        table(true),
        {},
        { after_unknown: { deletion_protection_enabled: true } },
      ),
    ],
    [
      'a backup window not known yet',
      prodChange(TABLE, ['update'], table(true), table(true), {
        after_unknown: { point_in_time_recovery: [{ recovery_period_in_days: true }] },
      }),
    ],
    [
      'lifecycle rules not known yet',
      prodChange(
        LIFECYCLE,
        ['update'],
        lifecycle(['files/', 31]),
        {},
        {
          ...lifecycleAt,
          after_unknown: { rule: true },
        },
      ),
    ],
  ])('refuses %s', async (_name, entry) => {
    const found = await refusals(prodPlan(entry));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain((entry as { address: string }).address);
    expect(found[0]).not.toContain('do-not-print');
  });

  it.each([
    ['creating everything protected', prodChange(TABLE, ['create'], null, table(true))],
    [
      'creating versions',
      prodChange(VERSIONING, ['create'], null, versioning('Enabled'), versioningAt),
    ],
    [
      'a table with no continuous backup that had none',
      prodChange(TABLE, ['update'], table(true, null), table(true, null)),
    ],
    ['a longer backup window', prodChange(TABLE, ['update'], table(true), table(true, true, 35))],
    ['switching protection on', prodChange(TABLE, ['update'], table(false), table(true))],
    [
      'files kept longer',
      prodChange(
        LIFECYCLE,
        ['update'],
        lifecycle(['files/', 31]),
        lifecycle(['files/', 32]),
        lifecycleAt,
      ),
    ],
    [
      'a change to the rule for unfinished uploads',
      prodChange(
        LIFECYCLE,
        ['update'],
        lifecycle(['pending/', 2], ['files/', 31]),
        lifecycle(['pending/', 1], ['files/', 31]),
        lifecycleAt,
      ),
    ],
    [
      'the web bucket replaced',
      prodChange(
        'aws_s3_bucket',
        ['delete', 'create'],
        {},
        {},
        { address: 'module.web.aws_s3_bucket.web' },
      ),
    ],
    [
      'an update of the distribution',
      prodChange('aws_cloudfront_distribution', ['update'], {}, {}),
    ],
  ])('allows %s', async (_name, entry) => {
    expect(await refusals(prodPlan(entry))).toEqual([]);
  });

  it.each([[true], ['true']])('refuses a plan made with preview_only %j', async (value) => {
    const found = await refusals({ ...prodPlan(), variables: { preview_only: { value } } });
    expect(found.join()).toContain('preview_only');
  });

  it.each([
    ['no variables', plan()],
    ['no word on preview_only', { ...plan(), variables: {} }],
  ])('refuses a plan with %s', async (_name, input) => {
    expect((await refusals(input)).join()).toContain('preview_only');
  });

  it('refuses an incomplete plan', async () => {
    const { findProductionRefusals } = await load();
    expect(() => findProductionRefusals({})).toThrow(/not a complete plan/);
  });
});

describe('running the guard for production', () => {
  const run = (input: string, allow?: string, args = ['prod']) => {
    const env = { ...process.env };
    delete env.ALLOW_DATA_REPLACEMENT;
    if (allow !== undefined) env.ALLOW_DATA_REPLACEMENT = allow;
    const result = spawnSync(process.execPath, [script, ...args], { input, env, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };
  const replacing = JSON.stringify(
    prodPlan(prodChange(TABLE, ['delete', 'create'], table(true), table(true))),
  );

  it('passes a plan that keeps everything', () => {
    expect(run(JSON.stringify(prodPlan())).status).toBe(0);
  });

  it.each([undefined, 'true'])('stops whatever the override is (%j)', (allow) => {
    const result = run(replacing, allow);
    expect(result.status).toBe(1);
    expect(result.output).toContain('module.data.aws_dynamodb_table.this');
    expect(result.output).not.toContain('do-not-print');
    expect(result.output).not.toMatch(/allowed by the override/i);
  });

  it('stops for unreadable input without printing it', () => {
    const result = run('not json do-not-print', 'true');
    expect(result.status).toBe(1);
    expect(result.output).not.toContain('do-not-print');
  });

  it.each([[['dev']], [['production']], [['prod', 'x']]])('refuses the arguments %j', (args) => {
    expect(run(JSON.stringify(prodPlan()), undefined, args).status).toBe(1);
  });
});

// ADR 0032: the bucket of shared content is kept as the course documents' bucket is.
describe('the bucket of shared content', () => {
  const at = (type: string, index = '') => `module.data.${type}.shared${index}`;
  const bucket = at('aws_s3_bucket');

  it.each(destructive)('is not deleted, replaced, or forgotten: %j', async (...actions) => {
    const { findProtectedChanges, findProductionRefusals } = await load();
    const made = plan(change('aws_s3_bucket', actions, bucket));
    expect(findProtectedChanges(made)).toEqual([{ address: bucket, actions }]);
    expect(findProductionRefusals(made)).toContain(`${bucket} (${actions.join(', ')})`);
  });

  const production = async (
    type: string,
    before: unknown,
    after: unknown,
    actions = ['update'],
  ) => {
    const { findProductionRefusals } = await load();
    return findProductionRefusals({
      ...plan({
        address: at(type, '[0]'),
        type,
        change: { actions, before, after },
      }),
      variables: { preview_only: { value: false } },
    });
  };
  const versions = (status: string) => ({ versioning_configuration: [{ status }] });

  it('keeps its versions', async () => {
    const type = 'aws_s3_bucket_versioning';
    const off = `${at(type, '[0]')} switches off file versions`;
    expect(await production(type, versions('Enabled'), versions('Suspended'))).toEqual([off]);
    expect(await production(type, versions('Enabled'), null, ['delete'])).toEqual([off]);
    expect(await production(type, versions('Enabled'), versions('Enabled'))).toEqual([]);
    expect(await production(type, null, versions('Enabled'), ['create'])).toEqual([]);
  });

  const rule = (days: number, prefix = 'people/') => ({
    rule: [
      {
        status: 'Enabled',
        filter: [{ prefix }],
        noncurrent_version_expiration: [{ noncurrent_days: days }],
      },
    ],
  });

  it.each([
    ['its own folder', 'people/'],
    ['everything', ''],
  ])('keeps old pictures as long, whether the rule is for %s', async (_case, prefix) => {
    const type = 'aws_s3_bucket_lifecycle_configuration';
    expect(await production(type, rule(31), rule(30, prefix))).toEqual([
      `${at(type, '[0]')} shortens the time old file versions are kept`,
    ]);
    expect(await production(type, rule(31), rule(31, prefix))).toEqual([]);
    expect(await production(type, rule(31), rule(32, prefix))).toEqual([]);
  });

  it('is not held to a rule for another folder', async () => {
    const type = 'aws_s3_bucket_lifecycle_configuration';
    expect(await production(type, rule(31), rule(1, 'other/'))).toEqual([]);
  });
});
