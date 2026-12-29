// Checks production's site after a release, without signing in
// (docs/specs/014-production, contracts/release.md "Checks of the live site"). The release runs
// the checked-out version's copy, after it published the web files:
//
//   node scripts/live-check.ts prod
//
// What it expects of sign-up is what OpenTofu's "sign_up" output says, "open" or "closed"
// (docs/specs/015-open-sign-up, plan D5). Neither way makes an account or sends an email: while
// sign-up is open, the one sign-up request has a password that the service must refuse.
//
// The assigned address and the IDs are private and the log is public, so only the names of
// the checks and their results are printed, never an address or an error's text.
//
// Until the name is the site's address (domain_stage "attached", the first release), its
// record cannot exist yet: the same checks run at the assigned address, and those about the
// name are listed as "not yet" (decision 8).
import { runtimeConfigSchema, signUpSchema } from '@hs-ssom/shared';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { Outputs } from './publish-web.ts';

const NAME = 'https://app.hs-ssom.org';
const RETRY_EVERY = 15_000;
const GIVE_UP_AFTER = 5 * 60_000;

export type Fetch = (
  url: string,
  init: {
    method: string;
    redirect: 'manual';
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface Deps {
  fetch: Fetch;
  now(): number;
  sleep(ms: number): Promise<unknown>;
  log(line: string): void;
}

/** "retry" is a failure that may still pass; "no" is final: trying again could not help, or would do harm. */
type Result = 'ok' | 'retry' | 'no';

interface Check {
  what: string;
  run(): Promise<Result>;
}

function read(outputs: Outputs, name: string): string {
  const value = outputs[name]?.value;
  if (typeof value !== 'string' || value === '') {
    throw new Error(`OpenTofu's outputs have no "${name}".`);
  }
  return value;
}

export async function checkLiveSite(outputs: Outputs, deps: Deps): Promise<boolean> {
  const site = read(outputs, 'site_url');
  const assigned = read(outputs, 'assigned_url');
  const domain = read(outputs, 'domain_url');
  const clientId = read(outputs, 'client_id');
  const region = read(outputs, 'region');
  const setting = signUpSchema.safeParse(read(outputs, 'sign_up'));
  if (!setting.success) throw new Error('OpenTofu\'s "sign_up" output is not "open" or "closed".');
  const open = setting.data === 'open';
  if (domain !== NAME || assigned === NAME || (site !== NAME && site !== assigned)) {
    throw new Error("OpenTofu's outputs do not give production's addresses.");
  }
  const named = site === NAME;

  const request = (url: string, method = 'GET', headers?: Record<string, string>, body?: string) =>
    deps.fetch(url, {
      method,
      redirect: 'manual',
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });
  const passIf = (passed: boolean): Result => (passed ? 'ok' : 'retry');

  /** Follows redirects by hand, so that where they end can be compared. */
  async function endsAt(from: string, to: string): Promise<Result> {
    let url = from;
    for (let hop = 0; hop < 5; hop += 1) {
      const response = await request(url);
      const location = response.headers.get('location');
      if (response.status < 300 || response.status >= 400 || !location) {
        return passIf(response.status === 200 && url === to);
      }
      url = new URL(location, url).href;
    }
    return 'retry';
  }

  const atSite = (base: string): Check[] => [
    {
      what: 'home page',
      async run() {
        const response = await request(`${base}/`);
        return passIf(response.status === 200 && (await response.text()).includes('id="root"'));
      },
    },
    {
      what: 'HTTP redirects to HTTPS',
      run: () => endsAt(`${base.replace('https:', 'http:')}/privacy`, `${base}/privacy`),
    },
    {
      what: 'API refuses a request without a token',
      async run() {
        return passIf((await request(`${base}/api/me`)).status === 401);
      },
    },
    {
      what: `config.json is valid and sign-up is ${setting.data}`,
      async run() {
        const response = await request(`${base}/config.json`);
        if (response.status !== 200) return 'retry';
        const config = runtimeConfigSchema.safeParse(JSON.parse(await response.text()));
        return passIf(config.success && config.data.signUp === setting.data);
      },
    },
  ];
  const leadsToName: Check = {
    what: 'assigned address leads to the name',
    run: () => endsAt(`${assigned}/privacy?check=1`, `${NAME}/privacy?check=1`),
  };
  // Closed, the service refuses any sign-up. Open, it refuses one whose password is shorter than
  // its 12 characters, so no account can be made. A pool that is still closed would answer the
  // other way, and fails.
  const refusal = open ? 'InvalidPasswordException' : 'NotAuthorizedException';
  const signUp: Check = {
    what: open ? 'sign-up is open, and refuses a short password' : 'sign-up is refused',
    async run() {
      const address = `live-check-${randomUUID()}@example.invalid`;
      const response = await request(
        `https://cognito-idp.${region}.amazonaws.com/`,
        'POST',
        {
          'content-type': 'application/x-amz-json-1.1',
          'x-amz-target': 'AWSCognitoIdentityProviderService.SignUp',
        },
        JSON.stringify({
          ClientId: clientId,
          Username: address,
          // Open: 9 characters, which is too short.
          Password: open ? `Aa1!${randomUUID().slice(0, 5)}` : `Aa1!${randomUUID()}`,
          UserAttributes: [{ Name: 'email', Value: address }],
        }),
      );
      // Accepted: an account now exists, and another try would make one more.
      if (response.status === 200) return 'no';
      const { __type: type } = JSON.parse(await response.text()) as { __type?: unknown };
      return passIf(String(type).endsWith(refusal));
    },
  };

  const checks = named
    ? [...atSite(NAME), leadsToName, signUp]
    : [
        ...atSite(assigned).map((check) => ({
          ...check,
          what: `${check.what} (assigned address)`,
        })),
        signUp,
      ];

  const results = new Map<Check, Result>();
  const deadline = deps.now() + GIVE_UP_AFTER;
  for (;;) {
    for (const check of checks) {
      if (results.get(check) === 'ok' || results.get(check) === 'no') continue;
      // A request's error names its host, so it is only counted.
      results.set(check, await check.run().catch((): Result => 'retry'));
    }
    const open = [...results.values()].includes('retry');
    if (!open || deps.now() + RETRY_EVERY > deadline) break;
    await deps.sleep(RETRY_EVERY);
  }

  for (const check of checks) {
    deps.log(`${check.what}: ${results.get(check) === 'ok' ? 'ok' : 'FAILED'}`);
  }
  if (!named) {
    for (const { what } of [...atSite(NAME), leadsToName]) deps.log(`${what}: not yet`);
  }
  return [...results.values()].every((result) => result === 'ok');
}

async function main(args: string[]): Promise<number> {
  if (args.length !== 1 || args[0] !== 'prod') {
    console.error('Usage: node scripts/live-check.ts prod');
    return 1;
  }
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const tofu = spawnSync('tofu', ['-chdir=infra/envs/prod', 'output', '-json'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (tofu.status !== 0) {
    console.error('Could not read the OpenTofu outputs.');
    return 1;
  }
  try {
    const passed = await checkLiveSite(JSON.parse(tofu.stdout) as Outputs, {
      fetch,
      now: () => Date.now(),
      sleep: (ms) => wait(ms),
      log: (line) => console.log(line),
    });
    return passed ? 0 : 1;
  } catch {
    // Another error's message can quote a value.
    console.error('The live site could not be checked.');
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
