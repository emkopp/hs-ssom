// The account page, and who may see the notes and admin pages
// (docs/specs/004-roles-and-admin/contracts/pages-and-text.md).
import { ROLES, type Environment, type Me, type Role } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

let account: Me;
let environment: Environment;
let requests: { method: string; path: string; key: string | null; body: unknown }[];
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  account = me();
  environment = 'dev';
  requests = [];
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'https://site.example').pathname;
      if (path === '/config.json') return json({ ...config, environment });
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined;
      requests.push({
        method,
        path,
        key: new Headers(init?.headers).get('idempotency-key'),
        body,
      });
      if (path === '/api/me') return json(account);
      if (path === '/api/me/completions') return json({ completions: [] });
      // A password account with no record has nothing to set up with Amazon.
      if (path === '/api/me/signin') {
        return json({ error: { code: 'not_found', message: 'x' }, correlationId: 'ref-1' }, 404);
      }
      if (path === '/api/me/name') {
        account = me({ name: (body as { name: string }).name, status: 'waiting' });
        return json(account);
      }
      if (path === '/api/notes') return json({ notes: [], nextCursor: null });
      throw new Error(`Unexpected request: ${method} ${path}`);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  render(<App router={router} queryClient={createQueryClient()} />);
  return router;
}

const asked = (path: string) => requests.filter((request) => request.path === path);

describe('/account', () => {
  it.each([
    ['waiting', 'Your request is waiting for the school to review it.'],
    ['declined', 'Your request was not approved.'],
    ['suspended', 'Your access is paused. Contact the school.'],
    ['none', 'Your account is not set up. Contact the school.'],
    ['approved', 'Your account is approved.'],
  ] as const)('tells a person who is %s where they stand', async (status, text) => {
    account = me({ status });
    open('/account');
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('asks a new person for their name, then shows that they are waiting', async () => {
    account = me({ status: 'new' });
    open('/account');
    expect(
      await screen.findByText('Tell us your name to send your request to the school.'),
    ).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), {
      target: { value: '  Ada  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(
      await screen.findByText('Your request is waiting for the school to review it.'),
    ).toBeTruthy();
    expect(asked('/api/me/name')).toEqual([
      { method: 'PUT', path: '/api/me/name', key: expect.any(String), body: { name: 'Ada' } },
    ]);
  });

  it('sends nothing for an empty name', async () => {
    account = me({ status: 'new' });
    open('/account');
    fireEvent.click(await screen.findByRole('button', { name: 'Send request' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/write your name/i);
    expect(asked('/api/me/name')).toEqual([]);
  });
});

// The words are in docs/specs/021-installable-app, spec.md "Wording".
describe('the note about putting the site on a phone', () => {
  const TITLE = 'Put HS-SSOM on your phone';
  const NOTE = [
    ['H2', TITLE],
    [
      'P',
      'Add the school to your home screen, and it opens like an app. It needs an internet ' +
        'connection.',
    ],
    ['H3', 'iPhone'],
    [
      'P',
      'Open this site in Safari. Choose Share, then Add to Home Screen. Leave Open as Web App ' +
        'on, then choose Add. If you do not see Share, choose the three dots first.',
    ],
    [
      'P',
      'On an iPhone the app and Safari do not share anything. Sign in again in the app. Green ' +
        'checks you made in Safari do not show in the app, and removing the app removes the ' +
        'checks you made there.',
    ],
    ['H3', 'Android'],
    [
      'P',
      'Open this site in Chrome. Choose the three dots, then Add to Home screen or Install app, ' +
        'and follow the steps.',
    ],
  ];
  const session = {
    userId: null,
    name: null,
    role: 'student' as const,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
  const title = () => screen.queryByRole('heading', { level: 2, name: TITLE });
  /** The note stands last in the page's content, with these words and headings. */
  function expectNote() {
    const note = screen.getByRole('main').lastElementChild!;
    expect([...note.children].map((one) => [one.tagName, one.textContent])).toEqual(NOTE);
  }

  it.each([
    ['new', 'Tell us your name to send your request to the school.'],
    ['waiting', 'Your request is waiting for the school to review it.'],
    ['declined', 'Your request was not approved.'],
    ['suspended', 'Your access is paused. Contact the school.'],
    ['none', 'Your account is not set up. Contact the school.'],
    ['approved', 'Your account is approved.'],
  ] as const)('is last on the page for a person who is %s', async (status, text) => {
    account = me({
      status,
      abilities: status === 'approved' ? ['notes.own'] : [],
      placements:
        status === 'approved'
          ? [{ classId: 'c', yearId: 'y', className: 'Foundations', yearName: 'Year 1' }]
          : [],
    });
    open('/account/devices');
    await screen.findByRole('heading', { level: 2, name: TITLE });
    expectNote();
    cleanup();
    open('/account');
    expect(await screen.findByText(text)).toBeTruthy();
    expect(title()).toBeNull();
  });

  it('is there in a support view', async () => {
    account = me({ session });
    open('/account/devices');
    expect(await screen.findByText(/^Viewing as/)).toBeTruthy();
    expectNote();
  });

  it('is there when the browser cannot say whether this is the app', async () => {
    expect(window.matchMedia).toBeUndefined();
    open('/account/devices');
    expect(await screen.findByRole('heading', { level: 2, name: TITLE })).toBeTruthy();
  });

  it.each([
    ['is not there inside the app', true],
    ['is there in a browser that says it is not the app', false],
  ])('%s', async (_name, standalone) => {
    const matchMedia = vi.fn((query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    open('/account/devices');
    await screen.findByRole('heading', { level: 1, name: 'Sign-in and devices' });
    await screen.findByRole('heading', { level: 2, name: 'Staying signed in' });
    expect(title() === null).toBe(standalone);
    expect(matchMedia).toHaveBeenCalledWith('(display-mode: standalone)');
  });
});

// docs/specs/021-installable-app, spec.md "Wording", part 2.
describe('staying signed in, on Sign-in and devices', () => {
  const ISSUER = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
  const ENTRY = 'hs-ssom.kept-sign-in';
  const BOX = 'Keep me signed in on this device';
  const UNTIL_CLOSED = 'You are signed in until you close this tab or the app.';
  const LOST = 'If you lose this device, tell the school. An administrator can pause your access.';
  // Noon, so that the date 7 days on is the same in any time zone.
  const signedInOn = Date.UTC(2026, 11, 28, 12) / 1000;

  /** A sign-in in the tab with what keeping it needs. */
  function tab(claims: object = { auth_time: signedInOn }) {
    sessionStorage.setItem(
      `oidc.user:${ISSUER}:${config.clientId}`,
      JSON.stringify({
        access_token: 'example-access',
        refresh_token: 'example-refresh',
        id_token: `x.${btoa(JSON.stringify(claims))}.x`,
        token_type: 'Bearer',
        profile: { sub: 'user-1' },
      }),
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  const box = () => screen.findByRole<HTMLInputElement>('checkbox', { name: BOX });
  const under = () => screen.getByRole('status').textContent;

  it('has an empty box, before the help note, and no longer on Your account', async () => {
    account = me({
      status: 'approved',
      placements: [{ classId: 'c', yearId: 'y', className: 'Foundations', yearName: 'Year 1' }],
    });
    tab();
    open('/account/devices');
    expect((await box()).checked).toBe(false);
    expect(under()).toBe(UNTIL_CLOSED);
    expect(screen.getByText(LOST)).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Staying signed in', 'Put HS-SSOM on your phone']);

    cleanup();
    open('/account');
    await screen.findByRole('heading', { level: 2, name: 'Completed' });
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Your picture', 'Program and year', 'Completed', 'Your links']);
  });

  it('keeps the sign-in at once when ticked, and says until when', async () => {
    tab();
    open('/account/devices');
    const ticked = await box();
    fireEvent.click(ticked);
    expect(ticked.checked).toBe(true);
    expect(under()).toBe('You stay signed in here until 4 January 2027, unless you sign out.');
    expect(JSON.parse(localStorage.getItem(ENTRY)!)).toEqual({
      v: 1,
      refreshToken: 'example-refresh',
    });

    fireEvent.click(ticked);
    expect(ticked.checked).toBe(false);
    expect(under()).toBe(UNTIL_CLOSED);
    expect(localStorage.getItem(ENTRY)).toBeNull();
  });

  it('goes back to empty and says so when the browser keeps nothing', async () => {
    tab();
    open('/account/devices');
    const empty = await box();
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this !== window.localStorage) real.call(this, key, value);
    });
    fireEvent.click(empty);
    expect(empty.checked).toBe(false);
    expect(under()).toBe(`This browser could not keep your sign-in. ${UNTIL_CLOSED}`);
  });

  it('leaves out the date when it cannot be read', async () => {
    tab({});
    open('/account/devices');
    const ticked = await box();
    fireEvent.click(ticked);
    expect(ticked.checked).toBe(true);
    expect(under()).toBe('');
    expect(screen.getByText(LOST)).toBeTruthy();
  });

  // docs/specs/015-open-sign-up, FR-016 and SC-005: the five roles, on each copy of the site.
  const STAFF: Role[] = ['administrator', 'support'];
  const offered = async (roles: Role[], shown: boolean) => {
    account = me({ roles });
    tab();
    open('/account/devices');
    // The last thing on the page, so the account has been read.
    await screen.findByRole('heading', { level: 2, name: 'Put HS-SSOM on your phone' });
    expect(screen.queryByRole('checkbox', { name: BOX }) !== null).toBe(shown);
    expect(screen.queryByRole('heading', { level: 2, name: 'Staying signed in' }) !== null).toBe(
      shown,
    );
    expect(screen.queryByText(LOST) !== null).toBe(shown);
  };

  it.each(ROLES)('is offered on dev to the role %s', async (role) => {
    await offered([role], true);
  });

  it.each(ROLES)('is offered on production to the role %s only if not staff', async (role) => {
    environment = 'prod';
    await offered([role], !STAFF.includes(role));
  });

  it('is not offered on production to a teacher who is also an administrator', async () => {
    environment = 'prod';
    await offered(['teacher', 'administrator'], false);
  });

  it('is not there in a support view, where the help note stays', async () => {
    account = me({
      session: {
        userId: null,
        name: null,
        role: 'student',
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      },
    });
    tab();
    open('/account/devices');
    expect(await screen.findByText(/^Viewing as/)).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Staying signed in' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: BOX })).toBeNull();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Put HS-SSOM on your phone' }),
    ).toBeTruthy();
  });
});

// docs/specs/023-account-and-navigation, contracts/screens.md "The Pages of the Account".
describe('the bar of the account', () => {
  const bar = () => screen.queryByRole('navigation', { name: 'Account pages' });
  const blocks = () =>
    within(bar()!)
      .getAllByRole('link')
      .map((link) => link.textContent.replace(/\s+/g, ' '));
  const app = () =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: query === '(display-mode: standalone)' })),
    );
  const NOTHING = 'There is nothing to set here on this device.';

  it.each([
    ['approved', 'Your picture, program, and links'],
    ['waiting', 'Where your account stands'],
  ] as const)('has both pages for a person who is %s', async (status, line) => {
    account = me({ status });
    open('/account');
    await vi.waitFor(() =>
      expect(blocks()).toEqual([
        `Your account ${line}`,
        'Sign-in and devices Stay signed in, and use your phone',
      ]),
    );
    expect(within(bar()!).getByRole('link', { current: 'page' }).textContent).toContain(line);

    fireEvent.click(within(bar()!).getByRole('link', { name: /^Sign-in and devices/ }));
    await screen.findByRole('heading', { level: 1, name: 'Sign-in and devices' });
    expect(within(bar()!).getByRole('link', { current: 'page' }).textContent).toContain(
      'Sign-in and devices',
    );
    await vi.waitFor(() => expect(document.title).toBe('Sign-in and devices · HS-SSOM'));
    expect(screen.queryByText(NOTHING)).toBeNull();
    // The round button has its ring here too.
    expect(screen.getByRole('button', { name: /^Your account/ }).dataset['here']).toBe('true');
  });

  it('is there inside the app, where the box is still offered', async () => {
    app();
    open('/account/devices');
    await screen.findByRole('heading', { level: 2, name: 'Staying signed in' });
    expect(bar()).not.toBeNull();
    expect(screen.queryByText(NOTHING)).toBeNull();
  });

  it('is left out for staff on production inside the app, with nothing to set', async () => {
    app();
    environment = 'prod';
    account = me({ roles: ['administrator'] });
    open('/account/devices');
    expect(await screen.findByText(NOTHING)).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(bar()).toBeNull();
  });
});

describe('other pages', () => {
  it.each(['new', 'waiting', 'declined', 'suspended', 'none'] as const)(
    'sends a person who is %s from /notes to /account, asking for no notes',
    async (status) => {
      account = me({ status });
      const router = open('/notes');
      await vi.waitFor(() => expect(router.state.location.pathname).toBe('/account'));
      expect(asked('/api/notes')).toEqual([]);
    },
  );

  it('shows notes, and no admin link, to a guest', async () => {
    account = me({ status: 'approved', abilities: ['notes.own'] });
    open('/notes');
    expect(await screen.findByText('No notes yet')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  });

  it('refuses /admin to someone without the ability, asking for no queue', async () => {
    account = me({ status: 'approved', abilities: ['notes.own'] });
    open('/admin');
    expect(await screen.findByText('You do not have access to this page.')).toBeTruthy();
    expect(asked('/api/admin/queue')).toEqual([]);
  });
});
