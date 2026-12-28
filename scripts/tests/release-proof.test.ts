// What must be true before a version may be released to production
// (docs/specs/014-production, contracts/release.md "check"). GitHub's answers are stand-ins.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  CHECKS_JOB,
  E2E_STEP,
  RELEASE_JOB,
  bundleKey,
  proveRelease,
  type Get,
  type Start,
} from '../release-proof.ts';

const VERSION = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);

const start: Start = {
  version: VERSION,
  actor: 'owner',
  triggeringActor: 'owner',
  owner: 'owner',
  ref: 'refs/heads/main',
  repository: 'owner/repo',
};

const OWNER_ONLY = 'Only the owner can release production, from main';
const NOT_ON_MAIN = 'That version is not on main';
const NO_FULL_RUN = 'That version has no full dev run. A fast release does not count';
const UNCHECKED = 'The dev run could not be checked, so the release stops';

type Job = { name: string; conclusion: string | null; run_attempt: number; steps: unknown[] };

const checks = (conclusion = 'success', attempt = 1): Job => ({
  name: conclusion === 'skipped' ? 'checks' : 'checks / checks',
  conclusion,
  run_attempt: attempt,
  steps: [],
});
const release = (e2e: string, attempt = 1): Job => ({
  name: 'release',
  conclusion: e2e === 'success' ? 'success' : 'failure',
  run_attempt: attempt,
  steps: [
    { name: 'Apply the saved plan', conclusion: 'success' },
    { name: 'End-to-end tests', conclusion: e2e },
  ],
});
const full = [checks(), release('success')];

interface World {
  compare?: unknown;
  runs?: { id: number; attempts: Job[][]; head_sha?: string; head_branch?: string }[];
  /** Paths that fail to be read. */
  broken?: RegExp;
}

function github({ compare = { status: 'ahead' }, runs = [], broken }: World) {
  const asked: string[] = [];
  const get: Get = async (path) => {
    asked.push(path);
    if (broken?.test(path)) throw new Error('do-not-print');
    if (path.includes('/compare/')) return compare;
    const jobs = /\/runs\/(\d+)\/attempts\/(\d+)\/jobs/.exec(path);
    if (jobs) {
      const list = runs.find((run) => run.id === Number(jobs[1]))!.attempts[Number(jobs[2]) - 1]!;
      return { total_count: list.length, jobs: list };
    }
    return {
      total_count: runs.length,
      workflow_runs: runs.map((run) => ({
        id: run.id,
        run_attempt: run.attempts.length,
        head_sha: run.head_sha ?? VERSION,
        head_branch: run.head_branch ?? 'main',
      })),
    };
  };
  return { get, asked };
}

const prove = (world: World, given: Partial<Start> = {}) =>
  proveRelease({ ...start, ...given }, github(world).get);

describe('who may start it', () => {
  it.each([
    ['another actor', { actor: 'someone' }],
    ['a re-run by another', { triggeringActor: 'someone' }],
    ['a branch', { ref: 'refs/heads/other' }],
    ['no owner named', { owner: '', actor: '', triggeringActor: '' }],
  ])('refuses %s before asking GitHub anything', async (_name, given) => {
    const world = github({ runs: [{ id: 7, attempts: [full] }] });
    await expect(proveRelease({ ...start, ...given }, world.get)).rejects.toThrow(OWNER_ONLY);
    expect(world.asked).toEqual([]);
  });
});

describe('the version', () => {
  it.each(['', 'main', 'latest', VERSION.slice(0, 7), `${VERSION}/..`, VERSION.toUpperCase()])(
    'refuses %j, which is not a full commit ID',
    async (version) => {
      await expect(prove({ runs: [{ id: 7, attempts: [full] }] }, { version })).rejects.toThrow(
        NOT_ON_MAIN,
      );
    },
  );

  it.each(['behind', 'diverged'])('refuses a commit that is %s of main', async (status) => {
    // "compare/<version>...main": main is "behind" or "diverged" when the commit is not in it.
    await expect(prove({ compare: { status } })).rejects.toThrow(NOT_ON_MAIN);
  });

  it('refuses a commit that GitHub does not know', async () => {
    await expect(prove({ compare: null })).rejects.toThrow(NOT_ON_MAIN);
  });

  it.each(['ahead', 'identical'])('accepts main %s of it', async (status) => {
    const world = { compare: { status }, runs: [{ id: 7, attempts: [full] }] };
    expect(await prove(world)).toEqual({ kind: 'tested', run: 7, attempt: 1 });
  });
});

describe('the dev run', () => {
  it.each([
    ['no run', []],
    ['a fast run', [{ id: 7, attempts: [[checks('skipped'), release('skipped')]] }]],
    ['a failed test', [{ id: 7, attempts: [[checks(), release('failure')]] }]],
    ['failed checks', [{ id: 7, attempts: [[checks('failure'), release('success')]] }]],
    ['a run still going', [{ id: 7, attempts: [[checks(), release(null as never)]] }]],
    ['no release job', [{ id: 7, attempts: [[checks()]] }]],
    ['a run of another commit', [{ id: 7, attempts: [full], head_sha: OTHER }]],
    ['a run on another branch', [{ id: 7, attempts: [full], head_branch: 'x' }]],
    [
      'the checks and the tests in different attempts only',
      [{ id: 7, attempts: [[checks(), release('failure')], [release('success', 2)]] }],
    ],
  ])('is not proven by %s', async (_name, runs) => {
    expect(await prove({ runs })).toEqual({ kind: 'untested' });
  });

  it('takes the attempt in which the tests ran, when part of a run was repeated', async () => {
    const attempts = [
      [checks(), release('failure')],
      [checks(), release('success', 2)],
    ];
    expect(await prove({ runs: [{ id: 7, attempts }] })).toEqual({
      kind: 'tested',
      run: 7,
      attempt: 2,
    });
  });

  // A job that was not repeated is listed again, with the attempt it really ran in. The
  // bundle carries that number.
  it('does not name an attempt in which the release job did not run', async () => {
    const attempts = [full, [checks('success', 2), release('success', 1)]];
    expect(await prove({ runs: [{ id: 7, attempts }] })).toEqual({
      kind: 'tested',
      run: 7,
      attempt: 1,
    });
  });

  it('takes the newest run that proves it', async () => {
    const runs = [
      { id: 7, attempts: [full] },
      { id: 9, attempts: [full] },
      { id: 11, attempts: [[checks('skipped'), release('skipped')]] },
    ];
    expect(await prove({ runs })).toEqual({ kind: 'tested', run: 9, attempt: 1 });
  });
});

describe('an answer that is missing or unclear', () => {
  const runs = [{ id: 7, attempts: [full] }];

  it.each([/compare/, /workflows/, /jobs/])('refuses when %s cannot be read', async (broken) => {
    const failure = prove({ runs, broken });
    await expect(failure).rejects.toThrow(UNCHECKED);
    await expect(failure).rejects.not.toThrow(/do-not-print/);
  });

  it.each([
    ['no status', /compare/, {}],
    ['no list of runs', /workflows/, { total_count: 0 }],
    ['more runs than were listed', /workflows/, { total_count: 2, workflow_runs: [] }],
    ['a run without a number', /workflows/, { total_count: 1, workflow_runs: [{}] }],
    ['no list of jobs', /jobs/, {}],
    ['more jobs than were listed', /jobs/, { total_count: 9, jobs: [] }],
    ['a job without its parts', /jobs/, { total_count: 1, jobs: [{ name: 'release' }] }],
  ])('refuses %s', async (_name, path, answer) => {
    const { get } = github({ runs });
    const unclear: Get = async (asked) => (path.test(asked) ? answer : get(asked));
    await expect(proveRelease(start, unclear)).rejects.toThrow(UNCHECKED);
  });
});

describe('where the bundle comes from', () => {
  const tested = { kind: 'tested', run: 7, attempt: 2 } as const;
  const untested = { kind: 'untested' } as const;

  it('is the tested bundle, named by its run and attempt', () => {
    expect(bundleKey(VERSION, tested, false)).toBe(`builds/tested/${VERSION}/7-2.tar.gz`);
  });

  it('is the released bundle when production has run the version', () => {
    for (const proof of [tested, untested]) {
      expect(bundleKey(VERSION, proof, true)).toBe(`builds/prod/${VERSION}.tar.gz`);
    }
  });

  it('refuses a version that has neither', () => {
    expect(() => bundleKey(VERSION, untested, false)).toThrow(NO_FULL_RUN);
  });
});

// The proof reads these names from GitHub, so a renamed job or step would refuse every version.
describe('the names it looks for in release.yml', () => {
  const workflow = (name: string) =>
    parse(readFileSync(new URL(`../../.github/workflows/${name}`, import.meta.url), 'utf8')) as {
      jobs: Record<string, { uses?: string; name?: string; steps?: { name?: string }[] }>;
    };

  it('are there', () => {
    const { jobs } = workflow('release.yml');
    expect(jobs.checks?.uses).toBe('./.github/workflows/checks.yml');
    expect(Object.keys(workflow('checks.yml').jobs)).toEqual(['checks']);
    expect(CHECKS_JOB).toBe('checks / checks');
    expect(jobs[RELEASE_JOB]?.name).toBeUndefined();
    expect(jobs[RELEASE_JOB]?.steps?.map((step) => step.name)).toContain(E2E_STEP);
  });
});

describe('the command', () => {
  const script = fileURLToPath(new URL('../release-proof.ts', import.meta.url));
  const run = (args: string[], env: Record<string, string> = {}) => {
    const result = spawnSync(process.execPath, [script, ...args], {
      env: { ...process.env, GITHUB_OUTPUT: '', ...env },
      encoding: 'utf8',
    });
    return { status: result.status, output: result.stdout + result.stderr };
  };

  it('prints where the bundle is', () => {
    expect(run(['bundle', VERSION, 'no', '7', '2']).output.trim()).toBe(
      `builds/tested/${VERSION}/7-2.tar.gz`,
    );
    expect(run(['bundle', VERSION, 'yes']).output.trim()).toBe(`builds/prod/${VERSION}.tar.gz`);
  });

  it('fails with the reason for a version that has no bundle', () => {
    const result = run(['bundle', VERSION, 'no', '', '']);
    expect(result.status).toBe(1);
    expect(result.output).toContain(NO_FULL_RUN);
  });

  it('refuses another person before it needs a token', () => {
    const result = run(['prove', VERSION], {
      GITHUB_ACTOR: 'someone',
      GITHUB_TRIGGERING_ACTOR: 'someone',
      GITHUB_REPOSITORY_OWNER: 'owner',
      GITHUB_REF: 'refs/heads/main',
      GITHUB_REPOSITORY: 'owner/repo',
    });
    expect(result.status).toBe(1);
    expect(result.output).toContain(OWNER_ONLY);
  });
});
