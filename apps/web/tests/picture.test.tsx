// A person's picture in the header and on Your account
// (docs/specs/023-account-and-navigation, contracts/screens.md "Part 2: The Picture").
import type { Me } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { squareOf } from '../src/features/account/square.ts';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { Face, usePicture } from '../src/ui/face.tsx';
import { config, json, me, openAccount, signedIn } from './support.ts';

// Drawing needs a real browser. The browser tests draw real files.
vi.mock('../src/features/account/square.ts', () => ({ squareOf: vi.fn() }));
const drawn = () => Promise.resolve({ canvas: document.createElement('canvas'), jpeg: 'AAAA' });

const link = (n: number, person = 'aa') => `https://shared.example/people/${person}?signed=${n}`;

let account: () => Me;
let asked: number;
let sent: { method: string; path: string; key: string | null; body: string | undefined }[];
let answer: () => Response;
const refused = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-9' }, status);

beforeEach(() => {
  asked = 0;
  sent = [];
  answer = () => json({ url: link(100) });
  vi.mocked(squareOf).mockImplementation(drawn);
  HTMLCanvasElement.prototype.getContext = () => null;
  account = () => me({ name: 'Ada Lovelace', picture: { url: link(asked) } });
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      if (init?.method) {
        const key = new Headers(init.headers).get('idempotency-key');
        const body = init.body === undefined ? undefined : String(init.body);
        sent.push({ method: init.method, path: pathname, key, body });
        return answer();
      }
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
    const change = within(panel).getByRole('link', { name: /^Change your picture/ });
    expect(change.getAttribute('href')).toBe('/account#your-picture');
  });

  it('has no pencil for someone who is not approved', async () => {
    account = () => me({ name: 'Ada', status: 'waiting' });
    open();
    await openAccount();
    expect(screen.queryByRole('link', { name: /^Change your picture/ })).toBeNull();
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
    expect(screen.queryByRole('link', { name: /^Change your picture/ })).toBeNull();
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

describe('Your picture, on Your account', () => {
  const part = async () =>
    (await screen.findByRole('heading', { level: 2, name: 'Your picture' })).parentElement!;
  const press = (in_: HTMLElement, name: string) =>
    fireEvent.click(within(in_).getByRole('button', { name }));
  const choose = (in_: HTMLElement) =>
    fireEvent.change(within(in_).getByLabelText('Picture file'), {
      target: { files: [new File(['x'], 'me.jpg', { type: 'image/jpeg' })] },
    });
  const focused = () => document.activeElement?.textContent;
  const without = () => me({ name: 'Ada Lovelace' });
  const WHO =
    'Your picture takes the place of your initials on this site. Today only you, ' +
    'administrators, and support staff see it.';

  it('offers to choose one, and says what is accepted and who sees it', async () => {
    account = without;
    open();
    const section = await part();
    expect(
      within(section)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Choose a picture']);
    expect(section.textContent).toContain(
      'JPEG, PNG, or WebP, up to 10 MB. Location details are removed.',
    );
    expect(section.textContent).toContain(WHO);
  });

  it('shows the preview, saves it, and keeps the preview until the picture has loaded', async () => {
    account = without;
    open();
    const section = await part();
    choose(section);
    expect(section.textContent).toContain('Preparing your picture…');
    await within(section).findByRole('img', { name: 'Your new picture' });
    const save = within(section).getByRole('button', { name: 'Save picture' });
    expect(document.activeElement).toBe(save);
    expect(document.getElementById(save.getAttribute('aria-describedby')!)!.textContent).toMatch(
      /^This is how it will look\./,
    );
    expect(sent).toEqual([]);

    fireEvent.click(save);
    await within(section).findByText('Your picture is saved.');
    expect(sent).toMatchObject([
      { method: 'PUT', path: '/api/me/picture', body: '{"jpeg":"AAAA"}' },
    ]);
    expect(sent[0]!.key).toBeTruthy();
    expect(focused()).toBe('Change picture');
    expect(within(section).getByRole('button', { name: 'Remove picture' })).toBeTruthy();
    const preview = () => within(section).queryByRole('img', { name: 'Your new picture' });
    expect(preview()).not.toBeNull();
    fireEvent.load(images(section)[0]!);
    expect(preview()).toBeNull();
    expect(within(section).getByRole('img', { name: 'Your picture' })).toBeTruthy();
  });

  it('puts back what was there on Cancel', async () => {
    account = without;
    open();
    const section = await part();
    choose(section);
    await within(section).findByRole('button', { name: 'Cancel' });
    press(section, 'Cancel');
    expect(focused()).toBe('Choose a picture');
    expect(within(section).queryByRole('img', { name: 'Your new picture' })).toBeNull();
  });

  it.each([
    'This picture is larger than 10 MB.',
    'This picture could not be read. Try a JPEG or PNG.',
  ])('says why a file is refused: %s', async (problem) => {
    vi.mocked(squareOf).mockResolvedValue({ problem });
    open();
    const section = await part();
    choose(section);
    expect((await within(section).findByRole('alert')).textContent).toBe(problem);
  });

  it.each([
    [500, 'internal_error', 'The picture was not saved. Try again. Reference: ref-9'],
    [409, 'conflict', 'Your account was changed somewhere else. Nothing was saved. Try again.'],
  ])('keeps the preview when saving fails with %i', async (status, code, words) => {
    account = without;
    answer = refused(status, code);
    open();
    const section = await part();
    choose(section);
    await within(section).findByRole('button', { name: 'Save picture' });
    press(section, 'Save picture');
    expect((await within(section).findByRole('alert')).textContent).toBe(words);
    press(section, 'Save picture');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.key).toBe(sent[0]!.key);
    expect(within(section).getByRole('img', { name: 'Your new picture' })).toBeTruthy();
  });

  it('removes at once, and says so', async () => {
    answer = () => new Response(null, { status: 204 });
    open();
    const section = await part();
    press(section, 'Remove picture');
    await within(section).findByText('Your picture was removed.');
    expect(sent).toMatchObject([{ method: 'DELETE', path: '/api/me/picture' }]);
    expect(sent[0]!.key).toBeTruthy();
    expect(focused()).toBe('Choose a picture');
  });

  it('says when it was not removed, and keeps it', async () => {
    answer = refused(500, 'internal_error');
    open();
    const section = await part();
    press(section, 'Remove picture');
    expect((await within(section).findByRole('alert')).textContent).toBe(
      'The picture was not removed. Try again. Reference: ref-9',
    );
    expect(within(section).getByRole('button', { name: 'Change picture' })).toBeTruthy();
  });

  it('lets someone not approved remove a picture from before, and no more', async () => {
    account = () => me({ name: 'Ada', status: 'suspended', picture: { url: link(1) } });
    answer = () => new Response(null, { status: 204 });
    open();
    const section = await part();
    expect(
      within(section)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Remove picture']);
    expect(section.textContent).toContain('You can add a picture when your account is approved.');
    press(section, 'Remove picture');
    await within(section).findByText('Your picture was removed.');
    expect(focused()).toBe('Your picture');
  });

  it('is left out for someone not approved without one, and in a support view', async () => {
    for (const viewed of [
      me({ name: 'Ada', status: 'waiting' }),
      me({
        picture: { url: link(1) },
        session: {
          userId: 'u-1',
          name: 'Ada',
          role: null,
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        },
      }),
    ]) {
      account = () => viewed;
      open();
      await screen.findByRole('heading', { level: 1, name: 'Your account' });
      await screen.findByText(/^Your account is approved\.|^Your request is waiting/);
      expect(screen.queryByRole('heading', { name: 'Your picture' })).toBeNull();
      cleanup();
    }
  });

  it('says that it could not be loaded when the second link fails too', async () => {
    open();
    const section = await part();
    await waitFor(() => expect(images(section)).toHaveLength(1));
    const first = images(section)[0]!.getAttribute('src');
    fireEvent.error(images(section)[0]!);
    await waitFor(() => expect(images(section)[0]!.getAttribute('src')).not.toBe(first));
    expect(within(section).queryByRole('alert')).toBeNull();
    fireEvent.error(images(section)[0]!);
    expect(within(section).getByRole('alert').textContent).toBe(
      'Your picture could not be loaded.',
    );
    expect(within(section).getByRole('button', { name: 'Remove picture' })).toBeTruthy();
  });

  it('takes the focus when the pencil leads there', async () => {
    open();
    await openAccount();
    fireEvent.click(screen.getByRole('link', { name: /^Change your picture/ }));
    await waitFor(() => expect(focused()).toBe('Your picture'));
  });
});
