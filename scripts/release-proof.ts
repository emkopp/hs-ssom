// What must be true before a version may be released to production
// (docs/specs/014-production, contracts/release.md "check"). The production release runs it from
// the newest main:
//
//   node scripts/release-proof.ts prove <commit>
//   node scripts/release-proof.ts bundle <commit> <yes|no> [run] [attempt]
//
// "prove" asks GitHub who started the run, whether the commit is on main, and whether dev
// ran the checks and the end-to-end tests for it in one attempt. It gives that run and
// attempt, which name the tested bundle. "bundle" says which file to release, once the plan
// job knows whether production has run the version before. Anything unclear refuses.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The names in release.yml that the proof reads. A job of a called workflow is "caller / job". */
export const CHECKS_JOB = 'checks / checks';
export const RELEASE_JOB = 'release';
export const E2E_STEP = 'End-to-end tests';

const OWNER_ONLY = 'Only the owner can release production, from main';
const NOT_ON_MAIN = 'That version is not on main';
const NO_FULL_RUN = 'That version has no full dev run. A fast release does not count';
const UNCHECKED = 'The dev run could not be checked, so the release stops';

export class Refusal extends Error {}

export interface Start {
  version: string;
  actor: string;
  triggeringActor: string;
  owner: string;
  ref: string;
  repository: string;
}

/** Reads one path of GitHub's API. Null means "not found"; any other failure throws. */
export type Get = (path: string) => Promise<unknown>;

export type Proof = { kind: 'tested'; run: number; attempt: number } | { kind: 'untested' };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const unclear = () => new Refusal(UNCHECKED);

/** A list that GitHub gave whole. A part of one could leave out what decides. */
function whole(answer: unknown, name: string): Record<string, unknown>[] {
  if (!isObject(answer)) throw unclear();
  const list = answer[name];
  if (!Array.isArray(list) || !list.every(isObject)) throw unclear();
  if (typeof answer.total_count !== 'number' || answer.total_count > list.length) throw unclear();
  return list;
}

/** Whether, in this one attempt, the checks and the end-to-end tests succeeded. */
function proves(jobs: Record<string, unknown>[], attempt: number): boolean {
  const read = jobs.map((job) => {
    const { name, conclusion, run_attempt: ran, steps } = job;
    if (typeof name !== 'string' || typeof ran !== 'number' || !Array.isArray(steps)) {
      throw unclear();
    }
    return { name, conclusion, ran, steps: steps.filter(isObject) };
  });
  const checked = read.some((job) => job.name === CHECKS_JOB && job.conclusion === 'success');
  // The bundle is named after the attempt in which the release job really ran.
  const tested = read.some(
    (job) =>
      job.name === RELEASE_JOB &&
      job.ran === attempt &&
      job.steps.some((step) => step.name === E2E_STEP && step.conclusion === 'success'),
  );
  return checked && tested;
}

export async function proveRelease(start: Start, get: Get): Promise<Proof> {
  const { version, actor, triggeringActor, owner, ref, repository } = start;
  if (!owner || actor !== owner || triggeringActor !== owner || ref !== 'refs/heads/main') {
    throw new Refusal(OWNER_ONLY);
  }
  if (!/^[0-9a-f]{40}$/.test(version)) throw new Refusal(NOT_ON_MAIN);

  // GitHub's own message is not shown: it can name what the request named.
  const ask = async (path: string) => {
    try {
      return await get(`/repos/${repository}${path}`);
    } catch {
      throw unclear();
    }
  };

  // How main stands against the commit: "ahead" or "identical" means main holds it.
  const compared = await ask(`/compare/${version}...main?per_page=1`);
  if (compared === null) throw new Refusal(NOT_ON_MAIN);
  const status = isObject(compared) ? compared.status : undefined;
  if (status === 'behind' || status === 'diverged') throw new Refusal(NOT_ON_MAIN);
  if (status !== 'ahead' && status !== 'identical') throw unclear();

  const runs = whole(
    await ask(`/actions/workflows/release.yml/runs?head_sha=${version}&branch=main&per_page=100`),
    'workflow_runs',
  ).map((run) => {
    const { id, run_attempt: attempts, head_sha: sha, head_branch: branch } = run;
    if (typeof id !== 'number' || typeof attempts !== 'number') throw unclear();
    return { id, attempts, sha, branch };
  });

  // Newest first: its bundle is the one that expires last.
  for (const run of runs.sort((a, b) => b.id - a.id)) {
    if (run.sha !== version || run.branch !== 'main') continue;
    for (let attempt = run.attempts; attempt >= 1; attempt -= 1) {
      const jobs = whole(
        await ask(`/actions/runs/${run.id}/attempts/${attempt}/jobs?per_page=100`),
        'jobs',
      );
      if (proves(jobs, attempt)) return { kind: 'tested', run: run.id, attempt };
    }
  }
  return { kind: 'untested' };
}

/** The file in the state bucket to release. A version that production has run needs no record. */
export function bundleKey(version: string, proof: Proof, released: boolean): string {
  if (released) return `builds/prod/${version}.tar.gz`;
  if (proof.kind !== 'tested') throw new Refusal(NO_FULL_RUN);
  return `builds/tested/${version}/${proof.run}-${proof.attempt}.tar.gz`;
}

const USAGE =
  'Usage: node scripts/release-proof.ts prove <commit> | bundle <commit> <yes|no> [run] [attempt]';

function githubReader(env: NodeJS.ProcessEnv): Get {
  return async (path) => {
    const token = env.GH_TOKEN || env.GITHUB_TOKEN;
    if (!token) throw new Error('no token');
    const response = await fetch(`${env.GITHUB_API_URL || 'https://api.github.com'}${path}`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`status ${response.status}`);
    return response.json();
  };
}

async function main(args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  const [command, version = '', ...rest] = args;
  if (command === 'bundle' && (rest[0] === 'yes' || rest[0] === 'no')) {
    const [released, run, attempt] = rest;
    if (!/^[0-9a-f]{40}$/.test(version)) throw new Refusal(NOT_ON_MAIN);
    const proof: Proof =
      /^\d+$/.test(run ?? '') && /^\d+$/.test(attempt ?? '')
        ? { kind: 'tested', run: Number(run), attempt: Number(attempt) }
        : { kind: 'untested' };
    console.log(bundleKey(version, proof, released === 'yes'));
    return;
  }
  if (command !== 'prove' || rest.length > 0) throw new Refusal(USAGE);

  const proof = await proveRelease(
    {
      version,
      actor: env.GITHUB_ACTOR ?? '',
      triggeringActor: env.GITHUB_TRIGGERING_ACTOR ?? '',
      owner: env.GITHUB_REPOSITORY_OWNER ?? '',
      ref: env.GITHUB_REF ?? '',
      repository: env.GITHUB_REPOSITORY ?? '',
    },
    githubReader(env),
  );
  const tested = proof.kind === 'tested' ? proof : undefined;
  console.log(
    tested
      ? `Dev ran the checks and the end-to-end tests: run ${tested.run}, attempt ${tested.attempt}.`
      : `${NO_FULL_RUN}. The release goes on only if production has run this version before.`,
  );
  if (env.GITHUB_OUTPUT) {
    appendFileSync(
      env.GITHUB_OUTPUT,
      `run=${tested?.run ?? ''}\nattempt=${tested?.attempt ?? ''}\n`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2), process.env);
  } catch (error) {
    console.error(error instanceof Refusal ? error.message : UNCHECKED);
    process.exitCode = 1;
  }
}
