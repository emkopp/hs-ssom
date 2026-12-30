// Staying signed in, by the question after signing in or the box on Your account (ADR 0031; docs/specs/021-installable-app, plan.md part 2).
// The words are in spec.md "Wording", part 2, and how the states look in
// docs/design/installable-app.md: a change here needs a change there first.
//
// Only the network and leaving the site are replaced, as in auth.test.tsx. A new tab is one
// with an empty sessionStorage. Nothing here prints a token that could be real.
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from '@hs-ssom/shared';
import { App } from '../src/app.tsx';
import { createAuth, KEPT_DAYS, SignInUnreachableError } from '../src/auth/auth.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me } from './support.ts';

// The site hides notes (spec 011). Their page has its own "Sign in again".
vi.mock('../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const terraform = import.meta.glob<string>('../../../infra/modules/auth/main.tf', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const ENTRY = 'hs-ssom.kept-sign-in';
const ISSUER = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
const TAB_USER = `oidc.user:${ISSUER}:${config.clientId}`;
const SITE = window.location.origin;
/** 2026-12-28 at noon UTC, so that the date 7 days on is the same in any time zone. */
const AUTH_TIME = Date.UTC(2026, 11, 28, 12) / 1000;

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** Read once, so that the same token made twice is the same text, whatever the second. */
const NOW = Math.floor(Date.now() / 1000);

const fakeJwt = (claims: Record<string, unknown>) =>
  [
    base64Url({ alg: 'RS256', kid: 'test' }),
    base64Url({ iss: ISSUER, sub: 'user-1', iat: NOW, exp: NOW + 3600, ...claims }),
    'signature',
  ].join('.');

const tokens = (n: number, over: Record<string, unknown> = {}) => ({
  access_token: fakeJwt({ token_use: 'access', jti: `access-${n}` }),
  id_token: fakeJwt({ token_use: 'id', aud: config.clientId, auth_time: AUTH_TIME }),
  refresh_token: `refresh-${n}`,
  token_type: 'Bearer',
  expires_in: 3600,
  scope: 'openid email',
  ...over,
});

type Reply = () => Response | Promise<Response>;

const answers =
  (n: number): Reply =>
  () =>
    json(tokens(n));
/** A renewal. With rotation off, Cognito sends no new refresh token (ADR 0031, 9 and 10). */
const renews =
  (n: number): Reply =>
  () =>
    json(tokens(n, { refresh_token: undefined }));
const refused: Reply = () => json({ error: 'invalid_grant' }, 400);
const down: Reply = () => Promise.reject(new TypeError('Failed to fetch'));

/** Everything that is neither tokens nor a refusal. */
const FAILURES: [string, Reply][] = [
  ['times out', () => Promise.reject(new DOMException('Timed out', 'TimeoutError'))],
  ['cannot connect', down],
  ['says it is busy', () => json({ error: 'TooManyRequestsException' }, 429)],
  ['fails', () => json({ error: 'server_error' }, 500)],
  ['answers with a page', () => new Response('<html></html>', { status: 200 })],
  ['gives another error', () => json({ error: 'invalid_client' }, 400)],
];

/** What happened, in order. */
let events: string[];
let tokenRequests: URLSearchParams[];
let revoked: string[];
let tokenReplies: Reply[];
let revokeReply: Reply;
let apiReply: (path: string) => Response;
let signUp: string;
let environment: 'dev' | 'prod';
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  events = [];
  tokenRequests = [];
  revoked = [];
  tokenReplies = [];
  revokeReply = () => new Response('', { status: 200 });
  signUp = 'open';
  environment = 'dev';
  apiReply = () => json(me({ roles: ['student'], abilities: ['courses.view'] }));
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), SITE);
      const form = () => new URLSearchParams(String(init?.body ?? ''));
      if (url.pathname === '/config.json') return json({ ...config, signUp, environment });
      if (url.href === `${config.authDomain}/oauth2/token`) {
        tokenRequests.push(form());
        const reply = tokenReplies.shift();
        if (!reply) throw new Error('Unexpected token request.');
        return reply();
      }
      if (url.href === `${config.authDomain}/oauth2/revoke`) {
        const token = String(form().get('token'));
        revoked.push(token);
        events.push(`revoke ${token}, entry ${localStorage.getItem(ENTRY) ? 'there' : 'gone'}`);
        return revokeReply();
      }
      if (url.pathname.startsWith('/api/')) return apiReply(url.pathname);
      throw new Error(`Unexpected request: ${url.href}`);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

const entry = () => localStorage.getItem(ENTRY);
const keep = (token: string) =>
  localStorage.setItem(ENTRY, JSON.stringify({ v: 1, refreshToken: token }));
const newTab = () => sessionStorage.clear();

const allStored = (storage: Storage) =>
  Array.from({ length: storage.length }, (_, i) => {
    const key = storage.key(i) as string;
    return `${key}=${storage.getItem(key)}`;
  }).join('\n');

async function start(queryClient = new QueryClient(), returning = false) {
  const auth = createAuth({
    config: { ...config, signUp: 'open' },
    queryClient,
    siteOrigin: SITE,
    navigate,
    returning,
  });
  await auth.load();
  return auth;
}

async function destination() {
  await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
  return new URL(String(navigate.mock.calls.at(-1)?.[0]));
}

const callbackFor = (authorizeUrl: URL) =>
  `${SITE}/auth/callback?code=one-time-code&state=${encodeURIComponent(
    authorizeUrl.searchParams.get('state') ?? '',
  )}`;

/** Goes to the sign-in page and back, and then keeps the sign-in or does not. */
async function signIn(n: number, ticked: boolean, queryClient = new QueryClient()) {
  const auth = await start(queryClient);
  auth.signIn('button');
  const url = await destination();
  tokenReplies.push(answers(n));
  await (await start(queryClient, true)).completeSignIn(callbackFor(url));
  // What the page Cognito returned to leaves behind, as the pages after it see it.
  const after = await start(queryClient);
  if (ticked) after.setKept(true);
  navigate.mockReset();
  tokenRequests = [];
  revoked = [];
  events = [];
  return after;
}

const settled = (auth: { state(): string }, state: string) =>
  vi.waitFor(() => expect(auth.state()).toBe(state));

/** What another tab's change looks like from here. */
const changedElsewhere = (key: string | null) =>
  window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));

describe('what the browser keeps', () => {
  it('is the refresh token alone, and only when it was asked to', async () => {
    const auth = await signIn(1, true);
    expect(JSON.parse(entry()!)).toEqual({ v: 1, refreshToken: 'refresh-1' });
    expect(localStorage.length).toBe(1);
    expect(auth.kept()).toBe(true);
    // The tab's mark holds no token.
    const mark = Object.keys(sessionStorage).find((key) => key.startsWith('hs-ssom.kept'))!;
    expect(sessionStorage.getItem(mark)).not.toContain('refresh-1');
  });

  it('is nothing when it was not asked to', async () => {
    const auth = await signIn(1, false);
    expect(localStorage.length).toBe(0);
    expect(auth.kept()).toBe(false);
    expect(auth.state()).toBe('signed-in');
  });

  it('signs a new tab in after one renewal', async () => {
    await signIn(1, true);
    newTab();
    tokenReplies.push(renews(2));
    const auth = await start();
    expect(auth.state()).toBe('checking');
    expect(auth.accessToken()).toBeNull();
    await settled(auth, 'signed-in');
    expect(tokenRequests).toHaveLength(1);
    expect(Object.fromEntries(tokenRequests[0]!)).toMatchObject({
      grant_type: 'refresh_token',
      refresh_token: 'refresh-1',
    });
    expect(auth.accountId()).toBe('user-1');
    expect(auth.kept()).toBe(true);
  });

  // The one sign-in that still carries a choice.
  it.each([true, false])(
    'keeps the choice (%s) and tokens out of the address when connecting Amazon',
    async (kept) => {
      const auth = await signIn(1, kept);
      auth.signInWithPassword();
      const url = await destination();
      expect([...url.searchParams.keys()].sort()).toEqual([
        'client_id',
        'code_challenge',
        'code_challenge_method',
        'identity_provider',
        'prompt',
        'redirect_uri',
        'response_type',
        'scope',
        'state',
      ]);
      expect(url.href).not.toContain('keep');
      expect(url.href).not.toContain('refresh');
    },
  );

  it('is 7 days, the time Cognito lets a refresh token work', () => {
    const [source] = Object.values(terraform);
    expect(source).toContain(`refresh_token_validity = ${KEPT_DAYS}\n`);
    expect(source).toMatch(/refresh_token\s*=\s*"days"/);
    expect(KEPT_DAYS).toBe(7);
  });

  it('ends 7 days after signing in, by the ID token', async () => {
    const auth = await signIn(1, true);
    expect(auth.keptUntil()).toEqual(new Date((AUTH_TIME + 7 * 86400) * 1000));
  });
});

describe('when Cognito does not give tokens', () => {
  it('removes a kept sign-in that it refuses as a new tab opens', async () => {
    keep('refresh-1');
    tokenReplies.push(refused);
    const auth = await start();
    await settled(auth, 'expired');
    expect(entry()).toBeNull();
    expect(revoked).toEqual([]);
  });

  it('removes a kept sign-in that it refuses at a later renewal', async () => {
    const queryClient = new QueryClient();
    const auth = await signIn(1, true, queryClient);
    queryClient.setQueryData(['notes'], 'private note');
    tokenReplies.push(refused);
    expect(await auth.refresh()).toBe(false);
    expect(auth.state()).toBe('expired');
    expect(auth.accessToken()).toBeNull();
    expect(entry()).toBeNull();
    await vi.waitFor(() => expect(queryClient.getQueryData(['notes'])).toBeUndefined());
    await vi.waitFor(() => expect(allStored(sessionStorage)).not.toContain('refresh-1'));
  });

  it.each(FAILURES)('keeps it when the sign-in service %s at opening', async (_how, reply) => {
    keep('refresh-1');
    tokenReplies.push(reply);
    const auth = await start();
    await settled(auth, 'unreachable');
    expect(entry()).toContain('refresh-1');
    expect(auth.accessToken()).toBeNull();

    tokenReplies.push(renews(2));
    auth.retry();
    expect(auth.state()).toBe('checking');
    await settled(auth, 'signed-in');
  });

  it.each(FAILURES)('keeps it when the sign-in service %s later', async (_how, reply) => {
    const auth = await signIn(1, true);
    const token = auth.accessToken();
    tokenReplies.push(reply);
    await expect(auth.refresh()).rejects.toBeInstanceOf(SignInUnreachableError);
    expect(entry()).toContain('refresh-1');
    expect(auth.state()).toBe('signed-in');
    expect(auth.accessToken()).toBe(token);
  });

  it.each([refused, down])('answers false for an ordinary sign-in, as before', async (reply) => {
    const auth = await signIn(1, false);
    tokenReplies.push(reply);
    expect(await auth.refresh()).toBe(false);
    expect(auth.state()).toBe('signed-in');
  });
});

describe('a kept sign-in that another tab removes or replaces', () => {
  const changes: [string, () => string | null][] = [
    ['removed', () => (localStorage.removeItem(ENTRY), ENTRY)],
    ['replaced', () => (keep('refresh-9'), ENTRY)],
    ['cleared with everything else', () => (localStorage.clear(), null)],
  ];

  it.each(changes)('ends a tab that used it, when it is %s', async (_how, change) => {
    const queryClient = new QueryClient();
    const auth = await signIn(1, true, queryClient);
    auth.keepLinkToken('link-token');
    queryClient.setQueryData(['notes'], 'private note');
    const listener = vi.fn();
    const unsubscribe = auth.subscribe(listener);

    changedElsewhere(change());

    expect(listener).toHaveBeenCalled();
    expect(auth.state()).toBe('elsewhere');
    expect(auth.accessToken()).toBeNull();
    expect(auth.accountId()).toBeNull();
    await vi.waitFor(() => expect(queryClient.getQueryData(['notes'])).toBeUndefined());
    await vi.waitFor(() => expect(allStored(sessionStorage)).not.toContain('refresh-1'));
    expect(auth.linkToken()).toBeNull();
    expect(await auth.refresh()).toBe(false);
    // Whoever changed it has revoked what needed revoking.
    expect(revoked).toEqual([]);
    expect(tokenRequests).toHaveLength(0);
    unsubscribe();
  });

  it.each(changes)(
    'is noticed without an event, at the next request (%s)',
    async (_how, change) => {
      const auth = await signIn(1, true);
      change();
      expect(auth.accessToken()).toBeNull();
      await settled(auth, 'elsewhere');
      expect(await auth.refresh()).toBe(false);
      expect(tokenRequests).toHaveLength(0);
    },
  );

  it('is noticed when the page is shown again', async () => {
    const auth = await signIn(1, true);
    const unsubscribe = auth.subscribe(() => {});
    localStorage.removeItem(ENTRY);
    window.dispatchEvent(new Event('pageshow'));
    expect(auth.state()).toBe('elsewhere');
    unsubscribe();
  });

  it.each([
    ['tokens', renews(2)],
    ['a refusal', refused],
  ])('is not brought back by %s that come late', async (_what, reply) => {
    const auth = await signIn(1, true);
    const unsubscribe = auth.subscribe(() => {});
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    tokenReplies.push(async () => {
      await held;
      return reply();
    });
    const renewal = auth.refresh();
    await vi.waitFor(() => expect(tokenRequests).toHaveLength(1));
    localStorage.removeItem(ENTRY);
    changedElsewhere(ENTRY);
    release();

    expect(await renewal).toBe(false);
    expect(auth.accessToken()).toBeNull();
    expect(auth.state()).toBe('elsewhere');
    expect(entry()).toBeNull();
    await vi.waitFor(() => expect(allStored(sessionStorage)).not.toContain('refresh-'));
    unsubscribe();
  });

  it('is not brought back by a check that answers afterward', async () => {
    keep('refresh-1');
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    tokenReplies.push(async () => {
      await held;
      return renews(2)();
    });
    const auth = await start();
    await vi.waitFor(() => expect(tokenRequests).toHaveLength(1));
    localStorage.removeItem(ENTRY);
    release();
    await settled(auth, 'none');
    expect(auth.accessToken()).toBeNull();
    expect(allStored(sessionStorage)).not.toContain('refresh-');
  });

  it('leaves a tab with an ordinary sign-in alone', async () => {
    const auth = await signIn(1, false);
    const unsubscribe = auth.subscribe(() => {});
    keep('refresh-9');
    changedElsewhere(ENTRY);
    localStorage.clear();
    changedElsewhere(null);
    expect(auth.state()).toBe('signed-in');
    expect(auth.accessToken()).not.toBeNull();
    unsubscribe();
  });

  it('ends a tab that finds another entry when it is loaded again', async () => {
    await signIn(1, true);
    keep('refresh-9');
    const auth = await start();
    expect(auth.state()).toBe('elsewhere');
    expect(tokenRequests).toHaveLength(0);
  });
});

describe('signing out', () => {
  it('removes the entry before it revokes, and leaves nothing', async () => {
    const auth = await signIn(1, true);
    await auth.signOut();
    expect(events).toEqual(['revoke refresh-1, entry gone']);
    expect(entry()).toBeNull();
    expect(allStored(sessionStorage)).not.toContain('refresh-1');
    expect((await destination()).pathname).toBe('/logout');
  });

  // An entry that this tab does not use goes too: nobody is to be signed in on the next page.
  it('revokes both tokens when the entry holds another', async () => {
    const auth = await signIn(1, false);
    keep('refresh-9');
    await auth.signOut();
    expect(events).toEqual(['revoke refresh-1, entry gone', 'revoke refresh-9, entry gone']);
    expect(entry()).toBeNull();
  });

  it.each(FAILURES)('works when revoking %s', async (_how, reply) => {
    const auth = await signIn(1, false);
    keep('refresh-9');
    revokeReply = reply;
    await auth.signOut();
    expect(entry()).toBeNull();
    expect(auth.accessToken()).toBeNull();
    expect(allStored(sessionStorage)).not.toContain('refresh-1');
    expect((await destination()).pathname).toBe('/logout');
  });
});

describe('a new sign-in, and connecting Amazon', () => {
  it('removes and revokes the kept sign-in it replaces, and keeps none itself', async () => {
    keep('refresh-old');
    const auth = await start(new QueryClient(), true);
    auth.signIn('button');
    tokenReplies.push(answers(2));
    await auth.completeSignIn(callbackFor(await destination()));
    expect(revoked).toEqual(['refresh-old']);
    expect(entry()).toBeNull();
    expect(auth.accessToken()).not.toBeNull();
    expect(auth.kept()).toBe(false);
  });

  it.each([true, false])('carries the choice over to Amazon (%s)', async (ticked) => {
    const auth = await signIn(1, ticked);
    auth.signInWithPassword();
    const url = await destination();
    tokenReplies.push(answers(2));
    await (await start(new QueryClient(), true)).completeSignIn(callbackFor(url));
    expect(entry()).toBe(ticked ? '{"v":1,"refreshToken":"refresh-2"}' : null);
  });
});

describe('a browser that cannot keep it', () => {
  type Method = 'getItem' | 'setItem' | 'removeItem';

  /** Changes what localStorage does, and leaves the tab's storage as it is. */
  function broken(method: Method, how: () => null | undefined) {
    const real = Storage.prototype[method] as (...args: string[]) => unknown;
    vi.spyOn(Storage.prototype, method).mockImplementation(function (
      this: Storage,
      ...args: string[]
    ) {
      return (this === window.localStorage ? how() : real.apply(this, args)) as string;
    });
  }
  const fail = () => {
    throw new DOMException('No', 'QuotaExceededError');
  };

  it.each([
    [
      'blocks it',
      () => (['getItem', 'setItem', 'removeItem'] as const).forEach((m) => broken(m, fail)),
    ],
    ['is full', () => broken('setItem', fail)],
    ['forgets', () => broken('setItem', () => undefined)],
  ])('gives an ordinary sign-in when the browser %s', async (_how, arrange) => {
    arrange();
    const auth = await signIn(1, true);
    expect(auth.state()).toBe('signed-in');
    expect(auth.kept()).toBe(false);
    expect(auth.setKept(true)).toBe(false);
    expect(auth.kept()).toBe(false);
    await auth.signOut();
    expect((await destination()).pathname).toBe('/logout');
  });

  it.each([
    'refresh-1',
    '{',
    '{"v":2,"refreshToken":"refresh-1"}',
    '{"v":1}',
    '{"v":1,"refreshToken":""}',
    'null',
  ])('removes an entry that it cannot read: %s', async (stored) => {
    localStorage.setItem(ENTRY, stored);
    const auth = await start();
    expect(auth.state()).toBe('none');
    expect(entry()).toBeNull();
    expect(tokenRequests).toHaveLength(0);
  });

  it('keeps and forgets on request', async () => {
    const auth = await signIn(1, false);
    expect(auth.setKept(true)).toBe(true);
    expect(entry()).toContain('refresh-1');
    expect(auth.kept()).toBe(true);
    expect(auth.setKept(false)).toBe(true);
    expect(entry()).toBeNull();
    expect(auth.state()).toBe('signed-in');
  });
});

describe('a sign-in started without a button', () => {
  const nothingLeaves = async (auth: { signIn(): void }) => {
    auth.signIn();
    // Long enough for the library to have built an address.
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(navigate).not.toHaveBeenCalled();
  };

  it('does nothing while a kept sign-in is checked', async () => {
    keep('refresh-1');
    tokenReplies.push(() => new Promise<Response>(() => {}));
    const auth = await start();
    expect(auth.state()).toBe('checking');
    await nothingLeaves(auth);
  });

  it.each([
    ['unreachable', down],
    ['expired', refused],
  ] as const)('does nothing when the state is "%s"', async (state, reply) => {
    keep('refresh-1');
    tokenReplies.push(reply);
    const auth = await start();
    await settled(auth, state);
    await nothingLeaves(auth);
  });

  it('does nothing after another tab signed out', async () => {
    const auth = await signIn(1, true);
    localStorage.removeItem(ENTRY);
    expect(auth.accessToken()).toBeNull();
    await nothingLeaves(auth);
  });

  it('first checks an entry that another tab has kept since', async () => {
    const auth = await start();
    keep('refresh-1');
    tokenReplies.push(renews(2));
    await nothingLeaves(auth);
    await settled(auth, 'signed-in');
  });
});

describe('keeping the token to itself', () => {
  const ways = ['log', 'info', 'warn', 'error', 'debug'] as const;

  it.each([
    ['is refused', refused],
    ['cannot be reached', down],
  ])('shows it nowhere when the sign-in service %s', async (_how, reply) => {
    const spies = ways.map((way) => vi.spyOn(console, way).mockImplementation(() => {}));
    const printed = () =>
      spies.flatMap((spy) => spy.mock.calls).map((call) => call.map(String).join(' '));
    const queryClient = new QueryClient();
    const auth = await signIn(1, true, queryClient);
    tokenReplies.push(reply);
    const error: unknown = await auth.refresh().then(
      () => undefined,
      (thrown: unknown) => thrown,
    );
    newTab();
    keep('refresh-1');
    tokenReplies.push(reply);
    open('/account', queryClient);
    await screen.findByRole('alert');

    const seen = [
      printed().join('\n'),
      String(error),
      JSON.stringify(error ?? null),
      document.body.innerHTML,
      window.location.href,
      navigate.mock.calls.join(' '),
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((query) => query.state),
      ),
      JSON.stringify(
        queryClient
          .getMutationCache()
          .getAll()
          .map((mutation) => mutation.state),
      ),
    ].join('\n');
    expect(seen).not.toContain('refresh-1');
  });
});

function open(
  path: string,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  render(<App router={router} queryClient={queryClient} />);
}

const box = () =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: 'Keep me signed in on this device' });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

/** "Sign in again" leaves for the sign-in page, and there is no box by any message. */
async function expectSignInAgain() {
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.click(button('Sign in again'));
  expect((await destination()).pathname).toBe('/oauth2/authorize');
}

/** A page that another tab then signs out. */
async function signedOutElsewhere() {
  await signIn(1, true);
  open('/account/devices');
  await screen.findByRole('heading', { level: 2, name: 'Staying signed in' });
}

const signOutElsewhere = () =>
  act(() => {
    localStorage.removeItem(ENTRY);
    changedElsewhere(ENTRY);
  });

describe('what an inner page says', () => {
  it('says "Loading…" while a kept sign-in is checked, and offers nothing', async () => {
    keep('refresh-1');
    tokenReplies.push(() => new Promise<Response>(() => {}));
    open('/account/devices');
    expect(await screen.findByText('Loading…')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('offers "Retry" and "Sign in again" when it cannot be checked', async () => {
    keep('refresh-1');
    tokenReplies.push(down);
    open('/account/devices');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Your account could not be loaded.',
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(within(screen.getByRole('main')).getAllByRole('button')).toHaveLength(2);
    expect(document.querySelectorAll('.button-primary')).toHaveLength(0);
    expect(navigate).not.toHaveBeenCalled();

    tokenReplies.push(renews(2));
    fireEvent.click(button('Retry'));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Staying signed in' }),
    ).toBeTruthy();
  });

  it('says that the sign-in has expired', async () => {
    keep('refresh-1');
    tokenReplies.push(refused);
    open('/account/devices');
    expect((await screen.findByRole('alert')).textContent).toBe('Your sign-in has expired.');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(button('Sign in again').className).toBe('button-primary');
    expect(within(screen.getByRole('main')).getAllByRole('button')).toHaveLength(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says "You are signed out." after another tab signed out, with no header links', async () => {
    await signedOutElsewhere();
    expect(within(screen.getByRole('banner')).getAllByRole('link').length).toBeGreaterThan(1);
    signOutElsewhere();

    expect((await screen.findByRole('status')).textContent).toBe('You are signed out.');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2, name: 'Staying signed in' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(button('Sign in again').className).toBe('button-primary');
    // Only the school's mark is left.
    expect(within(screen.getByRole('banner')).getAllByRole('link')).toHaveLength(1);
    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('moves the focus to the title when what had it is gone', async () => {
    await signedOutElsewhere();
    box().focus();
    signOutElsewhere();
    await screen.findByText('You are signed out.');
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })),
    );
  });

  it('leaves the focus on what is still there', async () => {
    await signedOutElsewhere();
    const mark = within(screen.getByRole('banner')).getAllByRole('link')[0]!;
    mark.focus();
    signOutElsewhere();
    await screen.findByText('You are signed out.');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).toBe(mark);
  });

  it.each([
    ['unreachable', down],
    ['expired', refused],
  ])('leaves for the sign-in page from "Sign in again" when %s', async (_state, reply) => {
    keep('refresh-1');
    tokenReplies.push(reply);
    open('/account/devices');
    await screen.findByRole('alert');
    await expectSignInAgain();
  });

  it('leaves for the sign-in page from "Sign in again" after signing out elsewhere', async () => {
    await signedOutElsewhere();
    signOutElsewhere();
    await screen.findByText('You are signed out.');
    await expectSignInAgain();
  });
});

describe('the page Cognito returns to, when signing in fails', () => {
  const failed = '/auth/callback?code=x&state=unknown';

  it('leaves for the sign-in page from "Try again"', async () => {
    open(failed);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect((await destination()).pathname).toBe('/oauth2/authorize');
  });

  it('offers no "Try again" while sign-up is closed', async () => {
    signUp = 'closed';
    open(failed);
    expect(await screen.findByRole('alert')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

// docs/specs/021-installable-app, spec.md "Wording" and docs/design/installable-app.md
// "The question".
describe('the question after signing in', () => {
  const TITLE = 'Keep me signed in on this device?';
  const SENTENCE = 'For up to 7 days. Choose Not now on a device you share.';
  const COULD_NOT = 'This browser could not keep your sign-in.';
  const title = () => screen.findByRole('heading', { level: 1, name: TITLE });
  const none = () => expect(screen.queryByRole('heading', { level: 1, name: TITLE })).toBeNull();

  function visit(path: string) {
    const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<App router={router} queryClient={queryClient} />);
    return router;
  }

  /** Signs in and returns from Cognito, as far as the question. */
  async function arrive(path = '/signed-in') {
    const auth = await start();
    auth.signIn('button');
    const url = await destination();
    navigate.mockReset();
    tokenReplies.push(answers(1));
    const back = new URL(callbackFor(url));
    const router = visit(back.pathname + back.search);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(path));
    return router;
  }

  const withRole = (abilities: string[]) => (path: string) =>
    path === '/api/courses'
      ? json({ courses: [] })
      : json(me({ abilities: abilities as ('courses.view' | 'notes.own')[] }));

  it.each(['/oauth2/authorize', '/signup'])(
    'is asked after returning from %s, with nothing chosen or kept yet',
    async (page) => {
      const auth = await start();
      if (page === '/signup') auth.signUp();
      else auth.signIn('button');
      const url = await destination();
      expect(url.pathname).toBe(page);
      tokenReplies.push(answers(1));
      const back = new URL(callbackFor(url));
      const router = visit(back.pathname + back.search);

      const heading = await title();
      expect(router.state.location.href).toBe('/signed-in');
      await vi.waitFor(() => expect(document.activeElement).toBe(heading));
      await vi.waitFor(() => expect(document.title).toBe('Signing in · HS-SSOM'));
      const main = within(screen.getByRole('main'));
      expect(main.getByText(SENTENCE)).toBeTruthy();
      expect(main.getAllByRole('button').map((one) => [one.textContent, one.className])).toEqual([
        ['Yes', 'button-primary'],
        ['Not now', ''],
      ]);
      for (const one of main.getAllByRole('button')) {
        const described = document.getElementById(one.getAttribute('aria-describedby')!);
        expect(described?.textContent).toBe(SENTENCE);
      }
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(entry()).toBeNull();
    },
  );

  it.each([
    ['Yes', ['courses.view'], '/courses'],
    ['Yes', [], '/account'],
    ['Not now', ['courses.view'], '/courses'],
    ['Not now', [], '/account'],
  ])('"%s" leads someone with %j to %s, for good', async (answer, abilities, place) => {
    apiReply = withRole(abilities);
    const router = await arrive();
    await title();
    const steps = router.history.length;
    fireEvent.click(button(answer));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe(place));
    expect(entry()).toBe(answer === 'Yes' ? '{"v":1,"refreshToken":"refresh-1"}' : null);
    // It took the question's place, so Back does not lead there.
    expect(router.history.length).toBe(steps);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('asks again when loaded again before an answer', async () => {
    await arrive();
    await title();
    cleanup();
    visit('/signed-in');
    expect(await title()).toBeTruthy();
    expect(entry()).toBeNull();
  });

  it('leads someone whose sign-in is kept straight on', async () => {
    apiReply = withRole([]);
    await signIn(1, true);
    const router = visit('/signed-in');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
    none();
  });

  it('is not asked in a support view', async () => {
    apiReply = () =>
      json(
        me({
          session: {
            userId: null,
            name: null,
            role: 'student',
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          },
        }),
      );
    await signIn(1, false);
    const router = visit('/signed-in');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
    none();
    expect(entry()).toBeNull();
  });

  it('sends someone signed out to the sign-in page', async () => {
    visit('/signed-in');
    expect((await destination()).pathname).toBe('/oauth2/authorize');
    none();
  });

  it('says that the account cannot be loaded, and can try again', async () => {
    apiReply = () => json({}, 500);
    await arrive();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your account could not be loaded.',
    );
    none();
    apiReply = withRole([]);
    fireEvent.click(button('Retry'));
    expect(await title()).toBeTruthy();
  });

  it('is not asked when connecting Amazon', async () => {
    const auth = await signIn(1, false);
    auth.keepLinkToken('T'.repeat(43));
    auth.signInWithPassword();
    const url = await destination();
    tokenReplies.push(answers(2));
    const back = new URL(callbackFor(url));
    apiReply = () => json(me({ abilities: ['courses.view'] }));
    const router = visit(back.pathname + back.search);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
    none();
  });

  it('stays, and says why, in a browser that keeps nothing', async () => {
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this !== window.localStorage) real.call(this, key, value);
    });
    apiReply = withRole([]);
    const router = await arrive();
    await title();
    button('Yes').focus();
    fireEvent.click(button('Yes'));

    expect((await screen.findByRole('alert')).textContent).toBe(COULD_NOT);
    expect(document.activeElement).toBe(button('Yes'));
    expect(router.state.location.pathname).toBe('/signed-in');
    const follows = (first: Element, second: Element) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(follows(screen.getByText(SENTENCE), screen.getByRole('alert'))).toBeTruthy();
    expect(follows(screen.getByRole('alert'), button('Yes'))).toBeTruthy();
    // Both go on working.
    fireEvent.click(button('Yes'));
    expect(screen.getByRole('alert').textContent).toBe(COULD_NOT);
    fireEvent.click(button('Not now'));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
  });
});

// docs/specs/015-open-sign-up, FR-016: staff on production.
describe('staff, and staying signed in', () => {
  const QUESTION = 'Keep me signed in on this device?';
  const view = {
    userId: null,
    name: null,
    role: 'student' as const,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
  const STAFF = ['administrator', 'support'];
  const account = (over: Parameters<typeof me>[0]) => {
    apiReply = (path) => (path === '/api/courses' ? json({ courses: [] }) : json(me(over)));
  };

  function visit(path: string) {
    const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<App router={router} queryClient={queryClient} />);
    return router;
  }

  async function question(over: Parameters<typeof me>[0], asked: boolean) {
    account(over);
    await signIn(1, false);
    const router = visit('/signed-in');
    if (asked) {
      expect(await screen.findByRole('heading', { level: 1, name: QUESTION })).toBeTruthy();
    } else {
      await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
      expect(screen.queryByRole('heading', { level: 1, name: QUESTION })).toBeNull();
    }
    expect(entry()).toBeNull();
  }

  it.each(ROLES)('asks the role %s on dev', async (role) => {
    await question({ roles: [role] }, true);
  });

  it.each(ROLES)('asks the role %s on production only if not staff', async (role) => {
    environment = 'prod';
    await question({ roles: [role] }, !STAFF.includes(role));
  });

  it('asks no teacher who is also an administrator on production', async () => {
    environment = 'prod';
    await question({ roles: ['teacher', 'administrator'] }, false);
  });

  it('asks nobody in a support view on production', async () => {
    environment = 'prod';
    await question({ session: view }, false);
  });

  it.each<[string, string, Parameters<typeof me>[0]]>([
    ['the home page', '/', { roles: ['administrator'] }],
    ['an inner page', '/account', { roles: ['administrator'] }],
    ['the home page', '/', { roles: ['support'] }],
    ['an inner page', '/account', { roles: ['student'], session: view }],
  ])(
    'stops keeping the sign-in of new staff at %s, on production (%s, %j)',
    async (_where, path, over) => {
      environment = 'prod';
      account(over);
      keep('refresh-1');
      tokenReplies.push(renews(2));
      visit(path);

      await vi.waitFor(() => expect(entry()).toBeNull());
      // This tab stays signed in until it closes.
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.queryByText('You are signed out.')).toBeNull();
      expect(screen.getByRole('banner').querySelector('button[aria-expanded]')).not.toBeNull();
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(revoked).toEqual([]);
      expect(tokenRequests).toHaveLength(1);
    },
  );

  it.each([
    ['dev', ['administrator']],
    ['prod', ['teacher']],
  ] as const)('leaves it kept on %s for %j', async (name, roles) => {
    environment = name;
    account({ roles: [...roles] });
    keep('refresh-1');
    tokenReplies.push(renews(2));
    visit('/account/devices');
    expect((await screen.findByRole<HTMLInputElement>('checkbox')).checked).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(entry()).toContain('refresh-1');
  });
});

// A tab still holds one person's sign-in, and another finishes signing in there. Nothing read
// for the first is theirs to see.
describe('another person signing in over a working sign-in', () => {
  const first = me({
    status: 'approved',
    abilities: ['courses.view'],
    placements: [{ classId: 'c', yearId: 'y', className: 'Foundations', yearName: 'Year 1' }],
  });
  const COULD_NOT = 'Your account could not be loaded.';

  /**
   * The first person is signed in, and the second returns from Cognito in the same tab. The
   * return page reads the first one's account before the code is swapped, and the second one's
   * cannot be read. With "late", the first answer comes only when the caller lets it.
   */
  async function arriveOver({ late }: { late: boolean }) {
    const auth = await signIn(1, false);
    auth.signIn('button');
    const back = new URL(callbackFor(await destination()));
    let reads = 0;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const others = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.endsWith('/api/me')) return others(input, init);
      reads += 1;
      if (reads > 1) return json({}, 500);
      if (late) await held;
      return json(first);
    });
    tokenReplies.push(async () => {
      await vi.waitFor(() => expect(reads).toBe(1));
      // Long enough for that answer to be read, when it is not held.
      await new Promise((resolve) => setTimeout(resolve, 20));
      return json(tokens(2));
    });
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: [back.pathname + back.search] }),
      { navigate },
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<App router={router} queryClient={queryClient} />);
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/signed-in'));
    return { router, release };
  }

  /** The page says it could not be read, and shows nothing of the first person. */
  async function expectNothingOfTheFirst() {
    await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toContain(COULD_NOT));
    expect(screen.queryByText(/Foundations/)).toBeNull();
    expect(screen.queryByText('Your account is approved.')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Courses' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Yes' })).toBeNull();
  }

  it('shows nothing of the first, after signing in and on Your account', async () => {
    const { router } = await arriveOver({ late: false });
    await expectNothingOfTheFirst();
    await act(() => router.navigate({ to: '/account' }));
    await screen.findByRole('heading', { level: 1, name: 'Your account' });
    await expectNothingOfTheFirst();
  });

  it('does not show an answer for the first that comes late', async () => {
    const { release } = await arriveOver({ late: true });
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await expectNothingOfTheFirst();
  });
});

// A renewal of the first person's tokens is still running when the second finishes signing in.
// The library stores what a renewal brings, so without care a reload would be the first again.
describe('a renewal for the person signed in before', () => {
  /** A promise, and the way to let it through. */
  function held() {
    let release = () => {};
    const promise = new Promise<void>((resolve) => (release = resolve));
    return { promise, release };
  }

  /** The first person signed in, with a renewal under way, and the second about to return. */
  async function renewing(kept: boolean, reply: Reply) {
    const auth = await signIn(1, kept);
    auth.signIn('button');
    const url = await destination();
    const returning = await start(new QueryClient(), true);
    const answer = held();
    tokenReplies.push(async () => {
      await answer.promise;
      return reply();
    });
    const renewal = returning.refresh().catch(() => false);
    await vi.waitFor(() => expect(tokenRequests).toHaveLength(1));
    tokenReplies.push(answers(2));
    const finish = () => returning.completeSignIn(callbackFor(url));
    return { auth: returning, finish, release: answer.release, renewal };
  }

  /** In memory, in the tab, and after a reload: the second person, and nothing of the first. */
  async function expectTheSecond(auth: { accessToken(): string | null }) {
    expect(auth.accessToken()).toBe(tokens(2).access_token);
    expect(allStored(sessionStorage)).not.toContain('refresh-1');
    const reloaded = await start();
    expect(reloaded.accessToken()).toBe(tokens(2).access_token);
  }

  it.each([
    ['ordinary', false],
    ['kept', true],
  ])('leaves the second signed in when the %s one is answered late', async (_kind, kept) => {
    const { auth, finish, release, renewal } = await renewing(kept, renews(1));
    await finish();
    release();
    expect(await renewal).toBe(false);
    await expectTheSecond(auth);
    expect(entry()).toBeNull();
    // Their Yes keeps their own.
    expect(auth.setKept(true)).toBe(true);
    expect(entry()).toBe('{"v":1,"refreshToken":"refresh-2"}');
  });

  it('leaves the second signed in when it is answered while the old one is revoked', async () => {
    const { auth, finish, release, renewal } = await renewing(true, renews(1));
    const revoking = held();
    revokeReply = async () => {
      await revoking.promise;
      return new Response('');
    };
    const finished = finish();
    await vi.waitFor(() => expect(revoked).toHaveLength(1));
    release();
    await renewal;
    revoking.release();
    await finished;
    await expectTheSecond(auth);
    expect(entry()).toBeNull();
  });

  it.each([
    ['refused', refused],
    ['not answered in the end', down],
  ])('leaves the entry of the second alone when the first is %s late', async (_how, reply) => {
    const { auth, finish, release, renewal } = await renewing(true, reply);
    await finish();
    auth.setKept(true);
    release();
    await renewal;
    expect(entry()).toBe('{"v":1,"refreshToken":"refresh-2"}');
    expect(auth.kept()).toBe(true);
    await expectTheSecond(auth);
  });

  it('does not make signing in wait when it is never answered', async () => {
    const { auth, finish } = await renewing(false, renews(1));
    await finish();
    await expectTheSecond(auth);
  });

  it('leaves nothing stored when the second signs out before it is answered', async () => {
    const { auth, finish, release } = await renewing(false, renews(1));
    await finish();
    const signingOut = auth.signOut();
    release();
    await signingOut;
    expect(allStored(sessionStorage)).not.toContain('refresh-');
    expect(revoked).toEqual(['refresh-2']);
    expect((await start()).accessToken()).toBeNull();
  });
});

// The old sign-in is revoked as a new one finishes. The service can take a while to answer.
describe('while the replaced sign-in is being revoked', () => {
  /** The return from Cognito, stopped where the old token's revoking is unanswered. */
  async function revoking(queryClient = new QueryClient()) {
    const auth = await signIn(1, true);
    auth.keepLinkToken('T'.repeat(43));
    auth.signInWithPassword();
    const url = await destination();
    const returning = await start(queryClient, true);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    revokeReply = async () => {
      await held;
      return new Response('');
    };
    tokenReplies.push(answers(2));
    const finished = returning.completeSignIn(callbackFor(url));
    return { auth: returning, finished, release, waiting: () => expect(revoked).toHaveLength(1) };
  }

  it('leaves a tab that connects Amazon kept, with its connection', async () => {
    const { auth, finished, release, waiting } = await revoking();
    await vi.waitFor(waiting);
    expect(auth.accessToken()).toBe(tokens(2).access_token);
    // A tab that found itself replaced would clear itself just after.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(auth.kept()).toBe(true);
    expect(auth.linkToken()).toBe('T'.repeat(43));
    release();
    await finished;
    expect(auth.kept()).toBe(true);
    expect(auth.linkToken()).toBe('T'.repeat(43));
    expect(entry()).toBe('{"v":1,"refreshToken":"refresh-2"}');
  });

  it('has already dropped what was read for the sign-in before', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['me'], 'read before');
    const { finished, release, waiting } = await revoking(queryClient);
    await vi.waitFor(waiting);
    expect(queryClient.getQueryData(['me'])).toBeUndefined();
    release();
    await finished;
  });
});

// The library stores the new tokens a moment before the tab takes them over.
it('writes the new tokens again over a renewal that got in between', async () => {
  const auth = await signIn(1, false);
  auth.signIn('button');
  const url = await destination();
  const returning = await start(new QueryClient(), true);
  const old = sessionStorage.getItem(TAB_USER)!;
  const real = Storage.prototype.setItem;
  let written = false;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    real.call(this, key, value);
    // Stands in for a late renewal of the first person, just after the library's write.
    if (!written && key === TAB_USER && value.includes('refresh-2')) {
      written = true;
      real.call(this, key, old);
    }
  });
  tokenReplies.push(answers(2));
  await returning.completeSignIn(callbackFor(url));
  expect(written).toBe(true);
  expect((await start()).accessToken()).toBe(tokens(2).access_token);
});
