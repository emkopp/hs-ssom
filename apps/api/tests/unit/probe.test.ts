// The probe: a small job that runs every 5 minutes and checks that public pages load
// (research.md R9). Alarms read its "ProbeFailure" metric, so every run must report 1 or
// 0 for every check, whatever goes wrong. No request leaves this computer.
import { describe, expect, it, vi } from 'vitest';
import { createLogger, type Logger } from '../../src/lib/logger.ts';
import { createMetrics, type Metrics, type ProbeCheck } from '../../src/lib/metrics.ts';

interface Check {
  name: ProbeCheck;
  requests: { url: string; passes(response: Response): boolean }[];
}

interface ProbeModule {
  REQUEST_TIMEOUT_MS: number;
  authPagesCheck(settings: { authDomain: string; clientId: string; redirectUri: string }): Check;
  createProbeHandler(options: {
    checks: Check[];
    metrics: Metrics;
    fetch?: typeof fetch;
    timeoutMs?: number;
    loggerFor?: (correlationId: string) => Logger;
  }): (event: unknown, context: { awsRequestId: string }) => Promise<void>;
}

const load = async () => {
  // A variable keeps the typecheck passing until T064 creates the module.
  const modulePath = '../../src/jobs/probe/handler.ts';
  return (await import(/* @vite-ignore */ modulePath)) as ProbeModule;
};

const settings = {
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  clientId: 'example-client',
  redirectUri: 'https://site.example/auth/callback',
};

type Reply = (url: URL, signal: AbortSignal) => Promise<Response>;

/** A response that ended at "url", as it would after any redirects. */
function page(status: number, url = `${settings.authDomain}/login`): Response {
  const response = new Response('page', { status });
  Object.defineProperty(response, 'url', { value: url });
  return response;
}

const ok: Reply = async (url) => page(200, url.href);

/** Never answers, and gives up only when told to. */
const hangs: Reply = (_url, signal) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });

async function run(options: { reply?: Reply; checks?: Check[]; timeoutMs?: number } = {}) {
  const probe = await load();
  const lines: string[] = [];
  const requests: { url: URL; init: RequestInit }[] = [];
  const fetchFn = vi.fn<typeof fetch>(async (input, init = {}) => {
    const url = new URL(String(input));
    requests.push({ url, init });
    return (options.reply ?? ok)(url, init.signal as AbortSignal);
  });
  const handler = probe.createProbeHandler({
    checks: options.checks ?? [probe.authPagesCheck(settings)],
    metrics: createMetrics({ environment: 'test', write: (line) => lines.push(line) }),
    fetch: fetchFn,
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'probe', correlationId, write: (line) => lines.push(line) }),
  });
  const start = () => handler({}, { awsRequestId: 'run-1' });

  /** Each reported metric as [check, value]. */
  const reported = () =>
    lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((entry) => 'ProbeFailure' in entry)
      .map((entry) => [entry.Check, entry.ProbeFailure]);

  return { start, requests, reported, output: () => lines.join('') };
}

describe('the sign-in pages check', () => {
  it('asks for the sign-in and forgot-password pages the way the app would', async () => {
    const t = await run();
    await t.start();
    expect(t.requests.map((r) => r.url.origin + r.url.pathname).sort()).toEqual([
      `${settings.authDomain}/forgotPassword`,
      `${settings.authDomain}/login`,
    ]);
    for (const { url, init } of t.requests) {
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: settings.clientId,
        response_type: 'code',
        scope: 'openid email',
        redirect_uri: settings.redirectUri,
      });
      expect(init.method ?? 'GET').toBe('GET');
      expect(init.headers).toBeUndefined();
    }
  });

  it('reports 0 when both pages load', async () => {
    const t = await run();
    await t.start();
    expect(t.reported()).toEqual([['auth-pages', 0]]);
  });

  it.each(['/login', '/forgotPassword'])('reports 1 when %s fails', async (path) => {
    const t = await run({
      reply: async (url) => page(url.pathname === path ? 500 : 200, url.href),
    });
    await t.start();
    expect(t.reported()).toEqual([['auth-pages', 1]]);
  });

  it.each([201, 204, 400, 403, 404, 503])('reports 1 for status %i', async (status) => {
    const t = await run({
      reply: async () => {
        const response = new Response(null, { status });
        Object.defineProperty(response, 'url', { value: `${settings.authDomain}/login` });
        return response;
      },
    });
    await t.start();
    expect(t.reported()).toEqual([['auth-pages', 1]]);
  });

  // A wrong app client or callback address ends on Cognito's error page.
  it('reports 1 when a request ends on the error page, even with status 200', async () => {
    const t = await run({
      reply: async () => page(200, `${settings.authDomain}/error?error=invalid_request`),
    });
    await t.start();
    expect(t.reported()).toEqual([['auth-pages', 1]]);
  });

  it('reports 1 when the network fails', async () => {
    const t = await run({
      reply: async () => {
        throw new TypeError('fetch failed');
      },
    });
    await t.start();
    expect(t.reported()).toEqual([['auth-pages', 1]]);
  });
});

describe('slow requests', () => {
  it('limits each request to 5 seconds', async () => {
    expect((await load()).REQUEST_TIMEOUT_MS).toBe(5000);
  });

  it('gives up on a page that does not answer, and reports 1', async () => {
    const t = await run({ reply: hangs, timeoutMs: 30 });
    await t.start();
    expect(t.reported()).toEqual([['auth-pages', 1]]);
  });

  // One after another, two slow pages could pass the function's own 10 second limit.
  it('sends every request without waiting for the others', async () => {
    const t = await run({ reply: hangs, timeoutMs: 200 });
    const running = t.start();
    await vi.waitFor(() => expect(t.requests).toHaveLength(2), { timeout: 100 });
    expect(t.reported()).toEqual([]);
    await running;
  });

  it('still reports the other checks when one check hangs', async () => {
    const probe = await load();
    const landing: Check = {
      name: 'landing',
      requests: [{ url: 'https://site.example/', passes: (response) => response.status === 200 }],
    };
    const t = await run({
      checks: [probe.authPagesCheck(settings), landing],
      reply: (url, signal) =>
        url.hostname === 'site.example' ? ok(url, signal) : hangs(url, signal),
      timeoutMs: 30,
    });
    await t.start();
    expect(t.reported().sort()).toEqual([
      ['auth-pages', 1],
      ['landing', 0],
    ]);
  });
});

describe('reporting', () => {
  // A failed page is a result, not a fault in the probe. A thrown error could make the
  // schedule run it again and report twice.
  it('does not fail the function when a check fails', async () => {
    const t = await run({ reply: async () => page(500) });
    await expect(t.start()).resolves.toBeUndefined();
  });

  it('counts a check that cannot even judge a response as failed', async () => {
    const t = await run({
      checks: [
        {
          name: 'landing',
          requests: [
            {
              url: 'https://site.example/',
              passes: () => {
                throw new Error('bug');
              },
            },
          ],
        },
      ],
    });
    await t.start();
    expect(t.reported()).toEqual([['landing', 1]]);
  });

  it('logs the outcome of each check, without addresses', async () => {
    const t = await run({ reply: async (url) => page(503, url.href) });
    await t.start();
    expect(t.output()).toContain('"check":"auth-pages"');
    expect(t.output()).toContain('"status":503');
    expect(t.output()).not.toContain(settings.authDomain);
    expect(t.output()).not.toContain(settings.clientId);
  });
});
