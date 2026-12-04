// The probe's "landing" check (plan.md "Observability"): the home page loads, and the
// notes API refuses a request without a token. No request leaves this computer.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLogger, type Logger } from '../../src/lib/logger.ts';
import { createMetrics, type Metrics, type ProbeCheck } from '../../src/lib/metrics.ts';

interface Check {
  name: ProbeCheck;
  requests: { url: string; passes(response: Response): boolean }[];
}

interface ProbeModule {
  REQUEST_TIMEOUT_MS: number;
  landingCheck(settings: { siteUrl: string }): Check;
  authPagesCheck(settings: { authDomain: string; clientId: string; redirectUri: string }): Check;
  createProbeHandler(options: {
    checks: Check[];
    metrics: Metrics;
    fetch?: typeof fetch;
    timeoutMs?: number;
    loggerFor?: (correlationId: string) => Logger;
  }): (event: unknown, context: { awsRequestId: string }) => Promise<void>;
  handler(event: unknown, context: { awsRequestId: string }): Promise<void>;
}

const load = async () => {
  // A variable keeps the typecheck passing until T092 adds "landingCheck".
  const modulePath = '../../src/jobs/probe/handler.ts';
  return (await import(/* @vite-ignore */ modulePath)) as ProbeModule;
};

const SITE = 'https://site.example';
const auth = {
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  clientId: 'example-client',
  redirectUri: `${SITE}/auth/callback`,
};

type Reply = (url: URL, signal: AbortSignal) => Promise<Response>;

function answer(status: number, url: URL): Response {
  const response = new Response('body', { status });
  Object.defineProperty(response, 'url', { value: url.href });
  return response;
}

/** What a healthy site answers: the API refuses a request that has no token. */
const healthy: Reply = async (url) => answer(url.pathname === '/api/notes' ? 401 : 200, url);

/** Never answers, and gives up only when told to. */
const hangs: Reply = (_url, signal) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });

async function run(options: { reply?: Reply; timeoutMs?: number; withAuthPages?: boolean } = {}) {
  const probe = await load();
  const lines: string[] = [];
  const requests: { url: URL; init: RequestInit }[] = [];
  const fetchFn = vi.fn<typeof fetch>(async (input, init = {}) => {
    const url = new URL(String(input));
    requests.push({ url, init });
    return (options.reply ?? healthy)(url, init.signal as AbortSignal);
  });
  const handler = probe.createProbeHandler({
    checks: [
      probe.landingCheck({ siteUrl: SITE }),
      ...(options.withAuthPages ? [probe.authPagesCheck(auth)] : []),
    ],
    metrics: createMetrics({ environment: 'test', write: (line) => lines.push(line) }),
    fetch: fetchFn,
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'probe', correlationId, write: (line) => lines.push(line) }),
  });

  return {
    start: () => handler({}, { awsRequestId: 'run-1' }),
    requests,
    reported: () => reportedIn(lines),
    output: () => lines.join(''),
  };
}

/** Each reported metric as [check, value]. */
const reportedIn = (lines: string[]) =>
  lines
    .join('')
    .split('\n')
    .filter((line) => line.includes('"ProbeFailure"'))
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .map((entry) => [entry.Check, entry.ProbeFailure])
    .sort();

describe('the landing check', () => {
  it('asks for the home page and the notes list, with no token', async () => {
    const t = await run();
    await t.start();
    expect(t.requests.map((r) => r.url.href).sort()).toEqual([`${SITE}/`, `${SITE}/api/notes`]);
    for (const { init } of t.requests) {
      expect(init.method ?? 'GET').toBe('GET');
      expect(init.headers).toBeUndefined();
    }
  });

  it('reports 0 when the page loads and the API answers 401', async () => {
    const t = await run();
    await t.start();
    expect(t.reported()).toEqual([['landing', 0]]);
  });

  it.each([204, 403, 404, 500, 503])('reports 1 when the home page answers %i', async (status) => {
    const t = await run({
      reply: async (url, signal) =>
        url.pathname === '/' ? new Response(null, { status }) : healthy(url, signal),
    });
    await t.start();
    expect(t.reported()).toEqual([['landing', 1]]);
  });

  // 200 would mean the API served notes to someone who is not signed in. 403 or 5xx would
  // mean the site no longer reaches the API properly.
  it.each([200, 403, 404, 500, 502])('reports 1 when the API answers %i', async (status) => {
    const t = await run({
      reply: async (url) => answer(url.pathname === '/api/notes' ? status : 200, url),
    });
    await t.start();
    expect(t.reported()).toEqual([['landing', 1]]);
  });

  it('reports 1 when the network fails', async () => {
    const t = await run({
      reply: async () => {
        throw new TypeError('fetch failed');
      },
    });
    await t.start();
    expect(t.reported()).toEqual([['landing', 1]]);
  });

  it.each(['/', '/api/notes'])('reports 1 when %s is too slow', async (path) => {
    const t = await run({
      reply: (url, signal) => (url.pathname === path ? hangs(url, signal) : healthy(url, signal)),
      timeoutMs: 30,
    });
    await t.start();
    expect(t.reported()).toEqual([['landing', 1]]);
  });

  it('logs the outcome without the site address', async () => {
    const t = await run({ reply: async (url) => answer(503, url) });
    await t.start();
    expect(t.output()).toContain('"check":"landing"');
    expect(t.output()).not.toContain('site.example');
  });
});

describe('both checks together', () => {
  it('sends all four requests at once and reports both, even when all hang', async () => {
    const t = await run({ reply: hangs, timeoutMs: 200, withAuthPages: true });
    const running = t.start();
    await vi.waitFor(() => expect(t.requests).toHaveLength(4), { timeout: 100 });
    await running;
    expect(t.reported()).toEqual([
      ['auth-pages', 1],
      ['landing', 1],
    ]);
  });

  it("limits each request to less than the function's own time limit", async () => {
    const terraform = readFileSync(
      new URL('../../../../infra/modules/monitoring/probe.tf', import.meta.url),
      'utf8',
    );
    const seconds = Number(/^\s*timeout\s*=\s*(\d+)/m.exec(terraform)?.[1]);
    expect((await load()).REQUEST_TIMEOUT_MS).toBeLessThan(seconds * 1000);
  });
});

describe('the deployed entry point', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('runs both checks with the addresses from its settings', async () => {
    vi.stubEnv('AUTH_DOMAIN', auth.authDomain);
    vi.stubEnv('CLIENT_ID', auth.clientId);
    vi.stubEnv('REDIRECT_URI', auth.redirectUri);
    vi.stubEnv('SITE_URL', SITE);
    vi.stubEnv('ENVIRONMENT', 'test');
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        const url = new URL(String(input));
        asked.push(url.origin + url.pathname);
        return healthy(url, new AbortController().signal);
      }),
    );
    const lines: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      lines.push(String(chunk));
      return true;
    });

    await (await load()).handler({}, { awsRequestId: 'run-1' });

    expect(asked.sort()).toEqual([
      `${auth.authDomain}/forgotPassword`,
      `${auth.authDomain}/login`,
      `${SITE}/`,
      `${SITE}/api/notes`,
    ]);
    expect(reportedIn(lines)).toEqual([
      ['auth-pages', 0],
      ['landing', 0],
    ]);
  });
});
