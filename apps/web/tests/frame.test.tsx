// The frame every page shares: header, one main area, footer, and the browser tab's title
// (docs/specs/008-bright-flame-branding/contracts/pages-and-text.md).
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
  signUp: 'open',
  environment: 'dev',
};
const SCHOOL = 'Holy Spirit Supernatural School of Ministry';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => new Response(JSON.stringify(config))),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
  document.title = '';
});

function open(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

describe.each([
  ['/', SCHOOL, 'Come hungry. Leave on fire.'],
  ['/notes', 'Your notes · HS-SSOM', 'Your notes'],
  ['/account', 'Your account · HS-SSOM', 'Your account'],
  ['/signed-in', 'Signing in · HS-SSOM', 'Signing in'],
  ['/auth/callback', 'Signing in · HS-SSOM', 'Signing in'],
  ['/no-such-page', 'Page not found · HS-SSOM', 'Page not found'],
])('the page frame on %s', (path, tabTitle, heading) => {
  it('names the page in the tab and in its only main heading', async () => {
    open(path);
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toBe(tabTitle));
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('has a header whose name leads home, with a decorative dove', async () => {
    open(path);
    const header = await screen.findByRole('banner');
    // Both names are in the page; the style file shows the one that fits the screen. These
    // tests apply the styles for a wide one, so the link is read by its long name.
    const home = within(header).getByRole('link', { name: /Holy Spirit Supernatural/ });
    expect(home.getAttribute('href')).toBe('/');
    expect(home.textContent).toContain('HS-SSOM');
    expect(home.textContent).toContain('School of Ministry');
    // An empty "alt" tells screen readers to skip a picture that adds nothing.
    expect(header.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('has a footer with only the copyright, with the present year, and Privacy', async () => {
    open(path);
    const footer = await screen.findByRole('contentinfo');
    const year = new Date().getFullYear();
    // Both names are in the page; the style file shows the one that fits the screen.
    expect(footer.textContent?.replace(/\s+/g, ' ')).toContain(`© ${year} ${SCHOOL}`);
    expect(footer.querySelector('.footer-narrow')?.textContent).toBe('HS-SSOM');
    const links = within(footer)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);
    expect(links).toEqual([['Privacy', '/privacy']]);
    expect(within(footer).queryByRole('navigation')).toBeNull();
    expect(within(footer).queryByRole('heading')).toBeNull();
    expect(footer.querySelectorAll('button')).toHaveLength(0);
  });
});

// "/account" asks a signed-out visitor to sign in, which is a page that works.
it.each(['/', '/privacy', '/account'])(
  'the header or footer link to %s leads to a page',
  async (path) => {
    open(path);
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).toBeNull();
  },
);
