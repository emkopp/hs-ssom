// The fast tracks and who may see them (docs/specs/016-fast-tracks FR-001, FR-002, FR-009, FR-015,
// FR-020; contracts/pages.md "Addresses").
import { abilitiesOf, ROLES, type Me, type Role } from '@hs-ssom/shared';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.tsx';
import type { FastTrack } from '../src/features/fast-tracks/list.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

/** What the list holds for one test. */
const list = vi.hoisted(() => ({ tracks: [] as FastTrack[] }));
vi.mock('../src/features/fast-tracks/list.ts', () => ({
  get FAST_TRACKS() {
    return list.tracks;
  },
}));

const DESCRIPTION =
  'Walk through an early church manual in sixteen stops, with notes and Bible links.';
const INTRO =
  'Short learning sites to explore at your own pace. They are separate from courses, ' +
  'and there is nothing to hand in.';

const page = (words: string) => () => Promise.resolve({ default: () => <p>{words}</p> });
const didache: FastTrack = {
  id: 'didache',
  title: 'The Didache',
  description: DESCRIPTION,
  load: page('the road'),
};
const trial: FastTrack = {
  id: 'trial',
  title: 'A trial',
  description: 'Newer than the Didache.',
  load: page('the trial'),
};

let accountReply: () => Response;
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  list.tracks = [didache];
  accountReply = () => json(withRole('guest'));
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) =>
      String(input).includes('/api/me') ? accountReply() : json(config),
    ),
  );
  signedIn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  document.title = '';
});

/** An approved person's account, with the abilities their role has today. */
const withRole = (role: Role): Me =>
  me({ roles: [role], abilities: abilitiesOf({ status: 'approved', roles: [role] }) });

function open(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<App router={router} queryClient={queryClient} />);
  return router;
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const NO_ACCESS = 'You do not have access to this page.';
const titles = () =>
  within(screen.getByRole('main'))
    .getAllByRole('heading', { level: 2 })
    .map((one) => one.textContent);

describe('the list of fast tracks', () => {
  it('keeps the rules of an entry', async () => {
    const { FAST_TRACKS } = await vi.importActual<
      typeof import('../src/features/fast-tracks/list.ts')
    >('../src/features/fast-tracks/list.ts');
    expect(FAST_TRACKS.length).toBeGreaterThan(0);
    for (const track of FAST_TRACKS) {
      expect(track.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(track.title).not.toBe('');
      expect(track.description).not.toContain('\n');
      expect(track.description).not.toBe('');
      expect((await track.load()).default).toBeTypeOf('function');
    }
    expect(new Set(FAST_TRACKS.map((track) => track.id)).size).toBe(FAST_TRACKS.length);
  });

  it('shows one, with its words and its link', async () => {
    open('/fast-tracks');
    expect(await screen.findByText(INTRO)).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toBe('Fast Tracks · HS-SSOM'));
    expect(titles()).toEqual(['The Didache']);
    const link = screen.getByRole('link', { name: 'The Didache' });
    expect(link.getAttribute('href')).toBe('/fast-tracks/didache');
    expect(screen.getByText(DESCRIPTION)).toBeTruthy();
  });

  it('shows two, the newest first', async () => {
    list.tracks = [trial, didache];
    open('/fast-tracks');
    await screen.findByText(INTRO);
    expect(titles()).toEqual(['A trial', 'The Didache']);
  });
});

describe.each(ROLES)('an approved %s', (role) => {
  beforeEach(() => {
    accountReply = () => json(withRole(role));
  });

  it('may open the list and a fast track', async () => {
    open('/fast-tracks');
    expect(await screen.findByText(INTRO)).toBeTruthy();
    cleanup();
    open('/fast-tracks/didache');
    expect(await screen.findByText('the road')).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toBe('The Didache · HS-SSOM'));
  });
});

describe.each(['new', 'waiting', 'declined', 'suspended'] as const)(
  'a person who is %s',
  (status) => {
    beforeEach(() => {
      accountReply = () => json(me({ status, roles: ['guest'] }));
    });

    it.each([
      ['/fast-tracks', 'Fast Tracks'],
      ['/fast-tracks/didache', 'The Didache'],
    ])('is refused at %s', async (path, name) => {
      const load = vi.fn(didache.load);
      list.tracks = [{ ...didache, load }];
      open(path);
      expect(await screen.findByText(NO_ACCESS)).toBeTruthy();
      expect(await heading(name)).toBeTruthy();
      expect(screen.queryByText('the road')).toBeNull();
      expect(load).not.toHaveBeenCalled();
    });
  },
);

describe.each(['/fast-tracks', '/fast-tracks/didache'])('a visitor at %s', (path) => {
  it('is asked to sign in first', async () => {
    sessionStorage.clear();
    const load = vi.fn(didache.load);
    list.tracks = [{ ...didache, load }];
    open(path);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(new URL(String(navigate.mock.calls[0]?.[0])).pathname).toBe('/oauth2/authorize');
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByText(INTRO)).toBeNull();
  });
});

describe('an address that names no fast track', () => {
  it('is the "not found" page', async () => {
    open('/fast-tracks/nothing');
    expect(await heading('Page not found')).toBeTruthy();
  });
});

describe('the home page', () => {
  const banner = (title: string) => screen.findByRole('region', { name: title });
  const names = (within_: HTMLElement) =>
    within(within_)
      .getAllByRole('link')
      .map((link) => link.textContent);
  const load = vi.fn(didache.load);

  beforeEach(() => {
    load.mockClear();
    list.tracks = [{ ...didache, load }];
  });

  it('features the one fast track, with no link to all of them', async () => {
    open('/');
    expect(names(await banner('The Didache'))).toEqual(['Open this fast track']);
    expect(load).not.toHaveBeenCalled();
  });

  it('features only the newest of two, and links to all of them', async () => {
    list.tracks = [trial, didache];
    open('/');
    const found = await banner('A trial');
    expect(names(found)).toEqual(['Open this fast track', 'All fast tracks']);
    expect(found.textContent).toContain('Newer than the Didache.');
    expect(screen.queryByRole('region', { name: 'The Didache' })).toBeNull();
    const [one, all] = within(found).getAllByRole('link');
    expect(one?.getAttribute('href')).toBe('/fast-tracks/trial');
    expect(all?.getAttribute('href')).toBe('/fast-tracks');
  });

  it('shows a support view of a guest what a guest sees', async () => {
    const session = {
      userId: null,
      name: null,
      role: 'guest' as const,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    accountReply = () => json({ ...withRole('guest'), session });
    open('/');
    expect(await banner('The Didache')).toBeTruthy();
    const links = screen.getByRole('navigation', { name: 'Your pages' });
    expect(names(links)).toEqual(['Fast Tracks', 'Account']);
    cleanup();
    open('/fast-tracks/didache');
    expect(await screen.findByText('the road')).toBeTruthy();
  });
});

describe('with the real list', () => {
  const TITLE = 'Irenaeus: Against Heresies';
  const ABOUT =
    'Walk through an early defense of the faith, five books in nine stops, with notes and Bible links.';
  let real: readonly FastTrack[];
  const loads = vi.fn();

  beforeEach(async () => {
    const actual = await vi.importActual<typeof import('../src/features/fast-tracks/list.ts')>(
      '../src/features/fast-tracks/list.ts',
    );
    real = actual.FAST_TRACKS;
    loads.mockClear();
    list.tracks = real.map((track) => ({
      ...track,
      load: () => {
        loads(track.id);
        return track.load();
      },
    }));
  });

  it.each(['guest', 'student'] as const)(
    'shows a %s Irenaeus first, then the Didache, and features Irenaeus',
    async (role) => {
      accountReply = () => json(withRole(role));
      open('/fast-tracks');
      await screen.findByText(INTRO);
      expect(titles()).toEqual([TITLE, 'The Didache']);
      cleanup();
      open('/');
      const found = await screen.findByRole('region', { name: TITLE });
      expect(found.textContent).toContain(ABOUT);
      const links = within(found).getAllByRole('link');
      expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
        ['Open this fast track', '/fast-tracks/irenaeus'],
        ['All fast tracks', '/fast-tracks'],
      ]);
      expect(loads).not.toHaveBeenCalled();
    },
  );

  it.each(['new', 'waiting', 'declined', 'suspended'] as const)(
    'refuses a person who is %s at the address of Irenaeus, and loads nothing',
    async (status) => {
      accountReply = () => json(me({ status, roles: ['guest'] }));
      open('/fast-tracks/irenaeus');
      expect(await screen.findByText(NO_ACCESS)).toBeTruthy();
      expect(await heading(TITLE)).toBeTruthy();
      expect(loads).not.toHaveBeenCalled();
      const asked = vi.mocked(fetch).mock.calls.map(([input]) => String(input));
      expect(asked.filter((url) => url.includes('book-'))).toEqual([]);
    },
  );

  it('asks a visitor to sign in first', async () => {
    sessionStorage.clear();
    open('/fast-tracks/irenaeus');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(loads).not.toHaveBeenCalled();
  });
});

describe('a fast track whose code cannot be fetched', () => {
  it('says so on the page', async () => {
    list.tracks = [{ ...didache, load: () => Promise.reject(new TypeError('not fetched')) }];
    open('/fast-tracks/didache');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The page could not be loaded. Load it again.',
    );
    expect(await heading('The Didache')).toBeTruthy();
  });
});
