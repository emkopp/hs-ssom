// A person's picture and links on their page in Admin
// (docs/specs/023-account-and-navigation, contracts/screens.md "One Person, in Admin").
import type { Ability, PersonDetail } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ID = '019a0000-0000-4000-8000-000000000002';
const PICTURE = 'https://shared.example/people/aa?signed=1';

let abilities: Ability[];
let ada: PersonDetail;
let reply: () => Response;
let sent: { method: string; path: string; key: string | null }[];

const refused = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-9' }, status);

beforeEach(() => {
  abilities = ['admin.view', 'admin.change'];
  ada = {
    userId: ID,
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    status: 'approved',
    roles: ['student'],
    placements: [],
    version: 3,
    createdAt: '2026-12-08T12:00:00.000Z',
    picture: { url: PICTURE },
    links: { facebook: 'https://www.facebook.com/ada', x: 'https://x.com/ada' },
    changes: [
      {
        at: '2026-12-09T12:00:00.000Z',
        action: 'picture-remove',
        by: 'Grace',
        before: { status: 'approved', roles: ['student'] },
        after: { status: 'approved', roles: ['student'] },
      },
      {
        at: '2026-12-10T12:00:00.000Z',
        action: 'link-remove',
        by: 'Grace',
        before: { status: 'approved', roles: ['student'] },
        after: { status: 'approved', roles: ['student'] },
      },
    ],
  };
  sent = [];
  reply = () => new Response(null, { status: 204 });
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      if (pathname === '/config.json') return json(config);
      if (pathname === '/api/me') return json(me({ abilities }));
      if (pathname === '/api/admin/classes') return json({ items: [] });
      if (pathname === '/api/admin/years') return json({ items: [] });
      if (pathname === '/api/admin/terms' || pathname === '/api/admin/groups') {
        return json({ items: [] });
      }
      if (pathname === '/api/admin/offerings') return json({ move: 'none', offerings: [] });
      if (pathname.endsWith('/classes') && pathname.includes('/people/'))
        return json({ classes: [] });
      if (!init?.method) return json(ada);
      const key = new Headers(init.headers).get('idempotency-key');
      sent.push({ method: init.method, path: pathname, key });
      return reply();
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [`/admin/people/${ID}`] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const links = async () =>
  (await screen.findByRole('heading', { level: 2, name: 'Links' })).parentElement!;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('one person, in Admin', () => {
  it('stands in order, with the circle and what can be removed', async () => {
    open();
    await links();
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(
      expect.arrayContaining(['Ada Lovelace', 'Completed', 'Links', 'History']),
    );
    const headings = screen.getAllByRole('heading', { level: 2 }).map((one) => one.textContent);
    expect(headings.indexOf('Completed')).toBeLessThan(headings.indexOf('Links'));
    expect(headings.indexOf('Links')).toBeLessThan(headings.indexOf('History'));
    expect(document.querySelector('.face-page')!.textContent).toBe('AL');
    expect(document.querySelector('.face-page img')!.getAttribute('src')).toBe(PICTURE);
    expect(screen.getByText('Picture removed by Grace')).toBeTruthy();
    expect(screen.getByText('Link removed by Grace')).toBeTruthy();
    const facebook = screen.getByRole('link', { name: 'https://www.facebook.com/ada' });
    expect(facebook.getAttribute('rel')).toBe('noopener noreferrer');
    expect(facebook.getAttribute('target')).toBe('_blank');
  });

  it('removes the picture and a link, says so, and moves the focus', async () => {
    open();
    const section = await links();
    press('Remove picture');
    await screen.findByText('The picture was removed.');
    await waitFor(() => expect(document.activeElement!.textContent).toBe('Ada Lovelace'));
    press('Remove Facebook link');
    await within(section).findByText('The link was removed.');
    await waitFor(() => expect(document.activeElement!.textContent).toBe('Links'));
    expect(sent).toMatchObject([
      { method: 'DELETE', path: `/api/admin/people/${ID}/picture` },
      { method: 'DELETE', path: `/api/admin/people/${ID}/links/facebook` },
    ]);
    expect(sent[0]!.key).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove X link' })).toBeTruthy();
  });

  it.each([
    [500, 'internal_error', 'The change was not saved. Try again. Reference: ref-9'],
    [409, 'conflict', 'This person was changed by someone else. The page has been refreshed.'],
  ])('says what happened when a removal fails with %i', async (status, code, words) => {
    reply = refused(status, code);
    open();
    const section = await links();
    press('Remove Facebook link');
    expect((await within(section).findByRole('alert')).textContent).toBe(words);
  });

  it('says the same for none and for private, and has no picture button without one', async () => {
    delete ada.links;
    delete ada.picture;
    open();
    const section = await links();
    expect(section.textContent).toBe('LinksNo links to show.');
    expect(screen.queryByRole('button', { name: 'Remove picture' })).toBeNull();
    expect(document.querySelector('.face-page img')).toBeNull();
  });

  it('has no buttons for support staff', async () => {
    abilities = ['admin.view'];
    open();
    const section = await links();
    expect(within(section).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove picture' })).toBeNull();
  });
});
