import { errorBodySchema } from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp, type Authenticate } from '../../src/lib/app.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';

const TOKEN = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJmYWtlLXVzZXIifQ.c2lnbmF0dXJl';
const signedIn: Authenticate = () => ({ userId: 'user-1' });

// What Hono's Lambda adapter passes through from API Gateway.
const gatewayEnv = (requestId: string) => ({ requestContext: { requestId } });

function setup(authenticate?: Authenticate) {
  const lines: string[] = [];
  const app = createApp({
    ...(authenticate ? { authenticate } : {}),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'notes', correlationId, write: (line) => lines.push(line) }),
  });
  let handlerCalls = 0;
  app.get('/api/things/:id', (c) => {
    handlerCalls += 1;
    return c.json({ userId: c.get('userId') });
  });
  app.get('/api/app-error', () => {
    throw new AppError(409, 'idempotency_key_reused', 'That key was already used.');
  });
  app.get('/api/crash', () => {
    throw new Error('database password is hunter2');
  });
  app.get('/api/invalid', (c) => c.json(z.object({ text: z.string() }).parse({ text: 1 })));
  const entries = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  return { app, lines, entries, handlerCalls: () => handlerCalls };
}

describe('authentication', () => {
  it('rejects every request by default and never reaches the handler', async () => {
    const t = setup();
    const response = await t.app.request('/api/things/1', {
      headers: { authorization: `Bearer ${TOKEN}`, 'x-user-id': 'attacker' },
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ message: 'Unauthorized' });
    expect(t.handlerCalls()).toBe(0);
  });

  it('rejects when the authentication step returns nothing', async () => {
    const t = setup(() => null);
    expect((await t.app.request('/api/things/1')).status).toBe(401);
    expect(t.handlerCalls()).toBe(0);
  });

  it('fails closed when the authentication step throws', async () => {
    const t = setup(() => {
      throw new Error('key fetch failed');
    });
    expect((await t.app.request('/api/things/1')).status).toBe(500);
    expect(t.handlerCalls()).toBe(0);
  });

  it('rejects an empty user ID', async () => {
    const t = setup(() => ({ userId: '' }));
    expect((await t.app.request('/api/things/1')).status).toBe(401);
  });

  it('gives the handler the authenticated user ID', async () => {
    const t = setup(async () => ({ userId: 'user-1' }));
    const response = await t.app.request('/api/things/1');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ userId: 'user-1' });
  });
});

describe('correlation ID', () => {
  it('uses the API Gateway request ID in the header and the log', async () => {
    const t = setup(signedIn);
    const response = await t.app.request('/api/things/1', {}, gatewayEnv('gw-123'));
    expect(response.headers.get('x-correlation-id')).toBe('gw-123');
    expect(t.entries()[0]?.correlationId).toBe('gw-123');
  });

  it('creates a new ID without a gateway, ignoring any ID sent by the client', async () => {
    const t = setup(signedIn);
    const send = () =>
      t.app.request('/api/things/1', { headers: { 'x-correlation-id': 'chosen-by-client' } });
    const first = (await send()).headers.get('x-correlation-id');
    const second = (await send()).headers.get('x-correlation-id');
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(first).not.toBe(second);
  });

  it.each([
    ['unauthenticated', undefined, '/api/things/1', 401],
    ['unknown route', signedIn, '/api/nothing', 404],
    ['application error', signedIn, '/api/app-error', 409],
    ['crash', signedIn, '/api/crash', 500],
  ] as const)('is returned on an %s response', async (_name, authenticate, path, status) => {
    const t = setup(authenticate);
    const response = await t.app.request(path, {}, gatewayEnv('gw-9'));
    expect(response.status).toBe(status);
    expect(response.headers.get('x-correlation-id')).toBe('gw-9');
  });
});

describe('browser caching', () => {
  // Responses hold a user's own data, so a browser must not keep a copy.
  it.each([
    ['successful', signedIn, '/api/things/1', 200],
    ['unauthenticated', undefined, '/api/things/1', 401],
    ['unknown route', signedIn, '/api/nothing', 404],
    ['application error', signedIn, '/api/app-error', 409],
    ['crash', signedIn, '/api/crash', 500],
  ] as const)('is forbidden on a %s response', async (_name, authenticate, path, status) => {
    const t = setup(authenticate);
    const response = await t.app.request(path);
    expect(response.status).toBe(status);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

describe('error mapping', () => {
  const call = async (path: string) => {
    const t = setup(signedIn);
    const response = await t.app.request(path, {}, gatewayEnv('gw-7'));
    return { t, response, body: (await response.json()) as unknown };
  };

  it('returns the shared error body for an application error', async () => {
    const { response, body } = await call('/api/app-error');
    expect(response.status).toBe(409);
    expect(errorBodySchema.parse(body)).toEqual({
      error: { code: 'idempotency_key_reused', message: 'That key was already used.' },
      correlationId: 'gw-7',
    });
  });

  it('maps a schema validation failure to 400 invalid_request', async () => {
    const { response, body } = await call('/api/invalid');
    expect(response.status).toBe(400);
    expect(errorBodySchema.parse(body).error.code).toBe('invalid_request');
  });

  it('hides the details of an unexpected error from the client and the log', async () => {
    const { t, response, body } = await call('/api/crash');
    expect(response.status).toBe(500);
    expect(errorBodySchema.parse(body).error.code).toBe('internal_error');
    expect(JSON.stringify(body)).not.toContain('hunter2');
    expect(t.lines.join('')).not.toContain('hunter2');
    expect(t.entries().some((entry) => entry.errorName === 'Error')).toBe(true);
  });

  it('answers an unknown route with 404', async () => {
    const { response, body } = await call('/api/nothing');
    expect(response.status).toBe(404);
    expect(body).toEqual({ message: 'Not Found' });
  });
});

describe('request log', () => {
  const finished = (t: ReturnType<typeof setup>) =>
    t.entries().filter((entry) => entry.event === 'request.completed');

  it('records method, route template, status, and duration', async () => {
    const t = setup(signedIn);
    await t.app.request('/api/things/secret-id?cursor=secret-cursor', {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(finished(t)).toHaveLength(1);
    expect(finished(t)[0]).toMatchObject({ method: 'GET', route: '/api/things/:id', status: 200 });
    expect(finished(t)[0]?.durationMs).toEqual(expect.any(Number));
    for (const secret of [TOKEN, 'secret-id', 'secret-cursor']) {
      expect(t.lines.join('')).not.toContain(secret);
    }
  });

  it('does not log the raw path of an unknown route', async () => {
    const t = setup(signedIn);
    await t.app.request('/api/someone@example.com');
    expect(finished(t)[0]).toMatchObject({ route: 'unmatched', status: 404 });
    expect(t.lines.join('')).not.toContain('example.com');
  });

  it('records rejected requests too', async () => {
    const t = setup();
    await t.app.request('/api/things/1');
    expect(finished(t)[0]).toMatchObject({ status: 401 });
  });
});
