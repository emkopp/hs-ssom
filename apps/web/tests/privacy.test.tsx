// The public privacy page and the link to it (docs/specs/006-amazon-sign-in/spec.md FR-017,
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
    // Bible links, and the choice of Bible site (spec 016 FR-023).
    for (const words of [
      'Some pages link to Bible passages on Bible Gateway or YouVersion, which belong to other ' +
        'companies. Nothing is sent to them until you open a link. Then their site opens in a ' +
        'new tab, receives your network address and the passage you chose, and may store ' +
        'information on your device. Their own privacy policies apply.',
      'If you choose which Bible site to use, the choice is kept only on your device, even ' +
        "after you sign out. It is not sent to the school. Clearing this site's data in your " +
        'browser removes it.',
      // Reading progress in the fast tracks (spec 020 FR-024).
      'When you read a fast track, this site keeps on your device the last chapter you opened, ' +
        'which chapters you marked as read or unmarked, and when. It is kept with your ' +
        "account's ID, not your name, even after you sign out. It is not sent to the school. " +
        'Someone else who uses the same browser could find it with some technical skill. ' +
        "Clearing this site's data in your browser removes it.",
    ]) {
      expect(main.textContent).toContain(words);
    }
    // Saved notes are kept, and said to be (spec 011).
    for (const words of [
      'If you teach, the course material you add.',
      'Notes you saved here before 2027, when the site still had notes. We keep them, but the ' +
        'site no longer shows them.',
      'to decide what you may see, to show you your courses, and to keep the site working.',
      'to help with a problem. Each visit is recorded.',
      'Other members cannot see your details. No one can see saved notes on the site.',
    ]) {
      expect(main.textContent).toContain(words);
    }
    // Keeping a sign-in on a device (spec 021, "Wording", part 2), last in "Who can see it".
    const list = within(main).getByRole('heading', {
      level: 2,
      name: 'Who can see it',
    }).nextElementSibling!;
    expect(list.lastElementChild?.textContent?.replace(/\s+/g, ' ')).toBe(
      'If you tick Keep me signed in on this device, this site keeps on your device a code that ' +
        'signs you in. It stops working 7 days after you signed in. Until then, anyone who can ' +
        'use that browser or app can use your account. Signing out removes it, and so does ' +
        'clearing this site’s data. If you do not tick it, your sign-in is removed when you ' +
        'close the tab.',
    );
    expect(main.textContent).not.toMatch(/your notes/i);
    expect(main.textContent).toContain('Last updated: 28 December 2026');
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
