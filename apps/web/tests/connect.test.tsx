// The connect page, for an Amazon sign-in with no account yet
// (docs/specs/006-amazon-sign-in/contracts/pages-and-text.md).
import type { Me, Signin } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn, openAccount } from './support.ts';

const EMAIL = 'ada@example.com';
const TOKEN = 'T'.repeat(43);
const KEPT = 'hs-ssom.link-token';

let account: Me;
let signin: Signin | undefined;
/** What the next call to a path answers, when not the usual. */
let failures: Record<string, number>;
let requests: { method: string; path: string; body: unknown }[];
const navigate = vi.fn<(url: string) => void>();

const failure = (status: number) =>
  json({ error: { code: 'internal_error', message: 'x' }, correlationId: 'ref-1' }, status);

beforeEach(() => {
  account = me({ status: 'none' });
  signin = { provider: 'amazon', next: 'code', email: EMAIL };
  failures = {};
  requests = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'https://site.example').pathname;
      if (path === '/config.json') return json(config);
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined;
      requests.push({ method, path, body });
      const status = failures[path];
      if (status !== undefined) return failure(status);
      if (path === '/api/me') return json(account);
      if (path === '/api/me/signin') return signin ? json(signin) : failure(404);
      if (path === '/api/me/signin/code') return new Response(null, { status: 204 });
      if (path === '/api/me/signin/code/confirm') {
        account = me({ name: 'Ada', status: 'waiting' });
        return json(account);
      }
      if (path === '/api/me/signin/link') return json({ linkToken: TOKEN });
      if (path === '/api/me/signin/link/confirm') return json(account);
      throw new Error(`Unexpected request: ${method} ${path}`);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  navigate.mockClear();
});

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/account'] }), {
    navigate,
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const button = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => fireEvent.click(await button(name));
const asked = (path: string) => requests.filter((one) => one.path === path);

async function typeCode(code: string) {
  fireEvent.change(await screen.findByLabelText('Code'), { target: { value: code } });
  await press('Confirm');
}

describe('a new person', () => {
  it('is offered a code, enters it, and then waits for approval', async () => {
    open();
    expect(
      await screen.findByText(
        `You signed in with Amazon as ${EMAIL}. To check that this address is yours, we will email you a code.`,
      ),
    ).toBeTruthy();
    expect(asked('/api/me/signin/code')).toHaveLength(0);

    await press('Email me a code');
    expect(await screen.findByText(`Enter the 6-digit code we sent to ${EMAIL}.`)).toBeTruthy();
    await typeCode(' 123456 ');

    expect(
      await screen.findByText('Your request is waiting for the school to review it.'),
    ).toBeTruthy();
    expect(asked('/api/me/signin/code/confirm')[0]?.body).toEqual({ code: '123456' });
  });

  it('can ask for a new code', async () => {
    open();
    await press('Email me a code');
    await press('Send a new code');
    await vi.waitFor(() => expect(asked('/api/me/signin/code')).toHaveLength(2));
  });

  it.each([
    [400, 'That code did not work. Check it, or send a new one.'],
    [429, 'Too many tries. Wait a while, then try again.'],
    [500, 'Something went wrong. Nothing was changed. Try again.'],
  ])('is told what happened when the answer is %i', async (status, message) => {
    open();
    await press('Email me a code');
    failures['/api/me/signin/code/confirm'] = status;
    await typeCode('000000');
    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it('is told, without asking the service, that a code has six digits', async () => {
    open();
    await press('Email me a code');
    await typeCode('12');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'That code did not work. Check it, or send a new one.',
    );
    expect(asked('/api/me/signin/code/confirm')).toHaveLength(0);
  });

  it('is told when too many codes have been sent', async () => {
    failures['/api/me/signin/code'] = 429;
    open();
    await press('Email me a code');
    expect((await screen.findByRole('alert')).textContent).toContain('Too many tries.');
    expect(screen.queryByLabelText('Code')).toBeNull();
  });
});

describe('someone with an account already', () => {
  beforeEach(() => {
    signin = { provider: 'amazon', next: 'password', email: EMAIL };
  });

  it('is sent to sign in with the password, keeping the token in this tab', async () => {
    open();
    expect(
      await screen.findByText(
        `An account for ${EMAIL} already exists. Sign in with its password once, and Amazon will be connected to it.`,
      ),
    ).toBeTruthy();
    await press('Sign in with password');

    await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
    const url = new URL(String(navigate.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/oauth2/authorize');
    // A fresh password sign-in, whatever Cognito remembers of the Amazon one.
    expect(url.searchParams.get('prompt')).toBe('login');
    expect(url.searchParams.get('identity_provider')).toBe('COGNITO');
    // The token never goes into an address.
    expect(url.href).not.toContain(TOKEN);
    expect(sessionStorage.getItem(KEPT)).toBe(TOKEN);
    expect(localStorage.length).toBe(0);
  });

  it('stays put when the connection cannot be started', async () => {
    failures['/api/me/signin/link'] = 500;
    open();
    await press('Sign in with password');
    expect((await screen.findByRole('alert')).textContent).toContain('Something went wrong.');
    expect(navigate).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(KEPT)).toBeNull();
  });
});

describe.each([
  [
    'taken',
    EMAIL,
    `An account for ${EMAIL} already exists. Sign in the way you did before, or contact the school.`,
  ],
  [
    'no-email',
    null,
    'Amazon did not share an email address, so we cannot set up your account. You can sign up with your email address instead.',
  ],
] as const)('the state "%s"', (next, email, text) => {
  it('explains, and offers only to sign out', async () => {
    signin = { provider: 'amazon', next, email };
    open();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    // One in the header's panel, and one under the explanation.
    await openAccount();
    expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(2);
  });
});

// docs/specs/014-production/contracts/sign-up.md "The pages".
describe('while sign-up is closed', () => {
  beforeEach(() => {
    const answer = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) =>
      String(input).endsWith('/config.json')
        ? json({ ...config, signUp: 'closed' })
        : answer(input, init),
    );
  });

  it('does not offer a sign-up when Amazon shared no address', async () => {
    signin = { provider: 'amazon', next: 'no-email', email: null };
    open();
    expect(
      await screen.findByText(
        'Amazon did not share an email address, so we cannot set up your account.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/sign up/i)).toBeNull();
    await openAccount();
    expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(2);
  });
});

describe('an account with nothing to set up', () => {
  it('says to contact the school', async () => {
    signin = undefined;
    open();
    expect(await screen.findByText('Your account is not set up. Contact the school.')).toBeTruthy();
  });

  it('can try again when the state cannot be read', async () => {
    failures['/api/me/signin'] = 500;
    open();
    expect((await screen.findByRole('alert')).textContent).toContain('Something went wrong.');
    delete failures['/api/me/signin'];
    await press('Retry');
    expect(await button('Email me a code')).toBeTruthy();
  });
});

describe('after the password sign-in', () => {
  const question = 'Connect Amazon to this account? You will then be able to sign in with either.';

  beforeEach(() => {
    account = me({ status: 'approved' });
    sessionStorage.setItem(KEPT, TOKEN);
  });

  it('asks first, then connects', async () => {
    open();
    expect(await screen.findByText(question)).toBeTruthy();
    expect(asked('/api/me/signin/link/confirm')).toHaveLength(0);

    await press('Connect Amazon');
    expect(await screen.findByText('Amazon is connected.')).toBeTruthy();
    expect(asked('/api/me/signin/link/confirm')[0]?.body).toEqual({ linkToken: TOKEN });
    expect(sessionStorage.getItem(KEPT)).toBeNull();
    expect(screen.queryByText(question)).toBeNull();
  });

  it('connects nothing on "Not now"', async () => {
    open();
    await press('Not now');
    expect(screen.queryByText(question)).toBeNull();
    expect(asked('/api/me/signin/link/confirm')).toHaveLength(0);
    expect(sessionStorage.getItem(KEPT)).toBeNull();
  });

  it.each([
    [410, 'That took too long. Choose Continue with Amazon again.'],
    [403, 'That account uses a different email address, so Amazon was not connected.'],
  ])('gives up, and says why, when the answer is %i', async (status, message) => {
    failures['/api/me/signin/link/confirm'] = status;
    open();
    await press('Connect Amazon');
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(sessionStorage.getItem(KEPT)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Connect Amazon' })).toBeNull();
  });

  it('can be tried again after a failure', async () => {
    failures['/api/me/signin/link/confirm'] = 500;
    open();
    await press('Connect Amazon');
    expect((await screen.findByRole('alert')).textContent).toContain('Nothing was changed.');
    expect(sessionStorage.getItem(KEPT)).toBe(TOKEN);
    delete failures['/api/me/signin/link/confirm'];
    await press('Connect Amazon');
    expect(await screen.findByText('Amazon is connected.')).toBeTruthy();
  });

  it('asks nothing in a tab that started no connection', async () => {
    sessionStorage.removeItem(KEPT);
    open();
    expect(await screen.findByText('Your account is approved.')).toBeTruthy();
    expect(screen.queryByText(question)).toBeNull();
  });
});
