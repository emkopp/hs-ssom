// The checks of production's site after a release, without signing in
// (docs/specs/014-production, contracts/release.md "Checks of the live site"). The site and
// Cognito are stand-ins.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkLiveSite, type Fetch } from '../live-check.ts';

const NAME = 'https://app.hs-ssom.org';
const ASSIGNED = 'https://d111111abcdef8.cloudfront.net';
const ASSIGNED_HOST = 'd111111abcdef8';

const outputs = (stage: 'attached' | 'main') => ({
  region: { value: 'us-east-2' },
  client_id: { value: 'example-client' },
  site_url: { value: stage === 'main' ? NAME : ASSIGNED },
  assigned_url: { value: ASSIGNED },
  domain_url: { value: NAME },
  sign_up: { value: 'closed' },
});

const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_Example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'closed',
  environment: 'prod',
};

interface Answer {
  status: number;
  location?: string;
  body?: string;
}

/** The finished site, with any answer replaced by "broken", keyed by method and URL. */
function site(stage: 'attached' | 'main', broken: (url: string) => Answer | undefined) {
  const asked: { url: string; method: string; body?: string }[] = [];
  const main = stage === 'main' ? NAME : ASSIGNED;
  const normal = (url: string): Answer => {
    const { protocol, origin, pathname, search } = new URL(url);
    if (url.startsWith('https://cognito-idp.')) {
      return { status: 400, body: JSON.stringify({ __type: 'NotAuthorizedException' }) };
    }
    if (protocol === 'http:') return { status: 301, location: url.replace('http:', 'https:') };
    if (origin !== main && stage === 'main') {
      return { status: 302, location: `${main}${pathname}${search}` };
    }
    if (pathname === '/api/me') return { status: 401 };
    if (pathname === '/config.json') return { status: 200, body: JSON.stringify(config) };
    return { status: 200, body: '<div id="root"></div>' };
  };
  const fetch: Fetch = async (url, init) => {
    asked.push({ url, method: init.method, body: init.body });
    const answer = broken(url) ?? normal(url);
    return {
      status: answer.status,
      headers: {
        get: (name) => (name.toLowerCase() === 'location' ? (answer.location ?? null) : null),
      },
      text: async () => answer.body ?? '',
    };
  };
  return { fetch, asked };
}

async function run(
  stage: 'attached' | 'main',
  broken: (url: string) => Answer | undefined = () => undefined,
  given: Record<string, { value: unknown }> = outputs(stage),
) {
  const lines: string[] = [];
  let time = 0;
  const world = site(stage, broken);
  const passed = await checkLiveSite(given, {
    fetch: world.fetch,
    now: () => time,
    sleep: async (ms) => {
      time += ms;
    },
    log: (line) => lines.push(line),
  });
  return { passed, lines, asked: world.asked, waited: time, text: lines.join('\n') };
}

describe('the finished site', () => {
  it('passes every check', async () => {
    const result = await run('main');
    expect(result.passed).toBe(true);
    expect(result.lines).toHaveLength(6);
    expect(result.lines.every((line) => line.endsWith(': ok'))).toBe(true);
    expect(result.waited).toBe(0);
  });

  it.each<[string, RegExp, (url: string) => Answer | undefined]>([
    [
      'the home page',
      /home page/,
      (url) => (url === `${NAME}/` ? { status: 403, body: 'no' } : undefined),
    ],
    [
      'a page that is not the app',
      /home page/,
      (url) => (url === `${NAME}/` ? { status: 200, body: 'Coming Soon' } : undefined),
    ],
    [
      'HTTP that is not redirected',
      /HTTP/,
      (url) => (url.startsWith('http:') ? { status: 200 } : undefined),
    ],
    [
      'the assigned address not leading to the name',
      /assigned address/,
      (url) => (url.startsWith(ASSIGNED) ? { status: 200 } : undefined),
    ],
    [
      'a redirect that loses the query',
      /assigned address/,
      (url) =>
        url.startsWith(ASSIGNED) ? { status: 302, location: `${NAME}/privacy` } : undefined,
    ],
    [
      'an API that answers without a token',
      /token/,
      (url) => (url.endsWith('/api/me') ? { status: 200 } : undefined),
    ],
    [
      'open sign-up in config.json',
      /config\.json/,
      (url) =>
        url.endsWith('/config.json')
          ? { status: 200, body: JSON.stringify({ ...config, signUp: 'open' }) }
          : undefined,
    ],
    [
      'a config.json that is not valid',
      /config\.json/,
      (url) => (url.endsWith('/config.json') ? { status: 200, body: '{}' } : undefined),
    ],
    [
      'a sign-up that is accepted',
      /sign-up is refused/,
      (url) => (url.includes('cognito-idp') ? { status: 200, body: '{}' } : undefined),
    ],
    [
      'a sign-up that fails for another reason',
      /sign-up is refused/,
      (url) =>
        url.includes('cognito-idp')
          ? { status: 400, body: JSON.stringify({ __type: 'ResourceNotFoundException' }) }
          : undefined,
    ],
  ])('fails for %s', async (_name, row, broken) => {
    const result = await run('main', broken);
    expect(result.passed).toBe(false);
    const failed = result.lines.filter((line) => line.endsWith(': FAILED'));
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatch(row);
    expect(result.text).not.toContain(ASSIGNED_HOST);
  });

  it('keeps trying for about five minutes', async () => {
    const result = await run('main', (url) =>
      url.endsWith('/api/me') ? { status: 503 } : undefined,
    );
    expect(result.waited).toBeGreaterThanOrEqual(4.5 * 60_000);
    expect(result.waited).toBeLessThanOrEqual(5 * 60_000);
  });

  it('passes what works on a later try', async () => {
    let tries = 0;
    const result = await run('main', (url) =>
      url.endsWith('/api/me') && (tries += 1) < 3 ? { status: 503 } : undefined,
    );
    expect(result.passed).toBe(true);
  });

  it('treats a request that cannot be made as a failure, without saying why', async () => {
    const result = await run('main', (url) => {
      if (url.startsWith(ASSIGNED)) throw new Error(`getaddrinfo ${ASSIGNED_HOST}`);
      return undefined;
    });
    expect(result.passed).toBe(false);
    expect(result.text).not.toContain(ASSIGNED_HOST);
  });

  it('signs up with a made-up address at .invalid', async () => {
    const { asked } = await run('main');
    const signUp = asked.filter((request) => request.url.includes('cognito-idp'));
    expect(signUp).toHaveLength(1);
    expect(signUp[0]!.method).toBe('POST');
    const body = JSON.parse(signUp[0]!.body!) as { Username: string; ClientId: string };
    expect(body.ClientId).toBe('example-client');
    expect(body.Username).toMatch(/@[a-z.-]+\.invalid$/);
  });

  // Each further try could make another account.
  it('does not try again once a sign-up was accepted', async () => {
    const { asked } = await run('main', (url) =>
      url.includes('cognito-idp') ? { status: 200, body: '{}' } : undefined,
    );
    expect(asked.filter((request) => request.url.includes('cognito-idp'))).toHaveLength(1);
  });
});

describe('the first release, while the stage is "attached"', () => {
  it('checks the assigned address and lists the name as not yet', async () => {
    // The name has no record yet, so nothing may ask for it.
    const result = await run('attached', (url) => {
      if (url.includes('app.hs-ssom.org')) throw new Error('no such name');
      return undefined;
    });
    expect(result.passed).toBe(true);
    expect(result.lines.filter((line) => line.endsWith(': not yet'))).toHaveLength(5);
    expect(result.lines.filter((line) => line.endsWith(': ok'))).toHaveLength(5);
    expect(result.asked.some((request) => request.url.includes('app.hs-ssom.org'))).toBe(false);
    expect(result.text).not.toContain(ASSIGNED_HOST);
  });

  it('still fails when the assigned address is broken', async () => {
    const result = await run('attached', (url) =>
      url.endsWith('/api/me') ? { status: 200 } : undefined,
    );
    expect(result.passed).toBe(false);
  });

  // "not yet" must not be a way past the checks of the finished site.
  it.each([
    ['the name is the main address', 'main'],
    ['the stage is "attached"', 'attached'],
  ] as const)('lists "not yet" only when %s is attached', async (_name, stage) => {
    const result = await run(stage);
    expect(result.text.includes('not yet')).toBe(stage === 'attached');
  });
});

// docs/specs/015-open-sign-up, plan D5 and SC-007: while sign-up is open, the checks must make no
// account and send no email.
describe('the finished site, with sign-up open', () => {
  const given = { ...outputs('main'), sign_up: { value: 'open' } };
  const openConfig = { status: 200, body: JSON.stringify({ ...config, signUp: 'open' }) };
  const refusal = (type: string) => ({ status: 400, body: JSON.stringify({ __type: type }) });
  /** The open site, with any answer replaced. */
  const open =
    (broken: (url: string) => Answer | undefined = () => undefined) =>
    (url: string): Answer | undefined =>
      broken(url) ??
      (url.endsWith('/config.json')
        ? openConfig
        : url.includes('cognito-idp')
          ? refusal('InvalidPasswordException')
          : undefined);
  const signUps = (asked: { url: string; body?: string }[]) =>
    asked.filter((request) => request.url.includes('cognito-idp'));

  it('passes every check', async () => {
    const result = await run('main', open(), given);
    expect(result.passed).toBe(true);
    expect(result.lines).toHaveLength(6);
    expect(result.lines.every((line) => line.endsWith(': ok'))).toBe(true);
    expect(result.lines).toContain('config.json is valid and sign-up is open: ok');
  });

  it('asks for one sign-up only, with a password too short to make an account', async () => {
    const terraform = readFileSync(
      new URL('../../infra/modules/auth/main.tf', import.meta.url),
      'utf8',
    );
    const shortest = Number(/minimum_length\s*=\s*(\d+)/.exec(terraform)![1]);
    expect(shortest).toBe(12);
    const { asked } = await run('main', open(), given);
    expect(signUps(asked)).toHaveLength(1);
    const body = JSON.parse(signUps(asked)[0]!.body!) as { Username: string; Password: string };
    expect(body.Password).toHaveLength(9);
    expect(body.Password.length).toBeLessThan(shortest);
    expect(body.Username).toMatch(/@[a-z.-]+\.invalid$/);
  });

  it.each<[string, RegExp, (url: string) => Answer | undefined]>([
    [
      'a sign-up pool that is still closed',
      /short password/,
      (url) => (url.includes('cognito-idp') ? refusal('NotAuthorizedException') : undefined),
    ],
    [
      'a sign-up that is accepted',
      /short password/,
      (url) => (url.includes('cognito-idp') ? { status: 200, body: '{}' } : undefined),
    ],
    [
      'a sign-up that fails for another reason',
      /short password/,
      (url) => (url.includes('cognito-idp') ? refusal('ResourceNotFoundException') : undefined),
    ],
    [
      'a config.json that says closed',
      /config\.json/,
      (url) =>
        url.endsWith('/config.json') ? { status: 200, body: JSON.stringify(config) } : undefined,
    ],
  ])('fails for %s', async (_name, row, broken) => {
    const result = await run('main', open(broken), given);
    expect(result.passed).toBe(false);
    const failed = result.lines.filter((line) => line.endsWith(': FAILED'));
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatch(row);
  });

  it('does not try again once a sign-up was accepted', async () => {
    const { asked } = await run(
      'main',
      open((url) => (url.includes('cognito-idp') ? { status: 200, body: '{}' } : undefined)),
      given,
    );
    expect(signUps(asked)).toHaveLength(1);
  });
});

describe('outputs that are not those of production', () => {
  it.each(['site_url', 'assigned_url', 'domain_url', 'client_id', 'region', 'sign_up'] as const)(
    'fails without %s, asking nothing',
    async (name) => {
      const given: Record<string, { value: unknown }> = { ...outputs('main') };
      delete given[name];
      await expect(run('main', undefined, given)).rejects.toThrow(/outputs/);
    },
  );

  it.each(['invited', '', 'OPEN'])('refuses a sign_up of %j, asking nothing', async (value) => {
    const asked: string[] = [];
    await expect(
      checkLiveSite(
        { ...outputs('main'), sign_up: { value } },
        {
          fetch: async (url) => {
            asked.push(url);
            throw new Error('Nothing is to be asked.');
          },
          now: () => 0,
          sleep: async () => {},
          log: () => {},
        },
      ),
    ).rejects.toThrow(/sign_up/);
    expect(asked).toEqual([]);
  });

  it.each([
    ['another name', { domain_url: { value: 'https://dev.hs-ssom.org' } }],
    ['a third main address', { site_url: { value: 'https://example.org' } }],
  ])('refuses %s', async (_name, other) => {
    await expect(run('main', undefined, { ...outputs('main'), ...other })).rejects.toThrow(
      /outputs/,
    );
  });
});
