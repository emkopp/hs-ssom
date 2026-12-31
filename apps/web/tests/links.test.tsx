// A person's links on Your account
// (docs/specs/023-account-and-navigation, contracts/screens.md "Part 2: The Links").
import type { Me } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const MINE = 'https://www.facebook.com/ada';
const ONLY_ME = 'Only you can see your links on this site.';
const STAFF_TOO = 'Administrators and support staff can see your links too.';

let account: Me;
let links: () => Response;
let reply: (path: string, body: Record<string, unknown>) => Response | Promise<Response>;
let sent: { method: string; path: string; key: string | null; body: Record<string, unknown> }[];

const own = (over: object = {}) => ({ links: {}, private: true, version: 0, ...over });
const refused = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-9' }, status);

beforeEach(() => {
  account = me({ name: 'Ada' });
  links = () => json(own());
  reply = () => json(own());
  sent = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      if (pathname === '/config.json') return json(config);
      if (pathname === '/api/me') return json(account);
      if (pathname === '/api/me/completions') return json({ completions: [] });
      if (pathname === '/api/me/signin') return refused(404, 'not_found')();
      if (!init?.method) return links();
      const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
      const key = new Headers(init.headers).get('idempotency-key');
      sent.push({ method: init.method, path: pathname, key, body });
      return reply(pathname, body);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/account'] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const part = async () =>
  (await screen.findByRole('heading', { level: 2, name: 'Your links' })).parentElement!;
const box = (in_: HTMLElement) =>
  within(in_).findByRole<HTMLInputElement>('checkbox', { name: 'Keep my links private' });
const note = (in_: HTMLElement) => in_.querySelector('.keep p')!.textContent;
const field = (in_: HTMLElement, name: string) =>
  within(in_).getByRole<HTMLInputElement>('textbox', { name });
const type = (in_: HTMLElement, name: string, value: string) =>
  fireEvent.change(field(in_, name), { target: { value } });
const save = (in_: HTMLElement) =>
  fireEvent.click(within(in_).getByRole('button', { name: 'Save links' }));
const alert = async (in_: HTMLElement) => (await within(in_).findByRole('alert')).textContent;

describe('the box', () => {
  it('begins ticked, stands before the fields, and works at once', async () => {
    reply = () => json(own({ private: false }));
    open();
    const section = await part();
    const choice = await box(section);
    expect(choice.checked).toBe(true);
    expect(note(section)).toBe(ONLY_ME);
    expect(
      choice.compareDocumentPosition(field(section, 'Facebook')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(section.textContent).toContain('All optional. Paste the address of each page.');

    type(section, 'Instagram', 'not yet saved');
    choice.focus();
    fireEvent.click(choice);
    await waitFor(() => expect(note(section)).toBe(STAFF_TOO));
    expect(choice.checked).toBe(false);
    expect(document.activeElement).toBe(choice);
    expect(choice.disabled).toBe(false);
    expect(field(section, 'Instagram').value).toBe('not yet saved');
    expect(sent).toMatchObject([
      { method: 'PUT', path: '/api/me/links/private', body: { private: false } },
    ]);
    expect(sent[0]!.key).toBeTruthy();
  });

  it('says that it is saving, and takes no other press', async () => {
    reply = () => new Promise<Response>(() => {});
    open();
    const section = await part();
    const choice = await box(section);
    fireEvent.click(choice);
    await waitFor(() => expect(note(section)).toBe('Saving…'));
    expect(choice.checked).toBe(false);
    fireEvent.click(choice);
    expect(sent).toHaveLength(1);
  });

  it('goes back to what is saved when it was not saved', async () => {
    reply = refused(500, 'internal_error');
    open();
    const section = await part();
    const choice = await box(section);
    fireEvent.click(choice);
    expect(await alert(section)).toBe('Your choice was not saved. Try again. Reference: ref-9');
    expect(choice.checked).toBe(true);
    expect(note(section)).toBe(ONLY_ME);
  });

  it('is not there, nor the fields, until the links can be read', async () => {
    links = refused(500, 'internal_error');
    open();
    const section = await part();
    // A failed read is tried again before it is given up.
    const problem = await within(section).findByRole('alert', {}, { timeout: 10_000 });
    expect(problem.textContent).toBe('Your links could not be loaded. Reference: ref-9');
    expect(within(section).queryByRole('checkbox')).toBeNull();
    expect(within(section).queryByRole('textbox')).toBeNull();
    links = () => json(own());
    fireEvent.click(within(section).getByRole('button', { name: 'Retry' }));
    expect(await box(section)).toBeTruthy();
  }, 15_000);

  it('keeps the version that the fields were read with, whatever the box answers', async () => {
    links = () => json(own({ version: 2 }));
    reply = (path) => json(own({ private: false, version: path.endsWith('private') ? 7 : 3 }));
    open();
    const section = await part();
    fireEvent.click(await box(section));
    await waitFor(() => expect(note(section)).toBe(STAFF_TOO));
    save(section);
    await within(section).findByText('Your links are saved.');
    expect(sent[1]!.body).toMatchObject({ private: false, version: 2 });
  });
});

describe('the fields', () => {
  it('have their labels and take no spelling help', async () => {
    open();
    const section = await part();
    await box(section);
    const all = within(section).getAllByRole<HTMLInputElement>('textbox');
    expect(all.map((one) => one.parentElement!.textContent)).toEqual([
      'Facebook',
      'X (Twitter)',
      'LinkedIn',
      'Instagram',
    ]);
    for (const one of all) {
      expect(one.type).toBe('text');
      expect(one.getAttribute('inputmode')).toBe('url');
      expect(one.getAttribute('autocomplete')).toBe('off');
      expect(one.getAttribute('autocapitalize')).toBe('none');
      expect(one.getAttribute('spellcheck')).toBe('false');
    }
  });

  it('saves all four, shows them as kept, and keeps the focus on the button', async () => {
    reply = () => json(own({ links: { facebook: MINE }, version: 1 }));
    open();
    const section = await part();
    await box(section);
    type(section, 'Facebook', 'facebook.com/ada');
    const button = within(section).getByRole('button', { name: 'Save links' });
    button.focus();
    save(section);
    await within(section).findByText('Your links are saved.');
    expect(field(section, 'Facebook').value).toBe(MINE);
    expect(document.activeElement).toBe(button);
    expect(sent).toMatchObject([
      {
        method: 'PUT',
        path: '/api/me/links',
        body: {
          links: { facebook: 'facebook.com/ada', x: '', linkedin: '', instagram: '' },
          private: true,
          version: 0,
        },
      },
    ]);
    const openIt = within(section).getByRole('link', { name: 'Open your Facebook page' });
    expect(openIt.getAttribute('href')).toBe(MINE);
    expect(openIt.getAttribute('target')).toBe('_blank');
    expect(openIt.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('refuses other sites under their fields, focuses the first, and sends nothing', async () => {
    open();
    const section = await part();
    await box(section);
    type(section, 'X (Twitter)', 'https://example.com/ada');
    type(section, 'LinkedIn', 'https://example.com/ada');
    type(section, 'Instagram', 'instagram.com/ada');
    save(section);
    expect(
      within(section)
        .getAllByRole('alert')
        .map((one) => one.textContent),
    ).toEqual([
      'This is not the address of an X page. Copy it from your page there.',
      'This is not the address of a LinkedIn page. Copy it from your page there.',
    ]);
    expect(document.activeElement).toBe(field(section, 'X (Twitter)'));
    expect(field(section, 'LinkedIn').value).toBe('https://example.com/ada');
    expect(sent).toEqual([]);
  });

  it.each([
    [500, 'internal_error', 'Your links were not saved. Try again. Reference: ref-9'],
    [
      409,
      'conflict',
      'Your links were changed somewhere else. Nothing was saved. Load the page again to see them.',
    ],
  ])('says what happened when saving fails with %i', async (status, code, words) => {
    reply = refused(status, code);
    open();
    const section = await part();
    await box(section);
    type(section, 'Facebook', MINE);
    save(section);
    expect(await alert(section)).toBe(words);
    expect(field(section, 'Facebook').value).toBe(MINE);
    save(section);
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.key).toBe(sent[0]!.key);
  });
});

describe('others who open it', () => {
  const HEADING = { level: 2, name: 'Your links' } as const;

  it('lets someone not approved remove links from before, with no fields', async () => {
    account = me({ name: 'Ada', status: 'suspended' });
    links = () => json(own({ links: { facebook: MINE }, version: 1 }));
    reply = () => new Response(null, { status: 204 });
    open();
    const section = await part();
    expect((await box(section)).checked).toBe(true);
    expect(within(section).queryByRole('textbox')).toBeNull();
    fireEvent.click(within(section).getByRole('button', { name: 'Remove Facebook link' }));
    await within(section).findByText('Your link was removed.');
    expect(sent).toMatchObject([{ method: 'DELETE', path: '/api/me/links/facebook' }]);
    expect(sent[0]!.key).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('heading', HEADING));
  });

  it('is left out for someone not approved without links', async () => {
    account = me({ name: 'Ada', status: 'waiting' });
    open();
    await screen.findByText('Your request is waiting for the school to review it.');
    await waitFor(() => expect(screen.queryByRole('heading', HEADING)).toBeNull());
  });

  it.each([
    [{ facebook: MINE }, [MINE]],
    [{}, []],
  ])('only looks in a support view: %o', async (shown, addresses) => {
    account = me({
      name: 'Ada',
      status: 'waiting',
      session: {
        userId: 'u-1',
        name: 'Ada',
        role: null,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
    links = () => json({ links: shown });
    open();
    const section = await part();
    if (addresses.length === 0) await within(section).findByText('No links to show.');
    else await within(section).findByRole('link', { name: MINE });
    expect(within(section).queryByRole('checkbox')).toBeNull();
    expect(within(section).queryByRole('textbox')).toBeNull();
    expect(within(section).queryByRole('button')).toBeNull();
    expect(section.textContent).not.toMatch(/private|can see/);
  });
});
