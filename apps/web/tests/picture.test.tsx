// A person's picture in the header and on Your account
// (docs/specs/023-account-and-navigation, contracts/screens.md "Part 2: The Picture").
import type { Me } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { Face, usePicture } from '../src/ui/face.tsx';
import { config, json, me, openAccount, signedIn } from './support.ts';

const link = (n: number, person = 'aa') => `https://shared.example/people/${person}?signed=${n}`;

let account: () => Me;
let asked: number;

beforeEach(() => {
  asked = 0;
  account = () => me({ name: 'Ada Lovelace', picture: { url: link(asked) } });
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      if (pathname === '/config.json') return json(config);
      if (pathname === '/api/me') {
        asked += 1;
        return json(account());
      }
      if (pathname === '/api/me/completions') return json({ completions: [] });
      if (pathname === '/api/me/links') return json({ links: {}, private: true, version: 0 });
      return json({ error: { code: 'not_found', message: 'No.' }, correlationId: 'r' }, 404);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(address = '/account') {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [address] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const button = () => screen.findByRole('button', { name: /^Your account/ });
const images = (in_: Element) => [...in_.querySelectorAll('img')];
/** The pictures of the round button, once the account has been read. */
async function inButton() {
  const found = await button();
  await waitFor(() => expect(images(found)).not.toHaveLength(0));
  return found;
}

describe('the picture in the header', () => {
  it('has the initials until it has loaded, and then has no letters', async () => {
    open();
    const found = await inButton();
    expect(found.textContent).toBe('AL');
    expect(found.getAttribute('aria-label')).toBe('Your account, AL');
    expect(images(found)[0]!.className).toBe('face-next');

    fireEvent.load(images(found)[0]!);
    expect(found.textContent).toBe('');
    expect(found.getAttribute('aria-label')).toBe('Your account');
    expect(images(found)[0]!.getAttribute('alt')).toBe('');
    expect(images(found)[0]!.className).toBe('');
  });

  it('asks for a new link once when one does not work, and then keeps the initials', async () => {
    open();
    const found = await inButton();
    const before = asked;
    fireEvent.error(images(found)[0]!);
    await waitFor(() => expect(images(found)[0]!.getAttribute('src')).toBe(link(before + 1)));
    fireEvent.error(images(found)[0]!);
    expect(found.textContent).toBe('AL');
    expect(asked).toBe(before + 1);
  });

  it('has a pencil to Your picture for an approved person', async () => {
    open();
    await openAccount();
    const panel = screen.getByRole('group', { name: 'Your account' });
    const change = within(panel).getByRole('link', { name: 'Change your picture' });
    expect(change.getAttribute('href')).toBe('/account#your-picture');
  });

  it('has no pencil for someone who is not approved', async () => {
    account = () => me({ name: 'Ada', status: 'waiting' });
    open();
    await openAccount();
    expect(screen.queryByRole('link', { name: 'Change your picture' })).toBeNull();
  });

  it('shows no picture in a role view', async () => {
    account = () =>
      me({
        picture: { url: link(1) },
        session: {
          userId: null,
          name: null,
          role: 'student',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        },
      });
    open();
    await openAccount();
    await screen.findByText('You are viewing as this role. Sign out signs you out.');
    expect(images(document.querySelector('.account')!)).toHaveLength(0);
    expect(screen.queryByRole('link', { name: 'Change your picture' })).toBeNull();
  });
});

function Shown({ url }: { url: string | undefined }) {
  const picture = usePicture(url, () => {});
  return <Face letters="AL" picture={picture} alt="Your picture" />;
}

describe('the circle', () => {
  const sources = () => images(document.body).map((one) => [one.getAttribute('src'), one.alt]);

  it('keeps the present picture until the next has loaded', () => {
    const view = render(<Shown url={link(1)} />);
    fireEvent.load(images(document.body)[0]!);
    view.rerender(<Shown url={link(2)} />);
    expect(sources()).toEqual([
      [link(1), 'Your picture'],
      [link(2), ''],
    ]);
    fireEvent.load(images(document.body)[1]!);
    expect(sources()).toEqual([[link(2), 'Your picture']]);
  });

  it('shows nothing of one person for another, or once it is removed', () => {
    const view = render(<Shown url={link(1)} />);
    fireEvent.load(images(document.body)[0]!);
    view.rerender(<Shown url={link(2, 'bb')} />);
    expect(sources()).toEqual([[link(2, 'bb'), '']]);
    expect(document.body.textContent).toBe('AL');
    view.rerender(<Shown url={undefined} />);
    view.rerender(<Shown url={link(3)} />);
    expect(sources()).toEqual([[link(3), '']]);
  });
});
