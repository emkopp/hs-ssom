// What the page tests share: settings, a signed-in tab, and account answers.
import type { Me } from '@hs-ssom/shared';

export const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const me = (over: Partial<Me> = {}): Me => ({
  name: null,
  status: 'approved',
  roles: [],
  abilities: [],
  placements: [],
  ...over,
});

/** Leaves what the sign-in library keeps in the tab after a sign-in. */
export function signedIn() {
  const issuer = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
  sessionStorage.setItem(
    `oidc.user:${issuer}:${config.clientId}`,
    JSON.stringify({
      access_token: 'example-access',
      token_type: 'Bearer',
      profile: { sub: 'user-1' },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
}
