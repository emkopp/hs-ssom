// The school home page. Its layout and words are in
// docs/specs/008-bright-flame-branding/contracts/pages-and-text.md, and what differs while sign-up
// is closed in docs/specs/014-production/contracts/sign-up.md "The pages". The owner approved
// both: a change here needs a change there first.
import { abilitiesOf, ROLES, type Role } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { FAST_TRACKS } from '../src/features/fast-tracks/list.ts';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, pressLoadAgain, signedIn } from './support.ts';

const SCHOOL = 'Holy Spirit Supernatural School of Ministry';
const HEADLINE = 'Come hungry. Leave on fire.';
const NOTE = 'The school reviews each new account before it can be used.';
const SECTIONS = [
  [
    'About the school',
    'Holy Spirit Supernatural School of Ministry, or HS-SSOM, is a school of ministry. ' +
      'This website is a place for its students to sign in and use the tools the school ' +
      'provides.',
  ],
  [
    'For students',
    'Once you have signed in, you can open your courses. Each week has its own page with ' +
      'what to read, see, and do, and you can go back to earlier weeks at any time.',
  ],
  [
    'Getting access',
    'Anyone can choose Sign up and enter the code that is sent to them, or choose Continue ' +
      'with Amazon. Then give your name, and the school will review your request. Until it ' +
      'is approved you can see only the public pages.',
  ],
] as const;
const CLOSED_NOTE = 'Sign-up is not open yet. If you already have an account, you can sign in.';
const CLOSED_ACCESS = 'Sign-up is not open yet. This page will tell you how to join when it opens.';

let configReply: () => Response;
let accountReply: () => Response;
let requested: string[];
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  configReply = () => json(config);
  accountReply = () => json(me({ abilities: ['courses.view'] }));
  requested = [];
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const { pathname } = new URL(String(input), 'https://site.example');
      requested.push(pathname);
      return pathname === '/config.json' ? configReply() : accountReply();
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/'] }), { navigate });
  render(<App router={router} queryClient={createQueryClient()} />);
}

/** Text as read, with the line breaks of the source collapsed. */
const textOf = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

const panel = () => screen.getByRole('region', { name: HEADLINE });
const closingBand = () => screen.queryByRole('region', { name: 'Ready to start?' });
const quickLinks = () => screen.findByRole('navigation', { name: 'Your pages' });
const linkNames = (within_: HTMLElement) =>
  within(within_)
    .getAllByRole('link')
    .map((link) => link.textContent);

/** The page, once it knows from its settings whether sign-up is open. */
async function loaded() {
  await screen.findByRole('heading', { level: 1, name: HEADLINE });
  await vi.waitFor(() =>
    expect(
      screen.getByRole('heading', { level: 2, name: 'Getting access' }).nextElementSibling,
    ).toBeTruthy(),
  );
}

function expectCards() {
  for (const [heading, text] of SECTIONS) {
    const found = screen.getByRole('heading', { level: 2, name: heading });
    expect(textOf(found.nextElementSibling)).toBe(text);
  }
}

describe('the home page', () => {
  it('is titled with the school in the tab, with the headline as its main heading', async () => {
    open();
    await loaded();
    await vi.waitFor(() => expect(document.title).toBe(SCHOOL));
    expect(within(panel()).getByText('The online home for students of HS-SSOM.')).toBeTruthy();
    expectCards();
  });

  it('shows a visitor the panel, three cards, and the closing band, in order', async () => {
    open();
    await loaded();
    const headings = within(screen.getByRole('main')).getAllByRole('heading').map(textOf);
    expect(headings).toEqual([
      HEADLINE,
      ...SECTIONS.map(([heading]) => heading),
      'Ready to start?',
    ]);
    expect(screen.queryByRole('navigation', { name: 'Your pages' })).toBeNull();
  });

  it('offers a visitor "Sign up" first, then "Sign in", with the note', async () => {
    open();
    await loaded();
    const [signUp, signIn] = within(panel()).getAllByRole<HTMLButtonElement>('button');
    expect([signUp?.textContent, signIn?.textContent]).toEqual(['Sign up', 'Sign in']);
    expect(signUp?.className).toBe('button-primary');
    expect(signIn?.className).toBe('');
    expect(within(panel()).getByText(NOTE)).toBeTruthy();
    expect(within(closingBand()!).getByRole('button').textContent).toBe('Sign up');
    // Spec 021 took "Sign in" and "Sign up" out of the header.
    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    // "Sign up" is the only main action, wherever it is repeated.
    expect([...document.querySelectorAll('.button-primary')].map(textOf)).toEqual([
      'Sign up',
      'Sign up',
    ]);
  });

  it.each(['Sign in', 'Sign up'])('goes to the sign-in service from "%s"', async (name) => {
    open();
    await loaded();
    const button = within(panel()).getByRole<HTMLButtonElement>('button', { name });
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    button.click();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
  });

  it('asks the API nothing for a visitor', async () => {
    open();
    await loaded();
    expect(requested.filter((path) => path.startsWith('/api/'))).toEqual([]);
  });

  it('gives a member quick links under the panel, and nothing to sign in or up with', async () => {
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() => expect(linkNames(links)).toEqual(['Courses', 'Account']));
    expect(panel().compareDocumentPosition(links) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(closingBand()).toBeNull();
    expectCards();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows an administrator and support their pages too', async () => {
    accountReply = () =>
      json(
        me({
          abilities: ['courses.view', 'admin.view', 'support.impersonate'],
        }),
      );
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() =>
      expect(linkNames(links)).toEqual(['Courses', 'Account', 'Admin', 'Support']),
    );
  });

  it('shows a teacher the way to their classes', async () => {
    accountReply = () => json(me({ abilities: ['courses.view', 'courses.teach'] }));
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() => expect(linkNames(links)).toEqual(['Courses', 'Teach', 'Account']));
  });

  // No one has this ability while the site hides notes (spec 011).
  it('links to Notes, first, for someone who may keep them', async () => {
    accountReply = () => json(me({ abilities: ['notes.own', 'courses.view'] }));
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() => expect(linkNames(links)).toEqual(['Notes', 'Courses', 'Account']));
  });

  it.each([
    ['an account that may open nothing else', () => json(me({ abilities: [] }))],
    ['an account that cannot be read', () => new Response('', { status: 500 })],
  ])('links only to Account for %s', async (_what, reply) => {
    accountReply = reply;
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() => expect(requested).toContain('/api/me'));
    expect(linkNames(links)).toEqual(['Account']);
    expectCards();
  });

  it('still shows its content, with a notice, when sign-in is not available', async () => {
    configReply = () => new Response('', { status: 404 });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Sign-in is not available right now.',
    );
    for (const [heading, text] of SECTIONS.slice(0, 2)) {
      const found = screen.getByRole('heading', { level: 2, name: heading });
      expect(textOf(found.nextElementSibling)).toBe(text);
    }
    expectNothingAboutSignUp();
    // Every button is off except "Load again", which is on.
    for (const button of screen.getAllByRole<HTMLButtonElement>('button')) {
      expect(button.disabled).toBe(button.textContent !== 'Load again');
    }
    pressLoadAgain();
  });
});

/** Neither words nor a button about sign-up, which could be wrong. */
function expectNothingAboutSignUp() {
  expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();
  expect(screen.queryByText(NOTE)).toBeNull();
  expect(screen.queryByText(CLOSED_NOTE)).toBeNull();
  expect(closingBand()).toBeNull();
  const access = screen.getByRole('heading', { level: 2, name: 'Getting access' });
  expect(access.nextElementSibling).toBeNull();
}

// The words and the order are in docs/specs/016-fast-tracks, spec.md "Wording" and
// contracts/pages.md "Links".
describe('the fast track on the home page', () => {
  // Read from the list, so that adding a fast track changes no test.
  const newest = FAST_TRACKS[0]!;
  const banner = () => screen.queryByRole('region', { name: newest.title });
  const withRole = (role: Role) =>
    me({ roles: [role], abilities: abilitiesOf({ status: 'approved', roles: [role] }) });

  it.each(ROLES)(
    'is offered to an approved %s, in a banner and first in the links',
    async (role) => {
      accountReply = () => json(withRole(role));
      signedIn();
      open();
      const links = await quickLinks();
      await vi.waitFor(() => expect(linkNames(links)[0]).toBe('Fast Tracks'));
      const found = banner()!;
      expect(textOf(found.querySelector('.fast-banner-kind'))).toBe('Fast Track');
      expect(within(found).getByRole('heading', { level: 2 }).textContent).toBe(newest.title);
      expect(found.textContent).toContain(newest.description);
      expect(linkNames(found)).toEqual(
        FAST_TRACKS.length > 1
          ? ['Open this fast track', 'All fast tracks']
          : ['Open this fast track'],
      );
      expect(
        within(found).getByRole('link', { name: 'Open this fast track' }).getAttribute('href'),
      ).toBe(`/fast-tracks/${newest.id}`);
      expect(within(links).getByRole('link', { name: 'Fast Tracks' }).getAttribute('href')).toBe(
        '/fast-tracks',
      );
      // After the headline panel, and above the quick links.
      const follows = (first: Element, second: Element) =>
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING;
      expect(follows(panel(), found)).toBeTruthy();
      expect(follows(found, links)).toBeTruthy();
    },
  );

  it('is not offered to a visitor', async () => {
    open();
    await loaded();
    expect(banner()).toBeNull();
    expect(screen.queryByRole('link', { name: 'Fast Tracks' })).toBeNull();
  });

  it.each([
    ...(['new', 'waiting', 'declined', 'suspended'] as const).map(
      (status) =>
        [
          status,
          () =>
            json(
              me({
                status,
                roles: ['guest'],
                abilities: abilitiesOf({ status, roles: ['guest'] }),
              }),
            ),
        ] as const,
    ),
    ['not able to read their account', () => new Response('', { status: 500 })] as const,
  ])('is not offered to a person who is %s', async (_who, reply) => {
    accountReply = reply;
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() => expect(requested).toContain('/api/me'));
    // Long enough for the answer to be on the page.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(linkNames(links)).toEqual(['Account']);
    expect(banner()).toBeNull();
  });
});

describe('the home page before its settings have loaded', () => {
  it('says and offers nothing about sign-up', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => new Promise<Response>(() => {})),
    );
    open();
    await screen.findByRole('heading', { level: 1, name: HEADLINE });
    expectNothingAboutSignUp();
    for (const button of screen.getAllByRole<HTMLButtonElement>('button')) {
      expect([button.textContent, button.disabled]).toEqual(['Sign in', true]);
    }
  });
});

describe('the home page while sign-up is closed', () => {
  beforeEach(() => {
    configReply = () => json({ ...config, signUp: 'closed' });
  });

  it('offers a visitor only "Sign in", and says that sign-up is not open yet', async () => {
    open();
    await loaded();
    // Spec 021 took "Sign in" out of the header.
    expect(screen.getAllByRole('button').map(textOf)).toEqual(['Sign in']);
    expect(within(screen.getByRole('banner')).queryByRole('button')).toBeNull();
    expect(textOf(within(panel()).getByRole('button').parentElement?.nextElementSibling)).toBe(
      CLOSED_NOTE,
    );
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(document.querySelectorAll('.button-primary')).toHaveLength(0);
    // Nothing takes the keyboard from the top of the page.
    expect(document.activeElement).toBe(document.body);
  });

  it('has the new words on the third card, and no closing band', async () => {
    open();
    await loaded();
    const access = screen.getByRole('heading', { level: 2, name: 'Getting access' });
    expect(textOf(access.nextElementSibling)).toBe(CLOSED_ACCESS);
    expect(closingBand()).toBeNull();
    expect(within(screen.getByRole('main')).getAllByRole('heading').map(textOf)).toEqual([
      HEADLINE,
      ...SECTIONS.map(([heading]) => heading),
    ]);
  });

  it('goes to the sign-in service from "Sign in"', async () => {
    open();
    await loaded();
    const button = within(panel()).getByRole<HTMLButtonElement>('button', { name: 'Sign in' });
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    button.click();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    expect(new URL(String(navigate.mock.calls[0]?.[0])).pathname).toBe('/oauth2/authorize');
  });

  it('gives a member the same quick links, and nothing about signing in', async () => {
    signedIn();
    open();
    const links = await quickLinks();
    await vi.waitFor(() => expect(linkNames(links)).toEqual(['Courses', 'Account']));
    expect(screen.queryByText(CLOSED_NOTE)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });
});

// The box and the states of a kept sign-in (docs/specs/021-installable-app, spec.md "Wording",
// part 2, and docs/design/installable-app.md "Home page, signed out").
describe('the home page and staying signed in', () => {
  const ENTRY = 'hs-ssom.kept-sign-in';
  const BOX = 'Keep me signed in on this device';
  const UNDER = 'For up to 7 days. Leave this empty on a device you share.';
  const box = () => screen.getByRole<HTMLInputElement>('checkbox', { name: BOX });
  const tokens = () => json({ access_token: 'renewed', token_type: 'Bearer', expires_in: 3600 });
  const refused = () => json({ error: 'invalid_grant' }, 400);
  const down = () => Promise.reject<Response>(new TypeError('Failed to fetch'));

  /** A browser with a kept sign-in, whose renewal gets this answer. */
  function kept(reply: () => Response | Promise<Response>) {
    localStorage.setItem(ENTRY, JSON.stringify({ v: 1, refreshToken: 'example-refresh' }));
    const others = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation((input, init) =>
      String(input instanceof Request ? input.url : input).endsWith('/oauth2/token')
        ? Promise.resolve(reply())
        : others(input, init),
    );
  }

  /** Every "Sign in" or "Sign up" that was ever drawn, however briefly. */
  function watchButtons() {
    const seen = new Set<string>();
    const look = () =>
      document.querySelectorAll('button').forEach((button) => {
        if (/^Sign (in|up)$/.test(button.textContent ?? '')) seen.add(button.textContent!);
      });
    const observer = new MutationObserver(look);
    observer.observe(document.body, { childList: true, subtree: true });
    return { seen, stop: () => observer.disconnect() };
  }

  it('puts the empty box before the buttons, in the panel', async () => {
    open();
    await loaded();
    expect(box().checked).toBe(false);
    expect(panel().contains(box())).toBe(true);
    expect(textOf(document.getElementById(box().getAttribute('aria-describedby')!))).toBe(UNDER);
    const first = within(panel()).getAllByRole('button')[0]!;
    expect(box().compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  });

  it('has the box before "Sign in" while sign-up is closed', async () => {
    configReply = () => json({ ...config, signUp: 'closed' });
    open();
    await loaded();
    expect(box().checked).toBe(false);
  });

  it('works before sign-in is ready, and keeps the choice for every button', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const others = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      await held;
      return others(input, init);
    });
    open();
    await screen.findByRole('heading', { level: 1, name: HEADLINE });
    expect(within(panel()).getByRole<HTMLButtonElement>('button').disabled).toBe(true);
    box().click();
    release();
    await loaded();
    expect(box().checked).toBe(true);
    const last = within(closingBand()!).getByRole<HTMLButtonElement>('button');
    await vi.waitFor(() => expect(last.disabled).toBe(false));
    last.click();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
    // The tick waits in the tab, and is not in the address.
    expect(String(navigate.mock.calls[0]?.[0])).not.toContain('keep');
    expect(Object.values(sessionStorage).join()).toContain('"keep":true');
  });

  it('says "Loading…" from the first drawing until the answer, with no visitor button', async () => {
    let answer: (response: Response) => void = () => {};
    kept(() => new Promise<Response>((resolve) => (answer = resolve)));
    const watch = watchButtons();
    open();
    await screen.findByRole('heading', { level: 1, name: HEADLINE });
    expect(textOf(within(panel()).getByRole('status'))).toBe('Loading…');
    await vi.waitFor(() => expect(requested).toContain('/config.json'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(textOf(within(panel()).getByRole('status'))).toBe('Loading…');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(closingBand()).toBeNull();

    answer(tokens());
    await quickLinks();
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    watch.stop();
    expect([...watch.seen]).toEqual([]);
  });

  it('looks as for a visitor when the kept sign-in has ended, with no message', async () => {
    kept(refused);
    open();
    await loaded();
    await vi.waitFor(() => expect(box().checked).toBe(false));
    expect(within(panel()).getAllByRole('button').map(textOf)).toEqual(['Sign up', 'Sign in']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/signed out|expired/)).toBeNull();
    expect(closingBand()).toBeTruthy();
    expect(localStorage.getItem(ENTRY)).toBeNull();
  });

  it('offers "Retry", the box, and "Sign in again" when it cannot be checked', async () => {
    kept(down);
    const watch = watchButtons();
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Your account could not be loaded.',
    );
    expect(within(panel()).getAllByRole('button').map(textOf)).toEqual(['Retry', 'Sign in again']);
    const [retry, again] = within(panel()).getAllByRole('button');
    const follows = (first: Element, second: Element) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(follows(retry!, box())).toBeTruthy();
    expect(follows(box(), again!)).toBeTruthy();
    expect(box().checked).toBe(false);
    expect(document.querySelectorAll('.button-primary')).toHaveLength(0);
    expect(closingBand()).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Your pages' })).toBeNull();
    watch.stop();
    expect([...watch.seen]).toEqual([]);
    expect(localStorage.getItem(ENTRY)).toContain('example-refresh');

    kept(tokens);
    retry!.click();
    await quickLinks();
  });

  it('looks as for a visitor after another tab signed out', async () => {
    kept(tokens);
    open();
    await quickLinks();
    localStorage.removeItem(ENTRY);
    window.dispatchEvent(new StorageEvent('storage', { key: ENTRY }));
    await vi.waitFor(() => expect(box().checked).toBe(false));
    expect(screen.queryByRole('navigation', { name: 'Your pages' })).toBeNull();
    expect(within(panel()).getAllByRole('button').map(textOf)).toEqual(['Sign up', 'Sign in']);
    expect(screen.queryByText(/signed out|expired/)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });
});
