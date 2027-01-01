// Where people arrive, and that nothing offers notes while they are hidden
// (docs/specs/011-hide-notes/contracts/pages-and-access.md). Arriving from the sign-in pages is in
// auth.test.tsx.
import { abilitiesOf, ROLES, type Me, type Role } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

vi.mock('../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: false }));

let accountReply: () => Response | Promise<Response>;
let requested: string[];
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  requested = [];
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      requested.push(pathname);
      if (pathname === '/config.json') return json(config);
      if (pathname === '/api/me') return accountReply();
      if (pathname === '/api/courses') return json({ courses: [] });
      if (pathname === '/api/classes') return json({ classes: [] });
      if (pathname === '/api/me/completions') return json({ completions: [] });
      if (pathname === '/api/me/links') return json({ links: {}, private: true, version: 0 });
      // A password account with no record has nothing to set up with Amazon.
      if (pathname === '/api/me/signin') return json({}, 404);
      return json({ people: [], nextCursor: null });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

/** An approved person's account, with the abilities their role has today. */
const withRole = (role: Role): Me =>
  me({ roles: [role], abilities: abilitiesOf({ status: 'approved', roles: [role] }) });

/** Opens the last of the addresses, as if the others were visited before it. */
function open(...addresses: string[]) {
  const history = createMemoryHistory({
    initialEntries: addresses,
    initialIndex: addresses.length - 1,
  });
  const router = createAppRouter(history, { navigate });
  // No second tries: the app waits for seconds between them.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<App router={router} queryClient={queryClient} />);
  return router;
}

const mainHeading = async () => (await screen.findByRole('heading', { level: 1 })).textContent;

describe('an old link to the notes page', () => {
  beforeEach(() => signedIn());

  it.each<[Role, string, string]>([
    ['student', '/courses', 'Courses'],
    ['teacher', '/courses', 'Courses'],
    ['administrator', '/courses', 'Courses'],
    ['support', '/courses', 'Courses'],
    ['guest', '/account', 'Your account'],
  ])('takes an approved %s to %s', async (role, path, heading) => {
    accountReply = () => json(withRole(role));
    const router = open('/notes');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe(path));
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy();
    expect(requested).not.toContain('/api/notes');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['new', 'waiting', 'declined', 'suspended', 'none'] as const)(
    'takes a person who is %s to /account',
    async (status) => {
      accountReply = () => json(me({ status }));
      const router = open('/notes');
      await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
      expect(requested).not.toContain('/api/notes');
    },
  );

  it.each(ROLES)('arrives with Fast Tracks first in the header of an approved %s', async (role) => {
    accountReply = () => json(withRole(role));
    open('/notes');
    const header = await screen.findByRole('navigation', { name: 'Your pages' });
    // Home stands above it in the menu and is not one of the member's pages (spec 016, 022).
    await vi.waitFor(() =>
      expect(
        within(header)
          .getAllByRole('link')
          .slice(0, 2)
          .map((link) => link.textContent),
      ).toEqual(['Home', 'Fast Tracks']),
    );
  });

  it('is not where the Back button returns to', async () => {
    accountReply = () => json(withRole('student'));
    const router = open('/privacy', '/notes');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/courses'));
    router.history.back();
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/privacy'));
  });

  it('says "Signing in", not "Your notes", while it waits', async () => {
    accountReply = () => new Promise<Response>(() => {});
    open('/notes');
    expect((await screen.findByText('Loading…')).classList.contains('muted')).toBe(true);
    expect(await mainHeading()).toBe('Signing in');
    await vi.waitFor(() => expect(document.title).toBe('Signing in · HS-SSOM'));
    expect(screen.queryByText(/notes/i)).toBeNull();
  });

  it('asks a visitor to sign in first', async () => {
    sessionStorage.clear();
    open('/notes');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(new URL(String(navigate.mock.calls[0]?.[0])).pathname).toBe('/oauth2/authorize');
    expect(await mainHeading()).toBe('Signing in');
    expect(requested).toEqual(['/config.json']);
  });

  it('says so, and offers Retry, when the account cannot be read', async () => {
    accountReply = () => json({}, 500);
    const router = open('/notes');
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your account could not be loaded.',
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/notes');
  });
});

// SC-001.
describe('no page links to notes', () => {
  const notesLinks = () => document.querySelectorAll('a[href^="/notes"]');

  it.each(['/', '/privacy'])('for a visitor on %s', async (path) => {
    open(path);
    await mainHeading();
    expect(notesLinks()).toHaveLength(0);
  });

  for (const role of ROLES) {
    it.each(['/', '/account', '/courses', '/teach', '/admin', '/support', '/privacy'])(
      `for an approved ${role} on %s`,
      async (path) => {
        signedIn();
        accountReply = () => json(withRole(role));
        open(path);
        await mainHeading();
        // The links follow the account, so it must have been read.
        if (path !== '/privacy') {
          await vi.waitFor(() => expect(requested).toContain('/api/me'));
          // The home page has it twice: in the header and in its dark bar.
          const places = path === '/' ? 2 : 1;
          await vi.waitFor(() =>
            expect(screen.queryAllByRole('link', { name: 'Courses' })).toHaveLength(
              role === 'guest' ? 0 : places,
            ),
          );
        }
        expect(notesLinks()).toHaveLength(0);
      },
    );
  }

  it('in a support view', async () => {
    signedIn();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    accountReply = () =>
      json({
        ...withRole('student'),
        session: { userId: null, name: null, role: 'student', expiresAt },
      });
    open('/account');
    expect(await screen.findByText(/^Viewing as/)).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Courses' })).toBeTruthy();
    expect(notesLinks()).toHaveLength(0);
  });
});
