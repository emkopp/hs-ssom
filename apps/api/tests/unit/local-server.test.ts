// The local API server's safety rules: it uses only a database on this computer, it is
// reachable only from this computer, and without sign-in settings it refuses everyone.
import { describe, expect, it, vi } from 'vitest';

interface ServerModule {
  LISTEN_ADDRESS: { hostname: string; port: number };
  createLocalApi(env: Record<string, string | undefined>): {
    app: { request(path: string, init?: RequestInit): Response | Promise<Response> };
    signInConfigured: boolean;
  };
}

// A variable keeps the typecheck passing until the module exists.
const modulePath = '../../src/local/server.ts';
const load = async () => (await import(/* @vite-ignore */ modulePath)) as ServerModule;

const ISSUER = 'https://cognito-idp.us-east-2.amazonaws.com/us-east-2_Example';

describe('local API server', () => {
  it('listens only on this computer, where the Vite proxy expects it', async () => {
    const { LISTEN_ADDRESS } = await load();
    expect(LISTEN_ADDRESS).toEqual({ hostname: '127.0.0.1', port: 3000 });
  });

  it.each([
    'https://dynamodb.us-east-2.amazonaws.com',
    'http://database.example.com:8000',
    'http://127.0.0.1.example.com:8000',
    'http://10.0.0.5:8000',
  ])('refuses the database address %s', async (DYNAMODB_ENDPOINT) => {
    const { createLocalApi } = await load();
    expect(() => createLocalApi({ DYNAMODB_ENDPOINT })).toThrow(/only a local/i);
  });

  it('refuses every request while sign-in is not set up', async () => {
    const { createLocalApi } = await load();
    const written = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const { app, signInConfigured } = createLocalApi({});
    const response = await app.request('/api/notes', {
      headers: { authorization: 'Bearer anything', 'x-user-id': 'someone' },
    });
    written.mockRestore();
    expect(signInConfigured).toBe(false);
    expect(response.status).toBe(401);
  });

  it.each(['/api/me', '/api/admin/queue'])(
    'serves %s, and refuses it the same way',
    async (path) => {
      const { createLocalApi } = await load();
      const written = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const response = await createLocalApi({}).app.request(path);
      written.mockRestore();
      expect(response.status).toBe(401);
    },
  );

  it('uses the sign-in settings when both are given', async () => {
    const { createLocalApi } = await load();
    expect(createLocalApi({ AUTH_ISSUER: ISSUER, AUTH_CLIENT_ID: 'client' }).signInConfigured).toBe(
      true,
    );
  });

  it.each([
    ['only the issuer', { AUTH_ISSUER: ISSUER }],
    ['only the app client', { AUTH_CLIENT_ID: 'client' }],
  ])('stops when it is given %s', async (_name, env) => {
    const { createLocalApi } = await load();
    expect(() => createLocalApi(env)).toThrow(/AUTH_ISSUER and AUTH_CLIENT_ID/);
  });

  // Signing keys are fetched from the issuer, so it must be a real Cognito user pool.
  it.each([
    'http://cognito-idp.us-east-2.amazonaws.com/us-east-2_Example',
    'https://keys.example.com/us-east-2_Example',
    'https://cognito-idp.us-east-2.amazonaws.com.example.com/us-east-2_Example',
    `${ISSUER}/../other`,
    `${ISSUER}?keys=elsewhere`,
  ])('refuses the issuer %s', async (AUTH_ISSUER) => {
    const { createLocalApi } = await load();
    expect(() => createLocalApi({ AUTH_ISSUER, AUTH_CLIENT_ID: 'client' })).toThrow(/Cognito/);
  });
});
