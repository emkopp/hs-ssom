// The release smoke test pipes the site's config.json into this check
// (contracts/web-and-auth.md "Runtime configuration").
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../check-config.ts', import.meta.url));

const valid = {
  region: 'us-east-2',
  userPoolId: 'example-pool',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
  environment: 'dev',
};

const check = (input: string) => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

describe('checking the released config.json', () => {
  it('accepts a complete, valid file', () => {
    const result = check(JSON.stringify(valid));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('config.json is valid');
  });

  it('accepts closed sign-up', () => {
    expect(check(JSON.stringify({ ...valid, signUp: 'closed' })).status).toBe(0);
  });

  it.each([
    ['nothing', ''],
    ['a web page', '<!doctype html><div id="root"></div>'],
    ['a missing value', JSON.stringify({ ...valid, clientId: undefined })],
    ['no word on sign-up', JSON.stringify({ ...valid, signUp: undefined })],
    ['no word on the environment', JSON.stringify({ ...valid, environment: undefined })],
    ['a sign-up that is neither open nor closed', JSON.stringify({ ...valid, signUp: 'maybe' })],
    ['an empty value', JSON.stringify({ ...valid, userPoolId: '' })],
    ['an HTTP sign-in address', JSON.stringify({ ...valid, authDomain: 'http://example.com' })],
    ['an extra value', JSON.stringify({ ...valid, clientSecret: 'do-not-publish' })],
  ])('fails for %s, without printing the file', (_name, input) => {
    const result = check(input);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('config.json is not valid');
    const output = result.stdout + result.stderr;
    for (const value of ['example-client', 'do-not-publish', '<!doctype']) {
      expect(output).not.toContain(value);
    }
  });
});
