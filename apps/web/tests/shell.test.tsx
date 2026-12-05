import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';

const valid = {
  region: 'us-east-2',
  userPoolId: 'example-pool',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
};

function open(path: string, configResponse: () => Response) {
  const fetchFn = vi.fn<typeof fetch>(async () => configResponse());
  vi.stubGlobal('fetch', fetchFn);
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<App router={router} queryClient={createQueryClient()} />);
  return fetchFn;
}

const ok = () => new Response(JSON.stringify(valid));
const missing = () => new Response('', { status: 404 });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('web shell', () => {
  it('shows the home page, requesting nothing but the configuration', async () => {
    const fetchFn = open('/', ok);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Holy Spirit Supernatural School of Ministry',
      }),
    ).toBeTruthy();
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalled());
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual(['/config.json']);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('still shows the home page, with a notice, when the configuration is missing', async () => {
    open('/', missing);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Holy Spirit Supernatural School of Ministry',
      }),
    ).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toMatch(/sign-in is not available/i);
  });

  it('shows a not-found page with a link home for an unknown address', async () => {
    open('/no-such-page', ok);
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
    const home = screen.getByRole('link', { name: 'Go to the home page' });
    expect(home.getAttribute('href')).toBe('/');
    // The page's way forward, so it is shown as its main action.
    expect(home.classList.contains('button-primary')).toBe(true);
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('contentinfo')).toBeTruthy();
  });
});
