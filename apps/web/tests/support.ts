// What the page tests share: settings, a signed-in tab, account answers, and "Load again".
import type { Me } from '@hs-ssom/shared';
import { fireEvent, screen } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { pageLoad } from '../src/ui/page-load.ts';

export const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
  environment: 'dev' as const,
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

/** Opens the panel of the round button, where "Your account" and "Sign out" are. */
export async function openAccount() {
  fireEvent.click(await screen.findByRole('button', { name: /^Your account/ }));
}

/** Presses the one "Load again" on the page, and checks that the page is loaded again once. */
export function pressLoadAgain() {
  const again = vi.spyOn(pageLoad, 'again').mockImplementation(() => {});
  fireEvent.click(screen.getByRole('button', { name: 'Load again' }));
  expect(again).toHaveBeenCalledOnce();
  again.mockRestore();
}
