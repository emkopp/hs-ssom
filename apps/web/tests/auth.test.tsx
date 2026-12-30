// Sign-in with the Cognito sign-in pages (contracts/web-and-auth.md "Sign-in"). The
// browser uses "authorization code with PKCE": it sends a fingerprint (the challenge) of
// a one-time secret when sign-in starts, and the secret itself when it swaps the returned
// code for tokens, so a stolen code is useless.
//
// Only the network, and leaving the site, are replaced. These tests fix what T060 must
// provide:
//
//   createAuth({ config, queryClient, siteOrigin, navigate })  in src/auth/auth.ts
//   createAppRouter(history, { navigate })                     in src/routes/router.tsx
//
// "navigate" leaves the site. In the browser it sets the address bar.
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { createAppRouter, type AppRouter } from '../src/routes/router.tsx';
import { me, pressLoadAgain, openAccount } from './support.ts';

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

interface Auth {
  /** Restores a sign-in kept from an earlier page load. */
  load(): Promise<void>;
  accessToken(): string | null;
  accountId(): string | null;
  refresh(): Promise<boolean>;
  /** Leaves for the sign-in page. */
  signIn(): void;
  /** Takes the full address Cognito returned to. */
  completeSignIn(callbackUrl: string): Promise<void>;
  signOut(): Promise<void>;
}

interface AuthModule {
  createAuth(options: {
    config: typeof config;
    queryClient: QueryClient;
    siteOrigin: string;
    navigate(url: string): void;
  }): Auth;
}

const toBase64Url = (binary: string) =>
  btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** For plain ASCII values only. */
const base64Url = (value: unknown) => toBase64Url(JSON.stringify(value));

/** The PKCE challenge for a one-time secret. */
async function challengeFor(secret: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return toBase64Url(String.fromCharCode(...new Uint8Array(hash)));
}

/** Fixed, so that building the same token twice gives the same text, even a second apart. */
const NOW = Math.floor(Date.now() / 1000);

/** Shaped like a token, with a made-up signature. The web app does not check signatures. */
function fakeJwt(claims: Record<string, unknown>) {
  return [
    base64Url({ alg: 'RS256', kid: 'test' }),
    base64Url({ iss: ISSUER, sub: 'user-1', iat: NOW, exp: NOW + 3600, ...claims }),
    'signature',
  ].join('.');
}

const accessToken = (n: number) => fakeJwt({ token_use: 'access', jti: `access-${n}` });

const tokens = (n: number) => ({
  access_token: accessToken(n),
  id_token: fakeJwt({ token_use: 'id', aud: config.clientId, jti: `id-${n}` }),
  refresh_token: `refresh-${n}`,
  token_type: 'Bearer',
  expires_in: 3600,
  scope: 'openid email',
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** What happened, in order: requests to Cognito, and leaving the site. */
let events: string[] = [];
let tokenRequests: URLSearchParams[] = [];
let revokeRequests: URLSearchParams[] = [];
let apiRequests: string[] = [];
let courses: unknown[] = [];
let tokenReplies: (() => Response)[] = [];
let revokeReply: () => Response | Promise<Response>;
let configReply: () => Response;
let accountReply: () => Response;

const navigate = vi.fn((url: string) => {
  events.push(`navigate ${new URL(url).pathname}`);
});

beforeEach(() => {
  events = [];
  tokenRequests = [];
  revokeRequests = [];
  apiRequests = [];
  courses = [];
  tokenReplies = [];
  revokeReply = () => new Response('', { status: 200 });
  configReply = () => json(config);
  accountReply = () => json(me({ roles: ['student'], abilities: ['courses.view'] }));
  navigate.mockClear();

  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), SITE);
      const form = () => new URLSearchParams(String(init?.body ?? ''));
      if (url.pathname === '/config.json') return configReply();
      // Every signed-in page reads the account first.
      if (url.pathname === '/api/me') {
        return accountReply();
      }
      if (url.pathname === '/api/me/signin') {
        return json({ provider: 'amazon', next: 'code', email: 'someone@example.com' });
      }
      if (url.pathname.startsWith('/api/')) {
        apiRequests.push(url.pathname);
        return json({ courses });
      }
      if (url.href === `${config.authDomain}/oauth2/token`) {
        events.push('token');
        tokenRequests.push(form());
        const reply = tokenReplies.shift();
        if (!reply) throw new Error('Unexpected token request.');
        return reply();
      }
      if (url.href === `${config.authDomain}/oauth2/revoke`) {
        events.push('revoke');
        revokeRequests.push(form());
        return revokeReply();
      }
      // The library may read Cognito's list of addresses instead of building them.
      if (url.href === `${ISSUER}/.well-known/openid-configuration`) {
        return json({
          issuer: ISSUER,
          authorization_endpoint: `${config.authDomain}/oauth2/authorize`,
          token_endpoint: `${config.authDomain}/oauth2/token`,
          revocation_endpoint: `${config.authDomain}/oauth2/revoke`,
          end_session_endpoint: `${config.authDomain}/logout`,
          jwks_uri: `${ISSUER}/.well-known/jwks.json`,
        });
      }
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

async function createAuth(queryClient = new QueryClient()) {
  // A variable keeps the typecheck passing until T060 creates the module.
  const modulePath = '../src/auth/auth.ts';
  const module = (await import(/* @vite-ignore */ modulePath)) as AuthModule;
  const auth = module.createAuth({ config, queryClient, siteOrigin: SITE, navigate });
  await auth.load();
  return auth;
}

/** The address the app last left the site for. */
async function destination(count = 1) {
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(count));
  return new URL(String(navigate.mock.calls.at(-1)?.[0]));
}

const callbackFor = (authorizeUrl: URL, extra = 'code=one-time-code') =>
  `${SITE}/auth/callback?${extra}&state=${encodeURIComponent(
    authorizeUrl.searchParams.get('state') ?? '',
  )}`;

async function signedIn(queryClient = new QueryClient()) {
  const auth = await createAuth(queryClient);
  auth.signIn();
  const authorize = await destination();
  tokenReplies.push(() => json(tokens(1)));
  await auth.completeSignIn(callbackFor(authorize));
  navigate.mockClear();
  events = [];
  tokenRequests = [];
  return auth;
}

const allStored = (storage: Storage) =>
  Array.from({ length: storage.length }, (_, i) => {
    const key = storage.key(i) as string;
    return `${key}=${storage.getItem(key)}`;
  }).join('\n');

describe('starting sign-in', () => {
  it('goes to the sign-in page with PKCE, the planned scopes, and no secret', async () => {
    const auth = await createAuth();
    expect(auth.accessToken()).toBeNull();
    auth.signIn();
    const url = await destination();

    expect(url.origin + url.pathname).toBe(`${config.authDomain}/oauth2/authorize`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: `${SITE}/auth/callback`,
      scope: 'openid email',
      code_challenge_method: 'S256',
      code_challenge: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      state: expect.stringMatching(/.{16,}/),
    });
    expect(url.searchParams.has('client_secret')).toBe(false);
    // The one-time secret goes only into this tab's storage, which closing the tab empties.
    expect(localStorage.length).toBe(0);
  });
});

describe('finishing sign-in', () => {
  it('swaps the code and the one-time secret for tokens', async () => {
    const auth = await createAuth();
    auth.signIn();
    const authorize = await destination();
    tokenReplies.push(() => json(tokens(1)));
    await auth.completeSignIn(callbackFor(authorize));

    expect(tokenRequests).toHaveLength(1);
    const sent = Object.fromEntries(tokenRequests[0] as URLSearchParams);
    expect(sent).toMatchObject({
      grant_type: 'authorization_code',
      code: 'one-time-code',
      client_id: config.clientId,
      redirect_uri: `${SITE}/auth/callback`,
    });
    expect(sent).not.toHaveProperty('client_secret');
    expect(await challengeFor(String(sent.code_verifier))).toBe(
      authorize.searchParams.get('code_challenge'),
    );
    expect(auth.accessToken()).toBe(tokens(1).access_token);
  });

  it('keeps the tokens in sessionStorage only', async () => {
    await signedIn();
    expect(allStored(sessionStorage)).toContain('refresh-1');
    expect(localStorage.length).toBe(0);
  });

  it('is still signed in after the page is loaded again', async () => {
    const first = await signedIn();
    const token = first.accessToken();
    const reloaded = await createAuth();
    expect(reloaded.accessToken()).toBe(token);
    expect(tokenRequests).toHaveLength(0);
  });

  // Someone else's callback address, opened in this browser, must not sign it in.
  it('refuses a callback that this tab did not ask for', async () => {
    const auth = await createAuth();
    await expect(
      auth.completeSignIn(`${SITE}/auth/callback?code=stolen&state=unknown-state`),
    ).rejects.toThrow();
    expect(tokenRequests).toHaveLength(0);
    expect(auth.accessToken()).toBeNull();
  });

  // React's development mode runs effects twice, and a code can be used only once.
  it('swaps the code once when the same callback is handled twice', async () => {
    const auth = await createAuth();
    auth.signIn();
    const callback = callbackFor(await destination());
    tokenReplies.push(() => json(tokens(1)));
    await Promise.all([auth.completeSignIn(callback), auth.completeSignIn(callback)]);
    expect(tokenRequests).toHaveLength(1);
    expect(auth.accessToken()).toBe(tokens(1).access_token);
  });

  it('refuses a callback that reports an error', async () => {
    const auth = await createAuth();
    auth.signIn();
    const authorize = await destination();
    await expect(
      auth.completeSignIn(callbackFor(authorize, 'error=access_denied')),
    ).rejects.toThrow();
    expect(tokenRequests).toHaveLength(0);
    expect(auth.accessToken()).toBeNull();
  });
});

describe('refreshing', () => {
  it('uses the refresh token to get a new access token', async () => {
    const auth = await signedIn();
    tokenReplies.push(() => json(tokens(2)));
    expect(await auth.refresh()).toBe(true);
    expect(Object.fromEntries(tokenRequests[0] as URLSearchParams)).toMatchObject({
      grant_type: 'refresh_token',
      refresh_token: 'refresh-1',
      client_id: config.clientId,
    });
    expect(auth.accessToken()).toBe(tokens(2).access_token);
  });

  // Without rotation, Cognito sends no new refresh token, so the first one is kept.
  it('keeps the refresh token when the answer has no new one', async () => {
    const auth = await signedIn();
    // JSON leaves out a value that is undefined.
    const withoutRefreshToken = (n: number) => () =>
      json({ ...tokens(n), refresh_token: undefined });
    tokenReplies.push(withoutRefreshToken(2), withoutRefreshToken(3));
    expect(await auth.refresh()).toBe(true);
    expect(await auth.refresh()).toBe(true);
    expect(tokenRequests[1]?.get('refresh_token')).toBe('refresh-1');
    expect(auth.accessToken()).toBe(tokens(3).access_token);
  });

  // The list and a save can both be refused at the same moment.
  it('sends one request when asked twice at once', async () => {
    const auth = await signedIn();
    tokenReplies.push(() => json(tokens(2)));
    expect(await Promise.all([auth.refresh(), auth.refresh()])).toEqual([true, true]);
    expect(tokenRequests).toHaveLength(1);
  });

  it('answers false, after one try, when the refresh token is refused', async () => {
    const auth = await signedIn();
    tokenReplies.push(() => json({ error: 'invalid_grant' }, 400));
    expect(await auth.refresh()).toBe(false);
    expect(tokenRequests).toHaveLength(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('answers false without a request when signed out', async () => {
    const auth = await createAuth();
    expect(await auth.refresh()).toBe(false);
    expect(tokenRequests).toHaveLength(0);
  });
});

describe('the account’s ID', () => {
  it('is the "sub" of the sign-in, also after a reload and after a refresh', async () => {
    expect((await createAuth()).accountId()).toBeNull();
    const auth = await signedIn();
    expect(auth.accountId()).toBe('user-1');
    const reloaded = await createAuth();
    expect(reloaded.accountId()).toBe('user-1');
    tokenReplies.push(() => json(tokens(2)));
    expect(await reloaded.refresh()).toBe(true);
    expect(reloaded.accountId()).toBe('user-1');
  });

  it('is null as soon as signing out begins', async () => {
    const auth = await signedIn();
    const signingOut = auth.signOut();
    expect(auth.accountId()).toBeNull();
    await signingOut;
    expect(auth.accountId()).toBeNull();
  });
});

describe('signing out', () => {
  const expectSignedOut = async (auth: Auth) => {
    expect(auth.accessToken()).toBeNull();
    expect(allStored(sessionStorage)).not.toContain('refresh-1');
    expect(allStored(sessionStorage)).not.toContain(tokens(1).access_token);
    expect((await createAuth()).accessToken()).toBeNull();
  };

  const expectLogoutPage = async () => {
    const url = await destination();
    expect(url.origin + url.pathname).toBe(`${config.authDomain}/logout`);
    expect(url.searchParams.get('client_id')).toBe(config.clientId);
    expect(url.searchParams.get('logout_uri')).toBe(`${SITE}/`);
  };

  it('revokes the refresh token, clears the tokens, then leaves for logout', async () => {
    const auth = await signedIn();
    await auth.signOut();
    await expectLogoutPage();
    expect(events).toEqual(['revoke', 'navigate /logout']);
    expect(Object.fromEntries(revokeRequests[0] as URLSearchParams)).toMatchObject({
      token: 'refresh-1',
      client_id: config.clientId,
    });
    await expectSignedOut(auth);
  });

  // A late answer must not put the tokens back.
  it('stays signed out when a refresh is still running', async () => {
    const auth = await signedIn();
    let answer: (response: Response) => void = () => {};
    const slow = new Promise<Response>((resolve) => (answer = resolve));
    tokenReplies.push(() => slow as unknown as Response);
    const refreshing = auth.refresh();
    await vi.waitFor(() => expect(tokenRequests).toHaveLength(1));
    const signingOut = auth.signOut();
    answer(json(tokens(2)));
    await Promise.all([refreshing, signingOut]);

    expect(auth.accessToken()).toBeNull();
    expect(allStored(sessionStorage)).not.toContain('refresh-');
    expect(revokeRequests[0]?.get('token')).toBe('refresh-2');
    expect(await auth.refresh()).toBe(false);
  });

  // The next person at this browser must not see them.
  it('clears cached notes', async () => {
    const queryClient = new QueryClient();
    const auth = await signedIn(queryClient);
    queryClient.setQueryData(['notes'], { notes: [{ text: 'private note' }] });
    await auth.signOut();
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data),
      ),
    ).not.toContain('private note');
  });

  it.each([
    ['the network fails', () => Promise.reject<Response>(new TypeError('offline'))],
    ['Cognito answers with an error', () => json({ error: 'server_error' }, 500)],
  ])('still signs out here when revoking fails because %s', async (_name, reply) => {
    const queryClient = new QueryClient();
    const auth = await signedIn(queryClient);
    queryClient.setQueryData(['notes'], 'private note');
    revokeReply = reply;
    await auth.signOut();
    await expectLogoutPage();
    expect(queryClient.getQueryData(['notes'])).toBeUndefined();
    await expectSignedOut(auth);
  });
});

describe('pages that need sign-in', () => {
  function open(path: string, strict = false): AppRouter {
    // The second argument is added by T060. Until then the router ignores it.
    const create = createAppRouter as (
      history: ReturnType<typeof createMemoryHistory>,
      options: { navigate(url: string): void },
    ) => AppRouter;
    const router = create(createMemoryHistory({ initialEntries: [path] }), { navigate });
    // No second tries: the app waits for seconds between them.
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const app = <App router={router} queryClient={queryClient} />;
    render(strict ? <StrictMode>{app}</StrictMode> : app);
    return router;
  }

  const classLink = () => screen.queryByRole('link', { name: 'Foundations · Year 1' });
  /** After signing in, the question about staying signed in (spec 021). */
  const answerNotNow = async () =>
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));

  it('starts sign-in from /courses, showing no course and asking the API for none', async () => {
    open('/courses');
    const url = await destination();
    expect(url.pathname).toBe('/oauth2/authorize');
    expect(url.searchParams.get('redirect_uri')).toBe(`${SITE}/auth/callback`);
    expect(classLink()).toBeNull();
    expect(screen.queryByRole('button', { name: /sign out/i })).toBeNull();
    expect(apiRequests).toEqual([]);
  });

  it('finishes sign-in at /auth/callback, goes to /courses, and can sign out', async () => {
    open('/courses');
    const authorize = await destination();
    cleanup();
    navigate.mockClear();

    // Returning from Cognito loads the page again.
    tokenReplies.push(() => json(tokens(1)));
    courses = [
      {
        classId: 'c1',
        yearId: 'y1',
        className: 'Foundations',
        yearName: 'Year 1',
        mayEdit: false,
      },
    ];
    const back = new URL(callbackFor(authorize));
    const router = open(back.pathname + back.search);

    await answerNotNow();
    await screen.findByRole('heading', { level: 1, name: 'Courses' });
    await openAccount();
    const signOut = screen.getByRole('button', { name: /sign out/i });
    expect(router.state.location.pathname).toBe('/courses');
    // The one-time code does not stay in the address.
    expect(router.state.location.searchStr).toBe('');
    expect(tokenRequests).toHaveLength(1);
    expect(navigate).not.toHaveBeenCalled();

    await vi.waitFor(() => expect(classLink()).toBeTruthy());
    // "Sign out" sits in the page's header.
    expect(screen.getByRole('banner').contains(signOut)).toBe(true);

    fireEvent.click(signOut);
    // Gone at once, without waiting for Cognito.
    expect(classLink()).toBeNull();
    expect((await destination()).pathname).toBe('/logout');
    expect(revokeRequests).toHaveLength(1);
  });

  it.each<[string, () => void]>([
    [
      'an Amazon sign-in has no account yet',
      () => (accountReply = () => json(me({ status: 'none' }))),
    ],
    [
      'someone is approved but has no courses',
      () => (accountReply = () => json(me({ roles: ['guest'] }))),
    ],
    ['someone waits for approval', () => (accountReply = () => json(me({ status: 'waiting' })))],
    [
      'this tab is connecting Amazon to an account',
      () => sessionStorage.setItem('hs-ssom.link-token', 'T'.repeat(43)),
    ],
  ])('goes to /account after sign-in when %s', async (_when, arrange) => {
    open('/courses');
    const authorize = await destination();
    cleanup();
    navigate.mockClear();

    arrange();
    tokenReplies.push(() => json(tokens(1)));
    const back = new URL(callbackFor(authorize));
    const router = open(back.pathname + back.search);

    // Connecting Amazon is not asked about staying signed in.
    if (sessionStorage.getItem('hs-ssom.link-token') === null) await answerNotNow();
    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/account');
  });

  it('goes to /signed-in, which says so, when the account cannot be read', async () => {
    open('/courses');
    const authorize = await destination();
    cleanup();

    accountReply = () => json({}, 500);
    tokenReplies.push(() => json(tokens(1)));
    const back = new URL(callbackFor(authorize));
    const router = open(back.pathname + back.search);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your account could not be loaded.',
    );
    expect(router.state.location.pathname).toBe('/signed-in');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  // Development mode runs every effect twice.
  it('starts and finishes sign-in once in React strict mode', async () => {
    open('/courses', true);
    const authorize = await destination();
    cleanup();
    navigate.mockClear();

    tokenReplies.push(() => json(tokens(1)));
    const back = new URL(callbackFor(authorize));
    open(back.pathname + back.search, true);
    await openAccount();
    expect(screen.getByRole('button', { name: /sign out/i })).toBeTruthy();
    expect(tokenRequests).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  // Starting sign-in again by itself could loop.
  it('shows an error when sign-in fails, and does not start again by itself', async () => {
    open('/auth/callback?error=access_denied&state=unknown-state');
    expect((await screen.findByRole('alert')).textContent).toMatch(/sign-?in/i);
    // The footer links home too, so this looks in the page's own content.
    expect(within(screen.getByRole('main')).getByRole('link', { name: /home/i })).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    expect(classLink()).toBeNull();
  });

  it('says sign-in is not available, and goes nowhere, without configuration', async () => {
    configReply = () => new Response('', { status: 404 });
    open('/courses');
    expect((await screen.findByRole('alert')).textContent).toMatch(/sign-in is not available/i);
    pressLoadAgain();
    expect(navigate).not.toHaveBeenCalled();
    expect(classLink()).toBeNull();
    expect(apiRequests).toEqual([]);
  });

  // Waiting and failure screens (docs/specs/003-site-branding, spec FR-012): the same frame,
  // one main heading, the state in words, and the way forward where there is one.
  describe('waiting and failure screens', () => {
    const never = () => new Promise<Response>(() => {});

    function expectFrame(heading: string) {
      expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
        heading,
      ]);
      expect(screen.getByRole('banner')).toBeTruthy();
      expect(screen.getByRole('contentinfo')).toBeTruthy();
    }

    it.each([
      ['/courses', 'Courses'],
      ['/auth/callback', 'Signing in'],
    ])('says it is loading on %s, quietly', async (path, heading) => {
      // A configuration request that never answers.
      configReply = never as unknown as () => Response;
      open(path);
      expect((await screen.findByText('Loading…')).classList.contains('muted')).toBe(true);
      expectFrame(heading);
    });

    it.each([
      ['/courses', 'Courses'],
      ['/auth/callback', 'Signing in'],
    ])('says so on %s when sign-in could not start', async (path, heading) => {
      // What an unreadable saved sign-in does.
      sessionStorage.setItem(`oidc.user:${ISSUER}:${config.clientId}`, 'not readable');
      open(path);
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Sign-in could not start. Reload the page.',
      );
      pressLoadAgain();
      expectFrame(heading);
    });

    it('says sign-in is finishing while it waits for the tokens', async () => {
      open('/courses');
      const authorize = await destination();
      cleanup();
      vi.mocked(fetch).mockImplementationOnce(async () => json(config));
      vi.mocked(fetch).mockImplementationOnce(never);
      const back = new URL(callbackFor(authorize));
      open(back.pathname + back.search);
      expect((await screen.findByText('Signing in…')).classList.contains('muted')).toBe(true);
      expectFrame('Signing in');
    });

    it('offers "Try again" as the main action, and a way home, when sign-in fails', async () => {
      open('/auth/callback?error=access_denied&state=unknown-state');
      expect((await screen.findByRole('alert')).textContent).toBe('Sign-in did not finish.');
      expect(
        screen.getByRole('button', { name: 'Try again' }).classList.contains('button-primary'),
      ).toBe(true);
      expect(screen.getByRole('link', { name: 'Go to the home page' })).toBeTruthy();
      expectFrame('Signing in');
    });

    // docs/specs/014-production/contracts/sign-up.md "The pages". AWS does not document what it
    // sends back for a refusal, so these words are for any failed sign-in while closed.
    it.each([
      ['a refusal', 'error=invalid_request&error_description=Words+from+the+address'],
      ['any other failure', 'error=access_denied'],
    ])('says, while sign-up is closed, why %s may have happened', async (_what, query) => {
      configReply = () => json({ ...config, signUp: 'closed' });
      open(`/auth/callback?${query}&state=unknown-state`);
      // Read out as one alert, with all three sentences.
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Sign-in did not finish. Sign-up is not open yet, so only people who already have an ' +
          'account can sign in. This site did not keep your name or email address.',
      );
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      expect(within(screen.getByRole('main')).queryAllByRole('button')).toEqual([]);
      expect(document.body.textContent).not.toContain('Words from the address');
      expect(document.body.textContent).not.toContain('access_denied');
      expect(navigate).not.toHaveBeenCalled();

      // The one way on can be reached with the keyboard.
      const home = within(screen.getByRole('main')).getByRole('link', {
        name: 'Go to the home page',
      });
      home.focus();
      expect(document.activeElement).toBe(home);
      fireEvent.click(home);
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Come hungry. Leave on fire.' }),
      ).toBeTruthy();
      expectFrame('Come hungry. Leave on fire.');
    });

    it('says it is signing out, quietly', async () => {
      open('/courses');
      const authorize = await destination();
      cleanup();
      tokenReplies.push(() => json(tokens(1)));
      revokeReply = never;
      const back = new URL(callbackFor(authorize));
      open(back.pathname + back.search);
      await answerNotNow();
      await screen.findByRole('heading', { level: 1, name: 'Courses' });
      await openAccount();
      fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
      expect(screen.getByText('Signing out…').classList.contains('muted')).toBe(true);
      expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Your account/ })).toBeNull();
      expectFrame('Courses');
    });
  });

  it('does not start sign-in on the home page', async () => {
    open('/');
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(navigate).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });
});
