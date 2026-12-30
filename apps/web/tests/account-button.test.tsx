// The round button of the header and its panel (docs/specs/023-account-and-navigation FR-001 to
// FR-004; contracts/screens.md "Part 1: The Account Button and Panel").
import type { Me } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, openAccount, signedIn } from './support.ts';

const until = new Date(Date.now() + 60_000).toISOString();
const person: Me['session'] = {
  userId: '019a0000-0000-4000-8000-000000000002',
  // What a session calls a person can be an address: it is never shown or made into letters.
  name: 'pat@example.com',
  role: null,
  expiresAt: until,
};
const role: Me['session'] = { userId: null, name: null, role: 'student', expiresAt: until };

let accountReply: () => Response | Promise<Response>;
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  accountReply = () => json(me({ name: 'Ada Lovelace' }));
  navigate.mockReset();
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const { pathname } = new URL(
        String(input instanceof Request ? input.url : input),
        'https://site.example',
      );
      if (pathname === '/config.json') return json(config);
      if (pathname === '/api/me') return accountReply();
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(path = '/privacy') {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<App router={router} queryClient={queryClient} />);
}

const trigger = (name: string) => screen.findByRole('button', { name });
const panel = () => screen.getByRole('group', { name: 'Your account' });
const shownName = () => panel().querySelector('.account-name')?.textContent ?? null;
const note = () => panel().querySelector('.account-note')?.textContent ?? null;
const faces = () => [...document.querySelectorAll('.account .face')].map((one) => one.textContent);
/** A plain sign has a drawing and no letters. */
const plainSigns = () => document.querySelectorAll('.account .face svg').length;

describe('the round button and its panel', () => {
  it('shows the initials and the name, and leads to Your account and Sign out', async () => {
    open();
    const button = await trigger('Your account, AL');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('group', { name: 'Your account' })).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(button.getAttribute('aria-controls')!)).toBe(panel());
    expect(button.nextElementSibling).toBe(panel());
    expect(faces()).toEqual(['AL', 'AL']);
    expect(shownName()).toBe('Ada Lovelace');
    expect(note()).toBeNull();
    expect(within(panel()).getByRole('link', { name: 'Your account' }).getAttribute('href')).toBe(
      '/account',
    );
    expect(panel().textContent).not.toContain('@');

    fireEvent.click(within(panel()).getByRole('button', { name: 'Close' }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('says "No name yet" without one', async () => {
    accountReply = () => json(me());
    open();
    await vi.waitFor(async () => {
      await openAccount();
      expect(shownName()).toBe('No name yet');
    });
    expect(screen.getByRole('button', { name: 'Your account', expanded: true })).toBeTruthy();
    expect(plainSigns()).toBe(2);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['while the account loads', () => new Promise<Response>(() => {})],
    ['when the account cannot be read', () => new Response('', { status: 500 })],
  ])('has no name line %s, and both ways all the same', async (_when, reply) => {
    accountReply = reply;
    open();
    await openAccount();
    expect(shownName()).toBeNull();
    expect(plainSigns()).toBe(2);
    expect(within(panel()).getByRole('link', { name: 'Your account' })).toBeTruthy();
    expect(within(panel()).getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('speaks of the person viewed only, and says whom "Sign out" is for', async () => {
    accountReply = () => json(me({ name: 'Pat Example', session: person }));
    open();
    fireEvent.click(await trigger('Your account, PE'));
    expect(shownName()).toBe('Pat Example');
    expect(note()).toBe('You are viewing as this person. Sign out signs you out, not them.');
    expect(panel().textContent).not.toContain('pat@');
  });

  it('makes no letters from the session’s name for a person with none', async () => {
    accountReply = () => json(me({ session: person }));
    open();
    await vi.waitFor(async () => {
      await openAccount();
      expect(shownName()).toBe('No name yet');
    });
    expect(plainSigns()).toBe(2);
  });

  it('names the role in a view of a role, whatever the account holds', async () => {
    accountReply = () => json(me({ name: 'Ada Lovelace', session: role }));
    open();
    await vi.waitFor(async () => {
      await openAccount();
      expect(shownName()).toBe('Student role');
    });
    expect(screen.getByRole('button', { name: 'Your account', expanded: true })).toBeTruthy();
    expect(plainSigns()).toBe(2);
    expect(note()).toBe('You are viewing as this role. Sign out signs you out.');
  });

  it.each([
    ['/account', 'true'],
    ['/privacy', 'false'],
  ])('at %s has its ring: %s', async (path, ring) => {
    open(path);
    expect((await trigger('Your account, AL')).getAttribute('data-here')).toBe(ring);
  });

  it('signs out once', async () => {
    open();
    fireEvent.click(await trigger('Your account, AL'));
    fireEvent.click(within(panel()).getByRole('button', { name: 'Sign out' }));
    expect(screen.queryByRole('button', { name: /^Your account/ })).toBeNull();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(new URL(navigate.mock.calls[0]![0]).pathname).toBe('/logout');
  });

  it('is not there for a visitor', async () => {
    sessionStorage.clear();
    open();
    await trigger('Sign in');
    expect(screen.queryByRole('button', { name: /^Your account/ })).toBeNull();
  });
});
