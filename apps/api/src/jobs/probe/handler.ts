// The probe: a small job that runs every 5 minutes and checks that public pages load
// (research.md R9). Cognito publishes no metric that would show its pages are down.
//
// Each run reports the "ProbeFailure" metric for every check: 1 for failure, 0 for
// success. The alarms read those numbers. A failed page does not fail the function.
//
// It shows only that a page answers. It does not sign in, send a reset email, or enter a
// code.
import { createLogger, currentTraceId, type LogFields, type Logger } from '../../lib/logger.ts';
import { createMetrics, type Metrics, type ProbeCheck } from '../../lib/metrics.ts';

export const REQUEST_TIMEOUT_MS = 5000;

export interface Check {
  name: ProbeCheck;
  requests: { url: string; passes(response: Response): boolean }[];
}

export interface AuthPagesSettings {
  /** The sign-in address, such as https://example.auth.us-east-2.amazoncognito.com. */
  authDomain: string;
  clientId: string;
  /** One of the app client's allowed callback addresses. */
  redirectUri: string;
}

/**
 * Cognito's sign-in and forgot-password pages, asked for the way the app asks. A wrong
 * request ends on its "/error" page, which may still answer with status 200.
 */
export function authPagesCheck(settings: AuthPagesSettings): Check {
  const query = new URLSearchParams({
    client_id: settings.clientId,
    response_type: 'code',
    scope: 'openid email',
    redirect_uri: settings.redirectUri,
  });
  const passes = (response: Response) =>
    response.status === 200 && new URL(response.url).pathname !== '/error';

  return {
    name: 'auth-pages',
    requests: ['/login', '/forgotPassword'].map((path) => ({
      url: `${new URL(path, settings.authDomain)}?${query}`,
      passes,
    })),
  };
}

/**
 * The home page loads, and the notes API is reachable through the same address. A request
 * with no token must be refused with 401: any other answer means something is wrong.
 */
export function landingCheck(settings: { siteUrl: string }): Check {
  const expecting = (path: string, status: number) => ({
    url: new URL(path, settings.siteUrl).href,
    passes: (response: Response) => response.status === status,
  });

  return { name: 'landing', requests: [expecting('/', 200), expecting('/api/notes', 401)] };
}

export interface ProbeOptions {
  checks: Check[];
  metrics: Metrics;
  fetch?: typeof fetch;
  timeoutMs?: number;
  loggerFor?: (correlationId: string) => Logger;
}

const defaultLogger = (correlationId: string) =>
  createLogger({ functionName: 'probe', correlationId, traceId: currentTraceId() });

export function createProbeHandler(options: ProbeOptions) {
  const fetchFn = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const loggerFor = options.loggerFor ?? defaultLogger;

  /** Never throws: any problem is a failed request. */
  async function attempt(request: Check['requests'][number]) {
    try {
      const response = await fetchFn(request.url, { signal: AbortSignal.timeout(timeoutMs) });
      const passed = request.passes(response);
      // Only the status matters. This frees the connection without downloading the page.
      await response.body?.cancel();
      return { passed, status: response.status };
    } catch (error) {
      return { passed: false, error };
    }
  }

  return async (_event: unknown, context: { awsRequestId: string }): Promise<void> => {
    const logger = loggerFor(context.awsRequestId);

    // Every request of every check runs at once, so a slow one delays no other.
    await Promise.all(
      options.checks.map(async (check) => {
        const started = performance.now();
        const results = await Promise.all(check.requests.map(attempt));
        const failure = results.find((result) => !result.passed);
        options.metrics.probeResult(check.name, failure !== undefined);

        const fields: LogFields = {
          check: check.name,
          outcome: failure ? 'failed' : 'passed',
          durationMs: Math.round(performance.now() - started),
          ...(failure?.status === undefined ? {} : { status: failure.status }),
          ...(failure?.error === undefined ? {} : { error: failure.error }),
        };
        if (failure) logger.warn('probe.check', fields);
        else logger.info('probe.check', fields);
      }),
    );
  };
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} environment variable is required.`);
  return value;
}

let cached: ReturnType<typeof createProbeHandler> | undefined;

/** The Lambda entry. Built on first use, so importing this file needs no environment. */
export const handler = (event: unknown, context: { awsRequestId: string }) => {
  cached ??= createProbeHandler({
    checks: [
      landingCheck({ siteUrl: requiredEnv('SITE_URL') }),
      authPagesCheck({
        authDomain: requiredEnv('AUTH_DOMAIN'),
        clientId: requiredEnv('CLIENT_ID'),
        redirectUri: requiredEnv('REDIRECT_URI'),
      }),
    ],
    metrics: createMetrics({ environment: requiredEnv('ENVIRONMENT') }),
  });
  return cached(event, context);
};
