// Starting a support session, the banner, hidden notes, and Stop
// (docs/specs/004-roles-and-admin/contracts/pages-and-text.md).
import { abilitiesOf, type Me, type Role, type SupportSessionView } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const ID = '019a0000-0000-4000-8000-000000000002';
const until = new Date(Date.now() + 30 * 60 * 1000).toISOString();
const asPat: SupportSessionView = { userId: ID, name: 'Pat', role: null, expiresAt: until };

let session: SupportSessionView | undefined;
let found: { roles: string[] };
let calls: { method: string; path: string; body: unknown }[];

/** The signed-in person's own role, and the role that a support view shows. */
let role: Role;
let viewed: Role;

const withRole = (one: Role) =>
  me({ roles: [one], abilities: abilitiesOf({ status: 'approved', roles: [one] }) });

const account = (): Me =>
  session ? { ...withRole(viewed), name: 'Pat', session } : withRole(role);

beforeEach(() => {
  session = undefined;
  role = 'support';
  viewed = 'guest';
  found = { roles: ['guest'] };
  calls = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : null;
      calls.push({ method, path: url.pathname, body });
      if (url.pathname === '/api/me') return json(account());
      if (url.pathname === '/api/notes') return json({ notes: [], nextCursor: null });
      if (url.pathname === '/api/admin/people') {
        const person = { userId: ID, name: 'Pat', email: 'pat@example.com', status: 'approved' };
        return json({ people: [{ ...person, ...found, version: 3 }], nextCursor: null });
      }
      if (url.pathname === '/api/support/session' && method === 'DELETE') {
        session = undefined;
        return new Response(null, { status: 204 });
      }
      if (url.pathname === '/api/support/session') {
        session = body?.role
          ? { userId: null, name: null, role: 'student', expiresAt: until }
          : asPat;
        return json(session);
      }
      return json({}, 404);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(address: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [address] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const button = (name: string) => screen.findByRole('button', { name });
const banner = () => screen.findByText(/^Viewing as/);
const sent = (path: string) => calls.filter((one) => one.path === path);

describe('/support', () => {
  it('is linked from the header and starts a role view', async () => {
    open('/support');
    expect(await screen.findByRole('link', { name: 'Support' })).toBeDefined();
    fireEvent.change(await screen.findByLabelText('Role'), { target: { value: 'student' } });
    fireEvent.click(await button('View as this role'));
    expect((await banner()).textContent).toBe(
      'Viewing as the Student role. You can look, but not change anything.',
    );
    expect(sent('/api/support/session')[0]).toMatchObject({
      method: 'PUT',
      body: { role: 'student' },
    });
  });

  it('finds a person by address and starts viewing as them', async () => {
    open('/support');
    fireEvent.change(await screen.findByLabelText('Email address'), {
      target: { value: 'pat@example.com' },
    });
    fireEvent.click(await button('Find'));
    fireEvent.click(await button('View as this person'));
    expect((await banner()).textContent).toContain('Viewing as Pat.');
    expect(sent('/api/support/session')[0]?.body).toEqual({ userId: ID });
  });

  it('offers no view of an administrator', async () => {
    found = { roles: ['administrator'] };
    open('/support');
    fireEvent.change(await screen.findByLabelText('Email address'), {
      target: { value: 'pat@example.com' },
    });
    fireEvent.click(await button('Find'));
    expect(await screen.findByText('Administrators and support cannot be viewed.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'View as this person' })).toBeNull();
  });

  it('is refused to anyone else', async () => {
    session = asPat;
    open('/support');
    expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
  });
});

describe('what Support offers', () => {
  const tools = () => [
    screen.queryByRole('heading', { name: 'View as a role' }),
    screen.queryByRole('heading', { name: 'View as a person' }),
  ];
  // In the section's bar the link's name goes on with its small line.
  const architecture = () => screen.queryByRole('link', { name: /^Architecture/ });
  const bar = () => screen.queryByRole('navigation', { name: 'Support pages' });
  const headerLink = () => screen.queryByRole('link', { name: 'Support' });
  const DESCRIPTION = 'See how this site is built, in diagrams you can explore.';
  const loaded = () => screen.findByRole('link', { name: 'Fast Tracks' });

  it('is both view tools and Architecture, for a support person', async () => {
    open('/support');
    expect(await screen.findByRole('link', { name: /^Architecture/ })).toBeDefined();
    expect(tools().every(Boolean)).toBe(true);
    expect(headerLink()).not.toBeNull();
    expect(architecture()?.getAttribute('href')).toBe('/support/architecture');
    // The bar replaces the link below the tools, and says which page this is.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('View as someone');
    expect(bar()?.textContent).toContain('How this site is built');
    expect(screen.queryByText(DESCRIPTION)).toBeNull();
    expect(within(bar()!).getByRole('link', { current: 'page' }).textContent).toContain(
      'View as someone',
    );
  });

  it('is Architecture alone, for an administrator', async () => {
    role = 'administrator';
    open('/support');
    expect(await screen.findByRole('link', { name: 'Architecture' })).toBeDefined();
    expect(headerLink()).not.toBeNull();
    expect(screen.getByText(DESCRIPTION)).toBeDefined();
    expect(tools()).toEqual([null, null]);
    // One page alone is no choice.
    expect(bar()).toBeNull();
  });

  it('is Architecture alone, in a support view of the administrator role', async () => {
    session = { userId: null, name: null, role: 'administrator', expiresAt: until };
    viewed = 'administrator';
    open('/support');
    expect(await screen.findByRole('link', { name: 'Architecture' })).toBeDefined();
    expect(tools()).toEqual([null, null]);
  });

  it.each<Role>(['guest', 'student', 'teacher'])('is nothing, for a %s', async (one) => {
    role = one;
    open('/support');
    await loaded();
    expect(await screen.findByText('You do not have access to this page.')).toBeDefined();
    expect(headerLink()).toBeNull();
    expect(architecture()).toBeNull();
    expect(tools()).toEqual([null, null]);
  });
});

describe('during a session', () => {
  beforeEach(() => {
    session = asPat;
  });

  it.each(['/', '/account', '/notes', '/admin', '/nowhere'])(
    'shows the banner and Stop on %s',
    async (address) => {
      open(address);
      expect(await banner()).toBeDefined();
      expect(await button('Stop')).toBeDefined();
    },
  );

  it('hides notes, and asks for none', async () => {
    open('/notes');
    expect(await screen.findByText('Notes are hidden during a support view.')).toBeDefined();
    expect(sent('/api/notes')).toHaveLength(0);
  });

  it('returns to the support person’s own view after Stop', async () => {
    open('/account');
    fireEvent.click(await button('Stop'));
    expect(await screen.findByRole('link', { name: 'Support' })).toBeDefined();
    expect(screen.queryByText(/^Viewing as/)).toBeNull();
    expect(sent('/api/support/session')[0]?.method).toBe('DELETE');
  });
});
