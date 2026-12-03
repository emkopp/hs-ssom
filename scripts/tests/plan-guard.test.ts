// The release stops before approval if its plan would delete or replace the user pool or a
// table, because that loses accounts or notes (contracts/operations.md "Delivery pipeline").
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

interface GuardModule {
  findProtectedChanges(plan: unknown): { address: string; actions: string[] }[];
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
    expect(result.output).not.toContain('do-not-print');
  });

  // The release log is public.
  it('never prints values from the plan', () => {
    for (const allow of ['true', 'false']) {
      expect(run(replacing, allow).output).not.toContain('do-not-print');
    }
  });
});
