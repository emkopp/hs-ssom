// The public privacy page and the link to it (specs/006-amazon-sign-in/spec.md FR-017,
// FR-018; contracts/pages-and-text.md "Privacy page").
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => json(String(input).includes('/api/me') ? me() : config)),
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
  const navigate = vi.fn();
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  render(<App router={router} queryClient={createQueryClient()} />);
  return { navigate };
}

describe('the privacy page', () => {
  it('can be read without signing in', async () => {
    const { navigate } = open('/privacy');

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy' })).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toBe('Privacy · HS-SSOM'));
    // Nothing sends the reader to the sign-in pages.
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says what is collected, why, who can see it, and what can be done', async () => {
    open('/privacy');
    const main = await screen.findByRole('main');

    for (const name of [
      'What we collect',
      'What we use it for',
      'Who can see it',
      'Your choices',
    ]) {
      expect(await within(main).findByRole('heading', { level: 2, name })).toBeTruthy();
    }
    // What Amazon is asked for must be stated (FR-018).
    expect(main.textContent).toContain('Continue with Amazon');
    expect(main.textContent).toContain('We ask Amazon for nothing else');
    // Playing a video connects the reader to YouTube (spec 010 FR-030).
    expect(main.textContent).toContain(
      'Nothing is sent to YouTube until you press Play. Then YouTube receives your network ' +
        'address and the name of this website, and may store information on your device.',
    );
    expect(main.textContent).toContain('Last updated: 20 December 2026');
  });
});

describe.each([
  ['a public page', '/', false],
  ['a signed-in page', '/account', true],
  ['the privacy page', '/privacy', false],
])('the footer of %s', (_, path, signIn) => {
  it('links to the privacy page', async () => {
    if (signIn) signedIn();
    open(path);

    const footer = await screen.findByRole('contentinfo');
    const link = within(footer).getByRole('link', { name: 'Privacy' });
    expect(link.getAttribute('href')).toBe('/privacy');
  });
});
