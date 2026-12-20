// Who is calling? In AWS, API Gateway checks the sign-in token and passes on its verified
// "claims" (the facts inside it). The local server checks the token itself. In both, the
// user ID comes only from a verified access token, never from anything else the client
// sends. These tests sign tokens with a throwaway key made for each run, not by Cognito.
import { sign } from 'hono/jwt';
import type { webcrypto } from 'node:crypto';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp, type Authenticate } from '../../src/lib/app.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { fakeStore, approvedGuest } from '../support/notes-app.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const ISSUER = 'https://cognito-idp.us-east-2.amazonaws.com/us-east-2_Example';
const CLIENT_ID = 'example-client-id';

type JsonWebKey = webcrypto.JsonWebKey;

// The modules are loaded by path, so the typecheck passes before they exist.
interface IdentityModule {
  identityFromClaims(claims: unknown): { userId: string } | null;
}
interface LocalAuthModule {
  createLocalAuthenticate(options: {
    issuer: string;
    clientId: string;
    keys?: JsonWebKey[];
    jwksUri?: string;
  }): Authenticate;
}
interface LambdaModule {
  createHandler(options: {
    store: ReturnType<typeof fakeStore>;
    people: typeof approvedGuest;
    metrics: ReturnType<typeof createMetrics>;
  }): (event: unknown, context: unknown) => Promise<{ statusCode: number; body: string }>;
}

async function load<T>(modulePath: string): Promise<T> {
  return (await import(/* @vite-ignore */ modulePath)) as T;
}
const identity = () => load<IdentityModule>('../../src/lib/identity.ts');
const localAuth = () => load<LocalAuthModule>('../../src/local/auth.ts');
const lambda = () => load<LambdaModule>('../../src/routes/notes/lambda.ts');

type Key = JsonWebKey & { kid: string; alg: string };

async function makeKeys(kid: string) {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const jwk = async (key: webcrypto.CryptoKey) =>
    ({ ...(await crypto.subtle.exportKey('jwk', key)), kid, alg: 'RS256' }) as Key;
  return { privateKey: await jwk(pair.privateKey), publicKey: await jwk(pair.publicKey) };
}

let trusted: Awaited<ReturnType<typeof makeKeys>>;
/** Another key that claims the same key ID. */
let attacker: Awaited<ReturnType<typeof makeKeys>>;

beforeAll(async () => {
  trusted = await makeKeys('key-1');
  attacker = await makeKeys('key-1');
});

afterEach(() => vi.unstubAllGlobals());

const seconds = () => Math.floor(Date.now() / 1000);

/** The claims of a Cognito access token. A value of undefined leaves a claim out. */
function claims(changes: Record<string, unknown> = {}) {
  const all: Record<string, unknown> = {
    sub: 'user-from-token',
    iss: ISSUER,
    client_id: CLIENT_ID,
    token_use: 'access',
    scope: 'openid email',
    iat: seconds() - 10,
    exp: seconds() + 3600,
    ...changes,
  };
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined));
}

const tokenWith = (changes: Record<string, unknown> = {}, key: Key = trusted.privateKey) =>
  sign(claims(changes) as Parameters<typeof sign>[0], key as Parameters<typeof sign>[1], 'RS256');

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Sends one request through the app base with local token checking. */
async function send(headers: Record<string, string>, options: { jwksUri?: string } = {}) {
  const { createLocalAuthenticate } = await localAuth();
  const lines: string[] = [];
  const app = createApp({
    authenticate: createLocalAuthenticate({
      issuer: ISSUER,
      clientId: CLIENT_ID,
      ...(options.jwksUri ? { jwksUri: options.jwksUri } : { keys: [trusted.publicKey] }),
    }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'notes', correlationId, write: (line) => lines.push(line) }),
  });
  let reached = false;
  app.get('/api/who', (c) => {
    reached = true;
    return c.json({ userId: c.get('userId') });
  });
  const response = await app.request('/api/who', { headers });
  return { response, reached: () => reached, output: () => lines.join('') };
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

async function expectRefused(headers: Record<string, string>) {
  const t = await send(headers);
  expect(t.response.status).toBe(401);
  expect(await t.response.json()).toEqual({ message: 'Unauthorized' });
  expect(t.reached()).toBe(false);
  return t;
}

describe('identity from verified claims', () => {
  it('is the "sub" of an access token', async () => {
    const { identityFromClaims } = await identity();
    expect(identityFromClaims({ sub: 'user-1', token_use: 'access' })).toEqual({
      userId: 'user-1',
    });
  });

  it.each([
    ['an ID token', { sub: 'user-1', token_use: 'id' }],
    ['no token type', { sub: 'user-1' }],
    ['no subject', { token_use: 'access' }],
    ['an empty subject', { sub: '', token_use: 'access' }],
    ['a subject that is not text', { sub: 42, token_use: 'access' }],
    ['only a user name', { username: 'user-1', token_use: 'access' }],
    ['nothing', undefined],
    ['a text value', 'user-1'],
  ])('refuses claims with %s', async (_name, value) => {
    const { identityFromClaims } = await identity();
    expect(identityFromClaims(value)).toBeNull();
  });
});

describe('local token checking', () => {
  it('accepts a valid access token', async () => {
    const t = await send(bearer(await tokenWith()));
    expect(t.response.status).toBe(200);
    expect(await t.response.json()).toEqual({ userId: 'user-from-token' });
  });

  it.each([
    ['no authorization header', () => ({})],
    ['another scheme', async () => ({ authorization: `Basic ${await tokenWith()}` })],
    ['a token without "Bearer"', async () => ({ authorization: await tokenWith() })],
    ['text that is not a token', () => bearer('not-a-token')],
    ['an empty token', () => ({ authorization: 'Bearer ' })],
  ])('refuses %s', async (_name, headers) => {
    await expectRefused((await headers()) as Record<string, string>);
  });
});

describe('bad signatures', () => {
  it('refuses a token signed with another key that uses the same key ID', async () => {
    await expectRefused(bearer(await tokenWith({}, attacker.privateKey)));
  });

  it('refuses a token whose contents were changed after signing', async () => {
    const [header, , signature] = (await tokenWith()).split('.');
    await expectRefused(
      bearer(`${header}.${encode(claims({ sub: 'someone-else' }))}.${signature}`),
    );
  });

  it('refuses an unsigned token', async () => {
    const header = encode({ alg: 'none', typ: 'JWT', kid: 'key-1' });
    await expectRefused(bearer(`${header}.${encode(claims())}.`));
  });

  // A known trick: signing with a shared secret made from the public key.
  it('refuses a token signed with a shared-secret method', async () => {
    const forged = await sign(
      claims() as Parameters<typeof sign>[0],
      JSON.stringify(trusted.publicKey),
      'HS256',
    );
    await expectRefused(bearer(forged));
  });

  it('refuses a token naming an unknown key', async () => {
    const other = await makeKeys('key-2');
    await expectRefused(bearer(await tokenWith({}, other.privateKey)));
  });
});

describe('time limits', () => {
  it.each([
    ['has expired', () => ({ exp: seconds() - 1 })],
    ['has no expiry time', () => ({ exp: undefined })],
    ['has an expiry that is not a number', () => ({ exp: 'never' })],
    ['is not valid yet', () => ({ nbf: seconds() + 600 })],
  ])('refuses a token that %s', async (_name, changes) => {
    await expectRefused(bearer(await tokenWith(changes())));
  });
});

describe('wrong sender, app client, or token type', () => {
  it.each([
    ['from another user pool', { iss: `${ISSUER}Other` }],
    ['with no issuer', { iss: undefined }],
    ['for another app client', { client_id: 'another-client' }],
    ['naming no app client', { client_id: undefined }],
    ['that is an ID token', { token_use: 'id', client_id: undefined, aud: CLIENT_ID }],
    ['marked as an ID token', { token_use: 'id' }],
    ['with no token type', { token_use: undefined }],
    ['without the openid scope', { scope: 'email' }],
    ['with a scope that only starts like openid', { scope: 'openidx email' }],
    ['with no scope', { scope: undefined }],
    ['with no subject', { sub: undefined }],
    ['with an empty subject', { sub: '' }],
  ])('refuses a token %s', async (_name, changes) => {
    await expectRefused(bearer(await tokenWith(changes)));
  });
});

describe('failures and logs', () => {
  it('answers 500, not success, when the signing keys cannot be fetched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );
    const t = await send(bearer(await tokenWith()), {
      jwksUri: `${ISSUER}/.well-known/jwks.json`,
    });
    expect(t.response.status).toBe(500);
    expect(t.reached()).toBe(false);
  });

  it('fetches the signing keys from the given address', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ keys: [trusted.publicKey] })));
    vi.stubGlobal('fetch', fetchFn);
    const jwksUri = `${ISSUER}/.well-known/jwks.json`;
    const t = await send(bearer(await tokenWith()), { jwksUri });
    expect(t.response.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledWith(jwksUri, undefined);
  });

  it('never writes a token to the log', async () => {
    for (const token of [
      await tokenWith(),
      await tokenWith({ exp: 1 }),
      await tokenWith({}, attacker.privateKey),
    ]) {
      const t = await send(bearer(token));
      for (const part of token.split('.')) expect(t.output()).not.toContain(part);
    }
  });
});

describe('untrusted identity headers', () => {
  const forged = {
    'x-user-id': 'attacker',
    'x-amzn-oidc-identity': 'attacker',
    'x-amzn-requestcontext': JSON.stringify({
      authorizer: { jwt: { claims: { sub: 'attacker', token_use: 'access' } } },
    }),
    cookie: 'sub=attacker',
  };

  it('do not sign anyone in locally', async () => {
    await expectRefused(forged);
  });

  it('do not change who a valid token belongs to', async () => {
    const t = await send({ ...forged, ...bearer(await tokenWith()) });
    expect(await t.response.json()).toEqual({ userId: 'user-from-token' });
  });

  /** What API Gateway sends to Lambda (payload format 2.0). */
  function gatewayEvent(
    verified: Record<string, unknown> | undefined,
    headers: Record<string, string>,
  ) {
    return {
      version: '2.0',
      routeKey: 'GET /api/notes',
      rawPath: '/api/notes',
      rawQueryString: '',
      headers: { host: 'example.invalid', ...headers },
      requestContext: {
        requestId: 'gateway-request-1',
        domainName: 'example.invalid',
        http: { method: 'GET', path: '/api/notes', sourceIp: '127.0.0.1' },
        ...(verified ? { authorizer: { jwt: { claims: verified, scopes: null } } } : {}),
      },
      isBase64Encoded: false,
    };
  }

  async function invoke(
    verified: Record<string, unknown> | undefined,
    headers: Record<string, string>,
  ) {
    const { createHandler } = await lambda();
    const store = fakeStore();
    const handler = createHandler({
      store,
      people: approvedGuest,
      metrics: createMetrics({ environment: 'test', write: () => {} }),
    });
    const result = await handler(gatewayEvent(verified, headers), { awsRequestId: 'lambda-1' });
    return { result, store };
  }

  it('are ignored in Lambda, which uses only the claims the gateway verified', async () => {
    const t = await invoke(claims({ sub: 'verified-user' }), {
      ...forged,
      ...bearer(await tokenWith({ sub: 'header-user' })),
    });
    expect(t.result.statusCode).toBe(200);
    expect(t.store.list.mock.calls[0]?.[0]).toBe('verified-user');
  });

  it('cannot sign anyone in to Lambda, even with a valid token', async () => {
    const t = await invoke(undefined, { ...forged, ...bearer(await tokenWith()) });
    expect(t.result.statusCode).toBe(401);
    expect(t.store.list).not.toHaveBeenCalled();
  });

  it('are refused in Lambda when the verified token is not an access token', async () => {
    const t = await invoke(claims({ token_use: 'id' }), {});
    expect(t.result.statusCode).toBe(401);
    expect(t.store.list).not.toHaveBeenCalled();
  });
});
