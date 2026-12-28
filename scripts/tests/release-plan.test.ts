// What production's release says about its plan in a public log, which versions may still
// run, and how the owner reads the saved plan (docs/specs/014-production, contracts/release.md).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  checkLevel,
  latestFiles,
  parseLevel,
  parseLive,
  publicSummary,
  showPlan,
  type ShowDeps,
} from '../release-plan.ts';

const VERSION = 'a'.repeat(40);
const LIVE_COMMIT = 'b'.repeat(40);
const live = { commit: LIVE_COMMIT, level: 2, run: 41, time: '2027-01-15T18:30:00Z' };

// Made-up values of each kind that must never be printed.
const PRIVATE = {
  id: 'E2EXAMPLE1234',
  address: 'd111111abcdef8.cloudfront.net',
  bucket: 'hs-ssom-prod-web-0123456789',
  account: '123456789012',
  email: 'someone@example.invalid',
};

const change = (address: string, actions: string[], extra: object = {}) => ({
  address,
  type: 'x',
  change: { actions, before: PRIVATE, after: { ...PRIVATE, id: 'other' } },
  ...extra,
});

const plan = {
  format_version: '1.2',
  variables: { alert_email: { value: PRIVATE.email } },
  resource_changes: [
    change('module.web.aws_cloudfront_distribution.web', ['update']),
    change('module.web.aws_s3_bucket.web', ['create']),
    change('module.api.aws_lambda_function.this', ['delete', 'create'], {
      action_reason: 'replace_because_cannot_update',
    }),
    change('module.data.aws_s3_bucket.files', ['no-op']),
    change('module.auth.aws_cognito_user_pool.this', ['no-op'], {
      previous_address: 'module.auth.aws_cognito_user_pool.old',
    }),
    change(`module.x.aws_thing.this["${PRIVATE.account}"]`, ['delete']),
  ],
  resource_drift: [change('module.drift.aws_thing.this', ['update'])],
  output_changes: { web_bucket: { actions: ['create'], after: PRIVATE.bucket } },
};

describe('the public summary', () => {
  const text = (given: unknown = plan, record: typeof live | undefined = live) =>
    publicSummary(given, { version: VERSION, run: '99', live: record }).join('\n');

  it('names the version, the one now live, and the command for the full plan', () => {
    const summary = text();
    expect(summary).toContain(`Version: ${VERSION}`);
    expect(summary).toContain(`Live now: ${LIVE_COMMIT}`);
    expect(summary.trimEnd().endsWith('npm run release:plan -- prod 99')).toBe(true);
  });

  it('says that nothing is live yet', () => {
    expect(publicSummary(plan, { version: VERSION, run: '99' })).toContain('Live now: none');
  });

  it('gives each change its address and action, and nothing else', () => {
    const summary = text();
    expect(summary).toMatch(/update +module\.web\.aws_cloudfront_distribution\.web$/m);
    expect(summary).toMatch(/create +module\.web\.aws_s3_bucket\.web$/m);
    expect(summary).toMatch(/replace +module\.api\.aws_lambda_function\.this$/m);
    expect(summary).toContain(
      'module.auth.aws_cognito_user_pool.old -> module.auth.aws_cognito_user_pool.this',
    );
    expect(summary).not.toContain('module.data.aws_s3_bucket.files');
    expect(summary).not.toMatch(/attributes|reason|forces/);
  });

  it('prints no ID, address, bucket name, account number, or email', () => {
    const summary = text();
    for (const value of Object.values(PRIVATE)) expect(summary).not.toContain(value);
    expect(summary).toContain('module.x.aws_thing.this["(hidden)"]');
  });

  it('says when nothing changes', () => {
    expect(text({ format_version: '1.2', resource_changes: [] })).toContain('No changes.');
  });

  it.each([{}, { format_version: '1.2' }, { ...plan, errored: true }])(
    'refuses a plan it does not fully understand (%#)',
    (given) => expect(() => text(given)).toThrow(/not a complete plan/),
  );

  it('refuses a version or run that is not one', () => {
    const given = { version: VERSION, run: '99' };
    expect(() => publicSummary(plan, { ...given, version: PRIVATE.address })).toThrow();
    expect(() => publicSummary(plan, { ...given, run: PRIVATE.bucket })).toThrow();
  });
});

describe('compatibility', () => {
  it('reads the level and the live record', () => {
    expect(parseLevel('{ "level": 3 }')).toBe(3);
    expect(parseLive(JSON.stringify(live))).toEqual(live);
  });

  it.each(['', 'x', '{}', '{ "level": 0 }', '{ "level": 1.5 }', '{ "level": "2" }'])(
    'refuses the level file %j',
    (text) => expect(() => parseLevel(text)).toThrow(/compatibility\.json/),
  );

  it.each(['', 'x', '{}', JSON.stringify({ ...live, commit: 'main' })])(
    'refuses the live record %j, so that nothing passes unchecked',
    (text) => expect(() => parseLive(text)).toThrow(/live\.json/),
  );

  it('refuses a version with a lower level than the live one', () => {
    expect(() => checkLevel(1, live)).toThrow(/^This version cannot run any more: /);
  });

  it.each([2, 3])('accepts level %i over live level 2', (level) => {
    expect(() => checkLevel(level, live)).not.toThrow();
  });

  it('accepts any level while nothing is live', () => {
    expect(() => checkLevel(1, undefined)).not.toThrow();
  });
});

const keys = [
  'plans/prod/99-1/release.tar.gz',
  'plans/prod/99-1/plan.txt',
  'plans/prod/99-1/apply.txt',
  'plans/prod/99-2/plan.txt',
  'plans/prod/99-10/release.tar.gz',
  'plans/prod/991-1/plan.txt',
];

describe('the saved files of a run', () => {
  it('takes each from the newest attempt that has it', () => {
    expect(latestFiles(keys, '99')).toEqual({
      'plan.txt': 'plans/prod/99-2/plan.txt',
      'apply.txt': 'plans/prod/99-1/apply.txt',
    });
  });

  it('compares attempts as numbers', () => {
    const more = [...keys, 'plans/prod/99-10/plan.txt'];
    expect(latestFiles(more, '99')['plan.txt']).toBe('plans/prod/99-10/plan.txt');
  });
});

describe('showing a saved plan to the owner', () => {
  const BUCKET = 'hs-ssom-tfstate-0123456789';
  function world(env: Record<string, string> = {}, listed: string[] = keys, failing?: string) {
    const commands: string[][] = [];
    const shown: string[] = [];
    const deps: ShowDeps = {
      env: { AWS_PROFILE: 'p', TF_STATE_BUCKET: BUCKET, ...env },
      aws(args) {
        commands.push(args);
        if (failing && args.includes(failing)) return { status: 1, stdout: '' };
        if (args.includes('list-objects-v2')) return { status: 0, stdout: JSON.stringify(listed) };
        return { status: 0, stdout: `text of ${args[2]!.replace(`s3://${BUCKET}/`, '')}` };
      },
      log: (line) => shown.push(line),
    };
    return { deps, commands, shown };
  }

  it('prints the plan and the apply output, and only reads', () => {
    const t = world();
    showPlan(t.deps, ['prod', '99']);
    expect(t.shown.join('\n')).toContain('text of plans/prod/99-2/plan.txt');
    expect(t.shown.join('\n')).toContain('text of plans/prod/99-1/apply.txt');
    for (const args of t.commands) {
      expect(args.slice(0, 2).join(' ')).toMatch(/^(s3api list-objects-v2|s3 cp)$/);
      if (args[0] === 's3') expect(args[3]).toBe('-');
    }
  });

  it('says when there is no apply output yet', () => {
    const t = world({}, ['plans/prod/99-1/plan.txt']);
    showPlan(t.deps, ['prod', '99']);
    expect(t.shown.join('\n')).toMatch(/no apply\.txt yet/);
  });

  it('fails when the run has no saved plan', () => {
    expect(() => showPlan(world({}, []).deps, ['prod', '99'])).toThrow(/No saved plan/);
  });

  it.each(['list-objects-v2', 'cp'])('fails without naming the bucket when %s fails', (step) => {
    const attempt = () => showPlan(world({}, keys, step).deps, ['prod', '99']);
    expect(attempt).toThrow();
    expect(attempt).not.toThrow(new RegExp(BUCKET));
  });

  // The full plan holds private values, and a workflow's log is public.
  it.each<[Record<string, string>]>([[{ CI: 'true' }], [{ GITHUB_ACTIONS: 'true' }]])(
    'never runs in CI (%j)',
    (env) => {
      const t = world(env);
      expect(() => showPlan(t.deps, ['prod', '99'])).toThrow(/never in CI/);
      expect(t.commands).toEqual([]);
    },
  );

  it.each<[Record<string, string>]>([
    [{ AWS_PROFILE: '' }],
    [{ TF_STATE_BUCKET: '' }],
    [{ TF_STATE_BUCKET: 'another' }],
  ])('needs the sign-in and the state bucket (%j)', (env) => {
    const t = world(env);
    expect(() => showPlan(t.deps, ['prod', '99'])).toThrow();
    expect(t.commands).toEqual([]);
  });

  it.each([[[]], [['dev', '99']], [['prod']], [['prod', '../x']], [['prod', '9', 'x']]])(
    'refuses %j',
    (args) => expect(() => showPlan(world().deps, args)).toThrow(/release:plan -- prod <run>/),
  );
});

describe('the command', () => {
  const script = fileURLToPath(new URL('../release-plan.ts', import.meta.url));
  const folder = mkdtempSync(join(tmpdir(), 'hs-release-plan-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const file = (name: string, value: unknown) => {
    const path = join(folder, name);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  const run = (args: string[], input = '') => {
    const result = spawnSync(process.execPath, [script, ...args], { input, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };

  it('compares the levels of two files', () => {
    const record = file('live.json', live);
    expect(run(['level', file('two.json', { level: 2 }), record]).status).toBe(0);
    expect(run(['level', file('one.json', { level: 1 }), 'none']).status).toBe(0);
    const lower = run(['level', file('one.json', { level: 1 }), record]);
    expect(lower.status).toBe(1);
    expect(lower.output).toContain('This version cannot run any more');
  });

  it('stops when the live record cannot be read, unless told there is none', () => {
    const level = file('one.json', { level: 1 });
    expect(run(['level', level, join(folder, 'missing.json')]).status).toBe(1);
  });

  it('writes the summary of a plan from standard input', () => {
    const result = run(['summary', VERSION, '99', 'none'], JSON.stringify(plan));
    expect(result.status).toBe(0);
    expect(result.output).toContain('Live now: none');
    for (const value of Object.values(PRIVATE)) expect(result.output).not.toContain(value);
  });

  it('never quotes input it cannot read', () => {
    const result = run(['summary', VERSION, '99', 'none'], `not json ${PRIVATE.account}`);
    expect(result.status).toBe(1);
    expect(result.output).not.toContain(PRIVATE.account);
  });
});
