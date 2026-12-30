// What the header holds, and how the menu opens and closes
// (docs/design/header-and-footer.md). Sizes, and what only a real browser can show, such as a
// page that does not move, are tested in tests/browser/header.spec.ts.
import { abilitiesOf, type Me, type Role } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn, openAccount } from './support.ts';

const ENTRY = 'hs-ssom.kept-sign-in';
const PUBLIC = ['/', '/privacy', '/no-such-page'] as const;
const HEADINGS = {
  '/': 'Come hungry. Leave on fire.',
  '/privacy': 'Privacy',
  '/no-such-page': 'Page not found',
} as const;

let signUp: 'open' | 'closed';
let accountReply: () => Response | Promise<Response>;
let tokenReply: () => Response | Promise<Response>;
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  signUp = 'open';
  accountReply = () => json(withRole('student'));
  tokenReply = () => json({ access_token: 'renewed', token_type: 'Bearer', expires_in: 3600 });
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const { pathname } = new URL(
        String(input instanceof Request ? input.url : input),
        'https://site.example',
      );
      if (pathname === '/config.json') return json({ ...config, signUp });
      if (pathname === '/oauth2/token') return tokenReply();
      if (pathname === '/oauth2/revoke') return new Response('');
      if (pathname === '/api/me') return accountReply();
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

const withRole = (role: Role): Me =>
  me({ roles: [role], abilities: abilitiesOf({ status: 'approved', roles: [role] }) });

function open(path: string, queryClient = createQueryClient()) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  render(<App router={router} queryClient={queryClient} />);
  return router;
}

const header = () => screen.getByRole('banner');
/** The buttons in sight, by their names. Those in the closed panel are not. */
const headerButtons = () =>
  [...header().querySelectorAll('button')]
    .filter((button) => !button.closest('[hidden]'))
    .map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim());
const panel = () => within(header()).getByRole('group', { name: 'Your account' });

/** The panel of the round button holds "Your account" and the way out. */
async function expectTheWayOut() {
  await openAccount();
  expect(within(panel()).getByRole('link', { name: 'Your account' }).getAttribute('href')).toBe(
    '/account',
  );
  expect(within(panel()).getByRole('button', { name: 'Sign out' })).toBeTruthy();
}
const menuLinks = () =>
  [...header().querySelectorAll('nav a')].map((link) => link.textContent ?? '');
const nav = () => header().querySelector('nav.site-menu');
const menuButton = () => header().querySelector<HTMLButtonElement>('.site-menu-button')!;
const expanded = () => menuButton().getAttribute('aria-expanded');
const settled = () => new Promise((resolve) => setTimeout(resolve, 30));

/** The heading of a public page, which is there without waiting for sign-in. */
const shown = (path: keyof typeof HEADINGS) =>
  screen.findByRole('heading', { level: 1, name: HEADINGS[path] });

const MENUS: Record<Role, string[]> = {
  guest: ['Home', 'Fast Tracks'],
  student: ['Home', 'Fast Tracks', 'Courses'],
  teacher: ['Home', 'Fast Tracks', 'Courses', 'Teach'],
  administrator: ['Home', 'Fast Tracks', 'Courses', 'Teach', 'Admin', 'Support'],
  support: ['Home', 'Fast Tracks', 'Courses', 'Admin', 'Support'],
};

describe.each(PUBLIC)('the header on %s', (path) => {
  it('offers a visitor "Sign in" and "Sign up", and no menu', async () => {
    open(path);
    await shown(path);
    await vi.waitFor(() => expect(headerButtons()).toEqual(['Sign in', 'Sign up']));
    expect(nav()).toBeNull();
    const [signIn] = within(header()).getAllByRole<HTMLButtonElement>('button');
    await vi.waitFor(() => expect(signIn!.disabled).toBe(false));
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(signIn!);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(new URL(navigate.mock.calls[0]![0]).pathname).toBe('/oauth2/authorize');
  });

  it('offers "Sign in" only while sign-up is closed', async () => {
    signUp = 'closed';
    open(path);
    await shown(path);
    await vi.waitFor(() =>
      expect(within(header()).getByRole<HTMLButtonElement>('button').disabled).toBe(false),
    );
    await settled();
    expect(headerButtons()).toEqual(['Sign in']);
  });

  it.each(Object.keys(MENUS) as Role[])('gives a %s their pages and the way out', async (role) => {
    accountReply = () => json(withRole(role));
    signedIn();
    open(path);
    await shown(path);
    await vi.waitFor(() => expect(menuLinks()).toEqual(MENUS[role]));
    expect(headerButtons()).toEqual(['Menu', 'Your account']);
    expect(within(header()).getByRole('navigation', { name: 'Your pages' })).toBeTruthy();
    // Administrators have the Architecture page only, so "Support" leads there.
    const support = menuLinks().includes('Support')
      ? within(header()).getByRole('link', { name: 'Support' }).getAttribute('href')
      : undefined;
    expect(support).toBe(
      { administrator: '/support/architecture', support: '/support' }[role as 'support'],
    );
    await expectTheWayOut();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows its content and no buttons while a kept sign-in is checked', async () => {
    localStorage.setItem(ENTRY, JSON.stringify({ v: 1, refreshToken: 'kept-token' }));
    tokenReply = () => new Promise<Response>(() => {});
    open(path);
    await shown(path);
    await settled();
    expect(headerButtons()).toEqual([]);
    expect(nav()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('has no buttons when a kept sign-in cannot be checked', async () => {
    localStorage.setItem(ENTRY, JSON.stringify({ v: 1, refreshToken: 'kept-token' }));
    tokenReply = () => Promise.reject<Response>(new TypeError('Failed to fetch'));
    open(path);
    await shown(path);
    await settled();
    expect(headerButtons()).toEqual([]);
    expect(nav()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(localStorage.getItem(ENTRY)).toContain('kept-token');
  });

  it('is a visitor’s when a kept sign-in is refused', async () => {
    localStorage.setItem(ENTRY, JSON.stringify({ v: 1, refreshToken: 'kept-token' }));
    tokenReply = () => json({ error: 'invalid_grant' }, 400);
    open(path);
    await shown(path);
    await vi.waitFor(() => expect(headerButtons()).toEqual(['Sign in', 'Sign up']));
    expect(nav()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('is a visitor’s after another tab ended the sign-in', async () => {
    localStorage.setItem(ENTRY, JSON.stringify({ v: 1, refreshToken: 'kept-token' }));
    open(path);
    await shown(path);
    await vi.waitFor(() => expect(nav()).toBeTruthy());
    localStorage.removeItem(ENTRY);
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: ENTRY }));
    });
    await vi.waitFor(() => expect(headerButtons()).toEqual(['Sign in', 'Sign up']));
    expect(nav()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('has the dove and name only while signing out', async () => {
    signedIn();
    open(path);
    await shown(path);
    await vi.waitFor(() => expect(nav()).toBeTruthy());
    await openAccount();
    fireEvent.click(within(header()).getByRole('button', { name: 'Sign out' }));
    expect(nav()).toBeNull();
    expect(headerButtons()).toEqual([]);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(new URL(navigate.mock.calls[0]![0]).pathname).toBe('/logout');
    expect(headerButtons()).toEqual([]);
  });
});

describe.each(['/privacy', '/account'])('the menu of a person on %s', (path) => {
  beforeEach(() => signedIn());

  it.each(['new', 'waiting', 'declined', 'suspended'] as const)(
    'who is %s has no menu, and Your account and Sign out behind the round button',
    async (status) => {
      accountReply = () => json(me({ status, roles: ['guest'] }));
      open(path);
      await vi.waitFor(() => expect(headerButtons()).toEqual(['Your account']));
      await settled();
      expect(headerButtons()).toEqual(['Your account']);
      expect(nav()).toBeNull();
      await expectTheWayOut();
    },
  );

  it('whose account cannot be read has Your account and Sign out all the same', async () => {
    accountReply = () => new Response('', { status: 500 });
    open(path);
    await vi.waitFor(() => expect(headerButtons()).toEqual(['Your account']));
    await settled();
    expect(nav()).toBeNull();
    await expectTheWayOut();
  });

  it('in a support view has what the viewed role would have', async () => {
    const session = {
      userId: null,
      name: null,
      role: 'teacher' as const,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    accountReply = () => json({ ...withRole('teacher'), session });
    open(path);
    await vi.waitFor(() => expect(menuLinks()).toEqual(MENUS.teacher));
  });
});

it('has the dove and name only on a member page whose sign-in ended', async () => {
  signedIn();
  accountReply = () => json({ message: 'refused' }, 401);
  // No second tries: the app waits for seconds between them.
  open('/account', new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  expect(await screen.findByText('Your sign-in has expired.')).toBeTruthy();
  expect(nav()).toBeNull();
  expect(headerButtons()).toEqual([]);
});

describe('the menu', () => {
  // These tests apply the styles for a wide window, where the button is not shown and so cannot
  // take the focus. This stands for a narrow one.
  const narrow = document.createElement('style');
  narrow.textContent = '.site-menu-button { display: inline-flex !important; }';
  beforeEach(() => document.head.append(narrow));
  afterEach(() => narrow.remove());

  async function opened(path = '/privacy') {
    signedIn();
    const router = open(path);
    await vi.waitFor(() => expect(menuLinks()).toEqual(MENUS.student));
    expect(expanded()).toBe('false');
    fireEvent.click(menuButton());
    expect(expanded()).toBe('true');
    expect(nav()!.getAttribute('data-open')).toBe('true');
    return router;
  }

  const link = (name: string) =>
    [...header().querySelectorAll<HTMLAnchorElement>('nav a')].find((a) => a.textContent === name)!;

  it('names the list it opens, and closes when "Menu" is pressed again', async () => {
    await opened();
    const list = document.getElementById(menuButton().getAttribute('aria-controls')!);
    expect(list?.classList.contains('site-menu-list')).toBe(true);
    fireEvent.click(menuButton());
    expect(expanded()).toBe('false');
  });

  it('marks the present page, and Home only on the home page', async () => {
    await opened('/courses');
    expect(link('Courses').getAttribute('aria-current')).toBe('page');
    expect(link('Home').hasAttribute('aria-current')).toBe(false);
    expect(
      within(header())
        .getByRole('link', { name: /Holy Spirit/ })
        .hasAttribute('aria-current'),
    ).toBe(false);
  });

  it('closes on Escape, with the focus on "Menu", and nothing else hears the key', async () => {
    await opened();
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    link('Courses').focus();
    fireEvent.keyDown(link('Courses'), { key: 'Escape' });
    expect(expanded()).toBe('false');
    expect(document.activeElement).toBe(menuButton());
    expect(heard).not.toHaveBeenCalled();
    // Closed, it leaves the key alone.
    fireEvent.keyDown(menuButton(), { key: 'Escape' });
    expect(heard).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', heard);
  });

  it('closes on a press outside, not inside, and does not move the focus', async () => {
    await opened();
    fireEvent.pointerDown(link('Courses'));
    expect(expanded()).toBe('true');
    const outside = screen.getByRole('heading', { level: 1 });
    fireEvent.pointerDown(outside);
    expect(expanded()).toBe('false');
    expect(document.activeElement).toBe(document.body);
  });

  it('closes when the focus moves on past it, but not when no element is named', async () => {
    await opened();
    fireEvent.blur(link('Home'), { relatedTarget: null });
    expect(expanded()).toBe('true');
    fireEvent.blur(link('Home'), { relatedTarget: link('Courses') });
    expect(expanded()).toBe('true');
    const privacy = within(screen.getByRole('contentinfo')).getByRole('link');
    fireEvent.blur(link('Home'), { relatedTarget: privacy });
    expect(expanded()).toBe('false');
  });

  it('closes when a link to the present page is chosen, with the focus on "Menu"', async () => {
    await opened('/courses');
    link('Courses').focus();
    fireEvent.click(link('Courses'));
    expect(expanded()).toBe('false');
    expect(document.activeElement).toBe(menuButton());
  });

  it('closes when a link to another page is chosen', async () => {
    const router = await opened();
    fireEvent.click(link('Courses'));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/courses'));
    await vi.waitFor(() => expect(expanded()).toBe('false'));
  });

  it('closes on Back, and stays closed on Forward', async () => {
    signedIn();
    const router = open('/no-such-page');
    await vi.waitFor(() => expect(nav()).toBeTruthy());
    act(() => router.history.push('/no-such-page?again=1'));
    await vi.waitFor(() => expect(router.state.location.href).toContain('again'));
    fireEvent.click(menuButton());
    expect(expanded()).toBe('true');
    act(() => router.history.back());
    await vi.waitFor(() => expect(expanded()).toBe('false'));
    act(() => router.history.forward());
    await vi.waitFor(() => expect(router.state.location.href).toContain('again'));
    expect(expanded()).toBe('false');
  });
});
