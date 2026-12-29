import { describe, expect, it, vi } from 'vitest';
import { ConfigError, loadRuntimeConfig } from '../src/lib/config.ts';

const valid = {
  region: 'us-east-2',
  userPoolId: 'example-pool',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
  environment: 'dev',
};

const respond = (body: string, init: ResponseInit = {}) =>
  vi.fn<typeof fetch>(async () => new Response(body, init));

async function failureReason(fetchFn: typeof fetch): Promise<string> {
  const error = await loadRuntimeConfig(fetchFn).then(
    () => undefined,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ConfigError);
  return (error as ConfigError).reason;
}

describe('loadRuntimeConfig', () => {
  it('returns a valid configuration', async () => {
    await expect(loadRuntimeConfig(respond(JSON.stringify(valid)))).resolves.toEqual(valid);
  });

  it.each(['open', 'closed'])('accepts sign-up that is %s', async (signUp) => {
    const config = { ...valid, signUp };
    await expect(loadRuntimeConfig(respond(JSON.stringify(config)))).resolves.toEqual(config);
  });

  it.each(['dev', 'prod'])('accepts the environment %s', async (environment) => {
    const config = { ...valid, environment };
    await expect(loadRuntimeConfig(respond(JSON.stringify(config)))).resolves.toEqual(config);
  });

  it('asks for /config.json and bypasses the browser cache', async () => {
    const fetchFn = respond(JSON.stringify(valid));
    await loadRuntimeConfig(fetchFn);
    expect(fetchFn).toHaveBeenCalledWith('/config.json', { cache: 'no-store' });
  });

  // A missing S3 object is reported as 403 when the bucket is private.
  it.each([403, 404, 500])('reports "missing" for HTTP %i', async (status) => {
    expect(await failureReason(respond('', { status }))).toBe('missing');
  });

  it('reports "missing" when the request cannot be made', async () => {
    const offline = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await failureReason(offline)).toBe('missing');
  });

  // The Vite dev server answers unknown paths with the app's HTML and status 200.
  it('reports "invalid" for a page served in place of the file', async () => {
    expect(await failureReason(respond('<!doctype html><title>app</title>'))).toBe('invalid');
  });

  it.each([
    ['a missing field', { ...valid, clientId: undefined }],
    ['no word on sign-up', { ...valid, signUp: undefined }],
    ['a sign-up that is neither open nor closed', { ...valid, signUp: 'invited' }],
    ['no word on the environment', { ...valid, environment: undefined }],
    ['an environment that is neither dev nor prod', { ...valid, environment: 'test' }],
    ['an empty field', { ...valid, userPoolId: '' }],
    ['a sign-in address without HTTPS', { ...valid, authDomain: 'http://example.com' }],
    ['a sign-in address that is not a URL', { ...valid, authDomain: 'example.com' }],
    ['an unexpected key', { ...valid, clientSecret: 'must-not-be-published' }],
    ['a list instead of an object', [valid]],
  ])('reports "invalid" for %s', async (_name, body) => {
    expect(await failureReason(respond(JSON.stringify(body)))).toBe('invalid');
  });

  it('does not put the file contents into the error', async () => {
    const body = JSON.stringify({ ...valid, clientSecret: 'must-not-be-published' });
    const error = await loadRuntimeConfig(respond(body)).catch((caught: unknown) => caught);
    expect(String((error as Error).message)).not.toContain('must-not-be-published');
  });
});
