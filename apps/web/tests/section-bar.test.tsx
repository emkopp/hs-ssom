// The bar of a section's pages (docs/specs/023-account-and-navigation FR-007, FR-008;
// contracts/screens.md "The Bar of a Section").
import { abilitiesOf, type Me, type Role } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ID = '019a0000-0000-4000-8000-000000000002';

const withRole = (...roles: Role[]): Me =>
  me({ roles, abilities: abilitiesOf({ status: 'approved', roles }) });

let accountReply: () => Response | Promise<Response>;

beforeEach(() => {
  accountReply = () => json(withRole('administrator'));
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const path = new URL(String(input), 'https://site.example').pathname;
      if (path === '/config.json') return json(config);
      if (path === '/api/me') return accountReply();
      if (path === '/api/admin/queue') return json({ people: [], nextCursor: null });
      if (path === '/api/admin/people') return json({ people: [], nextCursor: null });
      if (path === `/api/admin/people/${ID}`) return new Promise<Response>(() => {});
      return json({ items: [] });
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
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<App router={router} queryClient={queryClient} />);
}

const bar = (name: string) => screen.queryByRole('navigation', { name });
const titles = (nav: HTMLElement) =>
  [...nav.querySelectorAll('.option-title')].map((one) => one.textContent);
const present = (nav: HTMLElement) =>
  [...nav.querySelectorAll('[aria-current="page"] .option-title')].map((one) => one.textContent);

describe('the bar of Admin', () => {
  it.each([
    ['/admin', 'Approval requests'],
    ['/admin/people', 'People'],
    ['/admin/classes', 'Classes'],
    [`/admin/people/${ID}`, 'People'],
  ])('at %s marks %s and nothing else', async (address, title) => {
    open(address);
    const nav = await screen.findByRole('navigation', { name: 'Admin pages' });
    expect(titles(nav)).toEqual(['Approval requests', 'People', 'Classes']);
    expect(present(nav)).toEqual([title]);
    expect(within(nav).getAllByRole('link')[0]!.getAttribute('href')).toBe('/admin');
  });

  it('is not there while the account is loading', async () => {
    accountReply = () => new Promise<Response>(() => {});
    open('/admin');
    await screen.findByText('Loading…');
    expect(bar('Admin pages')).toBeNull();
  });

  it('is not there when the account cannot be read', async () => {
    accountReply = () => json({ error: { code: 'internal_error', message: 'No.' } }, 500);
    open('/admin');
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be loaded/);
    expect(bar('Admin pages')).toBeNull();
  });

  it('is not there for someone who is refused', async () => {
    accountReply = () => json(withRole('student'));
    open('/admin');
    await screen.findByText('You do not have access to this page.');
    expect(bar('Admin pages')).toBeNull();
  });

  it('goes at once on signing out', async () => {
    open('/admin');
    await screen.findByRole('navigation', { name: 'Admin pages' });
    const account = screen.queryByRole('button', { name: /^Your account/ });
    if (account) fireEvent.click(account);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByText('Signing out…');
    expect(bar('Admin pages')).toBeNull();
  });
});

describe('the bar of Support', () => {
  it.each([
    ['/support', 'View as someone'],
    ['/support/architecture', 'Architecture'],
  ])('at %s marks %s and nothing else', async (address, title) => {
    accountReply = () => json(withRole('support'));
    open(address);
    const nav = await screen.findByRole('navigation', { name: 'Support pages' });
    expect(titles(nav)).toEqual(['View as someone', 'Architecture']);
    expect(present(nav)).toEqual([title]);
  });

  it('is left out where there is one page only', async () => {
    open('/support/architecture');
    await screen.findByRole('heading', { level: 1, name: 'Architecture' });
    await screen.findByRole('link', { name: 'Fast Tracks' });
    expect(bar('Support pages')).toBeNull();
  });
});
