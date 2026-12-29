// "npm run dev" gives the local API its sign-in settings from the web app's config.json,
// so nobody has to set environment variables by hand.
import { describe, expect, it } from 'vitest';
import { localAuthEnv } from '../local-auth.ts';

const config = JSON.stringify({
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
  environment: 'dev',
});

describe('local sign-in settings', () => {
  it('come from config.json', () => {
    expect(localAuthEnv({ PATH: 'x' }, config)).toEqual({
      env: {
        PATH: 'x',
        AUTH_ISSUER: 'https://cognito-idp.us-east-2.amazonaws.com/us-east-2_example',
        AUTH_CLIENT_ID: 'example-client',
      },
    });
  });

  it('come from a config.json with closed sign-up too', () => {
    const closed = config.replace('"open"', '"closed"');
    expect(localAuthEnv({}, closed).env.AUTH_CLIENT_ID).toBe('example-client');
  });

  it('are left out when config.json says nothing about sign-up', () => {
    const old = config.replace(',"signUp":"open"', '');
    expect(localAuthEnv({}, old).env).toEqual({});
  });

  it.each(['AUTH_ISSUER', 'AUTH_CLIENT_ID'])('are left alone when %s is already set', (name) => {
    const env = { [name]: 'chosen by hand' };
    expect(localAuthEnv(env, config)).toEqual({ env });
  });

  it('are left out when there is no config.json', () => {
    expect(localAuthEnv({}, undefined)).toEqual({ env: {} });
  });

  it.each(['not JSON', '{}', '{"region":"us-east-2"}'])(
    'are left out, with a warning, when config.json is %j',
    (text) => {
      const result = localAuthEnv({}, text);
      expect(result.env).toEqual({});
      expect(result.warning).toContain('apps/web/public/config.json');
    },
  );
});
