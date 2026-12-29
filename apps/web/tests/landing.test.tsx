// The public landing page (spec.md User Story 4, contracts/web-and-auth.md "Pages"). It
// needs no sign-in, and offers "Sign up" and "Sign in". For a visitor it calls no API.
//
// Only the network, and leaving the site, are replaced.
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { me } from './support.ts';

const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
  environment: 'dev',
};
const ISSUER = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
const SITE = window.location.origin;

const toBase64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** Shaped like a token, with a made-up signature. The web app does not check signatures. */
function fakeJwt(claims: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  return [
    toBase64Url({ alg: 'RS256', kid: 'test' }),
    toBase64Url({ iss: ISSUER, sub: 'user-1', iat: now, exp: now + 3600, ...claims }),
    'signature',
  ].join('.');
}

const tokens = {
  access_token: fakeJwt({ token_use: 'access' }),
  id_token: fakeJwt({ token_use: 'id', aud: config.clientId }),
  refresh_token: 'refresh-1',
  token_type: 'Bearer',
  expires_in: 3600,
  scope: 'openid email',
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

/** Every address the page asked for. */
let requests: URL[] = [];
let configReply: () => Response;
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  requests = [];
  configReply = () => json(config);
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const url = new URL(input instanceof Request ? input.url : String(input), SITE);
      requests.push(url);
      if (url.pathname === '/config.json') return configReply();
      if (url.href === `${config.authDomain}/oauth2/token`) return json(tokens);
      if (url.pathname === '/api/courses') return json({ courses: [] });
      if (url.pathname === '/api/me') return json(me({ abilities: ['courses.view'] }));
      throw new Error(`Unexpected request: ${url.href}`);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

function open(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  render(
    <StrictMode>
      <App router={router} queryClient={createQueryClient()} />
    </StrictMode>,
  );
  return router;
}

/**
 * The button in the headline panel. The header and the closing band repeat them. "Sign up"
 * appears once the settings say that sign-up is open.
 */
const button = async (name: string) =>
  within(
    await screen.findByRole('region', { name: 'Come hungry. Leave on fire.' }),
  ).findByRole<HTMLButtonElement>('button', { name });

/** Waits until the button can be used, which is once sign-in is ready. */
async function press(name: string) {
  const found = await button(name);
  await vi.waitFor(() => expect(found.disabled).toBe(false));
  fireEvent.click(found);
}

async function destination() {
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
  return new URL(String(navigate.mock.calls[0]?.[0]));
}

/** After signing in, the question about staying signed in (spec 021). */
const answerNotNow = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));

const apiRequests = () => requests.filter((url) => url.pathname.startsWith('/api/'));

describe('the landing page, signed out', () => {
  it('explains the site and offers sign-in and sign-up', async () => {
    open('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Come hungry. Leave on fire.' }),
    ).toBeTruthy();
    expect(screen.getByText('The online home for students of HS-SSOM.')).toBeTruthy();
    expect(await screen.findByText(/school reviews each new account/i)).toBeTruthy();
    expect(await button('Sign in')).toBeTruthy();
    expect(await button('Sign up')).toBeTruthy();
  });

  it('needs no sign-in, and requests nothing but the configuration', async () => {
    open('/');
    await vi.waitFor(async () => expect((await button('Sign up')).disabled).toBe(false));
    expect(navigate).not.toHaveBeenCalled();
    expect(requests.map((url) => url.pathname)).toEqual(['/config.json']);
  });

  it.each([
    ['Sign in', '/oauth2/authorize'],
    ['Sign up', '/signup'],
  ])('"%s" leaves for %s with PKCE, the planned scopes, and no secret', async (name, path) => {
    open('/');
    await press(name);
    const url = await destination();
    expect(url.origin + url.pathname).toBe(config.authDomain + path);
    expect(url.searchParams.get('client_id')).toBe(config.clientId);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe('openid email');
    expect(url.searchParams.get('redirect_uri')).toBe(`${SITE}/auth/callback`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.has('client_secret')).toBe(false);
    expect(apiRequests()).toEqual([]);
  });

  it('finishes a sign-up that returns from the sign-up page, and shows the courses', async () => {
    open('/');
    await press('Sign up');
    const left = await destination();
    cleanup();

    open(`/auth/callback?code=one-time-code&state=${left.searchParams.get('state')}`);
    await answerNotNow();
    expect(await screen.findByRole('heading', { level: 1, name: 'Courses' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the landing page, signed in', () => {
  it('links to the member’s pages instead of offering to sign in again', async () => {
    open('/');
    await press('Sign in');
    const left = await destination();
    cleanup();
    const router = open(
      `/auth/callback?code=one-time-code&state=${left.searchParams.get('state')}`,
    );
    await answerNotNow();
    await screen.findByRole('heading', { level: 1, name: 'Courses' });
    requests = [];

    await router.navigate({ to: '/' });
    const links = await screen.findByRole('navigation', { name: 'Quick links' });
    expect((await within(links).findByRole('link', { name: 'Courses' })).getAttribute('href')).toBe(
      '/courses',
    );
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();
    // At most the one read of their own account, which may already be kept.
    expect(apiRequests().filter((url) => url.pathname !== '/api/me')).toEqual([]);
  });
});

describe('the landing page without a sign-in service', () => {
  it('still loads, says sign-in is not available, and goes nowhere', async () => {
    configReply = () => new Response('', { status: 404 });
    open('/');
    expect((await screen.findByRole('alert')).textContent).toMatch(/sign-in is not available/i);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Come hungry. Leave on fire.' }),
    ).toBeTruthy();
    for (const signUp of screen.queryAllByRole<HTMLButtonElement>('button', { name: 'Sign up' })) {
      expect(signUp.disabled).toBe(true);
    }
    expect(navigate).not.toHaveBeenCalled();
  });
});
