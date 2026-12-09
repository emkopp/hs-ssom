// The base every API route group builds on: correlation ID, request log, authentication,
// error mapping, and no browser caching.
//
// Authentication is passed in ("injected") because it differs by where the code runs: in
// AWS the API Gateway has already verified the token, while the local server verifies it
// itself. With nothing passed in, every request is refused.
import { Hono, type Context } from 'hono';
import { routePath } from 'hono/route';
import { randomUUID } from 'node:crypto';
import type { Access } from './access.ts';
import { handleError, unauthorized } from './errors.ts';
import { createLogger, currentTraceId, type Logger } from './logger.ts';

export interface Identity {
  userId: string;
  /** The account's name in Cognito. Shows whether the sign-in came from a provider. */
  username?: string;
}

export type Authenticate = (c: Context<AppEnv>) => Identity | null | Promise<Identity | null>;

export interface AppEnv {
  /** Provided by Hono's Lambda adapter. Absent on the local server and in most tests. */
  Bindings:
    | {
        requestContext?: {
          requestId?: string;
          /** Filled in by API Gateway after it has verified the token. */
          authorizer?: { jwt?: { claims?: unknown } };
        };
      }
    | undefined;
  Variables: {
    correlationId: string;
    logger: Logger;
    userId: string;
    username?: string | undefined;
    /** Set by the access check, for routes that need more than a yes or no. */
    access?: Access;
  };
}

export interface AppOptions {
  authenticate?: Authenticate;
  loggerFor?: (correlationId: string) => Logger;
}

const refuseEveryone: Authenticate = () => null;

export function createApp(options: AppOptions = {}): Hono<AppEnv> {
  const authenticate = options.authenticate ?? refuseEveryone;
  const loggerFor =
    options.loggerFor ??
    ((correlationId: string) =>
      createLogger({
        functionName: process.env.AWS_LAMBDA_FUNCTION_NAME ?? 'local',
        correlationId,
        traceId: currentTraceId(),
      }));

  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    const started = performance.now();
    // The gateway's request ID. A value sent by the client is never trusted.
    const correlationId = c.env?.requestContext?.requestId ?? randomUUID();
    c.set('correlationId', correlationId);
    c.set('logger', loggerFor(correlationId));

    await next();

    c.res.headers.set('x-correlation-id', correlationId);
    // Responses hold the caller's own data. CloudFront does not cache the API; this tells
    // the browser not to keep a copy either.
    c.res.headers.set('cache-control', 'no-store');
    const matched = routePath(c, -1);
    c.get('logger').info('request.completed', {
      method: c.req.method,
      route: matched.endsWith('*') ? 'unmatched' : matched,
      status: c.res.status,
      durationMs: Math.round(performance.now() - started),
    });
  });

  app.use('*', async (c, next) => {
    const identity = await authenticate(c);
    if (!identity?.userId) return unauthorized(c);
    c.set('userId', identity.userId);
    c.set('username', identity.username);
    await next();
  });

  app.onError(handleError);
  app.notFound((c) => c.json({ message: 'Not Found' }, 404));

  return app;
}
