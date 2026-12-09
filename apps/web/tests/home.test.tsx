// The school home page. Its words are fixed by contracts/home-page.md, which the owner
// approved: a change here needs a change there first.
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';

const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
};
const SCHOOL = 'Holy Spirit Supernatural School of Ministry';
const SECTIONS = [
  [
    'About the school',
    'Holy Spirit Supernatural School of Ministry, or HS-SSOM, is a school of ministry. ' +
      'This website is a place for its students to sign in and use the tools the school ' +
      'provides.',
  ],
  [
    'For students',
    'Once you have signed in, you can keep short notes of your own. Add a note, come back ' +
      'to it later, and delete it when you no longer need it. Other students cannot see ' +
      'your notes.',
  ],
  [
    'Getting access',
    'Anyone can choose Sign up and enter the code that is sent to them, or choose Continue ' +
      'with Amazon. Then give your name, and the school will review your request. Until it ' +
      'is approved you can see only the public pages.',
  ],
] as const;

let configReply: () => Response;
const navigate = vi.fn<(url: string) => void>();

beforeEach(() => {
  configReply = () => new Response(JSON.stringify(config));
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => configReply()),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

/** Leaves what the sign-in library keeps in the tab after a sign-in. */
function alreadySignedIn() {
  const issuer = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
  sessionStorage.setItem(
    `oidc.user:${issuer}:${config.clientId}`,
    JSON.stringify({
      access_token: 'example-access',
      token_type: 'Bearer',
      profile: { sub: 'user-1' },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
}

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/'] }), { navigate });
  render(<App router={router} queryClient={createQueryClient()} />);
}

/** Text as read, with the line breaks of the source collapsed. */
const textOf = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

async function readyButton(name: string) {
  const button = await screen.findByRole<HTMLButtonElement>('button', { name });
  await vi.waitFor(() => expect(button.disabled).toBe(false));
  return button;
}

const mainActions = () => screen.getByRole('main').querySelectorAll('.button-primary');

function expectContent() {
  const main = screen.getByRole('main');
  expect(within(main).getByRole('heading', { level: 1, name: SCHOOL })).toBeTruthy();
  expect(within(main).getByText('The online home for students of HS-SSOM.')).toBeTruthy();
  expect(within(main).getByRole('img', { name: SCHOOL })).toBeTruthy();

  const headings = within(main).getAllByRole('heading', { level: 2 });
  expect(headings.map(textOf)).toEqual(SECTIONS.map(([heading]) => heading));
  headings.forEach((heading, index) => {
    expect(textOf(heading.nextElementSibling)).toBe(SECTIONS[index]?.[1]);
  });
}

describe('the home page', () => {
  it('shows the title, purpose, logo, and the three sections in order', async () => {
    open();
    await screen.findByRole('heading', { level: 1, name: SCHOOL });
    expectContent();
  });

  // The logo sits straight on the page: the owner wants no box or border around it.
  it('draws no card around the logo', async () => {
    open();
    const logo = await screen.findByRole('img', { name: SCHOOL });
    expect(logo.closest('.card')).toBeNull();
  });

  it('offers signed-out visitors "Sign in" first, then "Sign up", with the note', async () => {
    open();
    const signIn = await readyButton('Sign in');
    const signUp = await readyButton('Sign up');
    expect([...mainActions()]).toEqual([signIn]);
    expect(signIn.compareDocumentPosition(signUp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      screen.getByText('The school reviews each new account before it can be used.'),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Your notes' })).toBeNull();
  });

  it('makes "Your notes" the main action for a signed-in member', async () => {
    alreadySignedIn();
    open();
    const notes = await screen.findByRole('link', { name: 'Your notes' });
    expect(notes.getAttribute('href')).toBe('/notes');
    expect([...mainActions()]).toEqual([notes]);
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();
    expect(screen.queryByText(/signing up needs/i)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('still shows its content, with a notice, when sign-in is not available', async () => {
    configReply = () => new Response('', { status: 404 });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Sign-in is not available right now.',
    );
    expectContent();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Sign in' }).disabled).toBe(true);
  });
});
