// The notes page (contracts/web-and-auth.md "Notes page behavior"). The network is
// replaced at fetch, so these tests also fix what the page sends to the API. Sign-in is
// passed in; T060 provides the real one. Delete arrives with User Story 3.
import type { Note } from '@hs-ssom/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface NotesAuth {
  /** The current access token, or null when signed out. */
  accessToken(): string | null;
  /** Tries once to get a new token. */
  refresh(): Promise<boolean>;
  /** Starts sign-in again. */
  signIn(): void;
}

const note = (n: number, text = `note ${n}`): Note => ({
  id: `019a0000-0000-7000-8000-${String(n).padStart(12, '0')}`,
  text,
  createdAt: `2026-11-30T12:00:${String(n % 60).padStart(2, '0')}.000Z`,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const page = (notes: Note[], nextCursor: string | null = null) => json({ notes, nextCursor });
const failure = (status: number, code = 'internal_error') =>
  json({ error: { code, message: 'Something went wrong.' }, correlationId: 'ref-123' }, status);
const unauthorized = () => json({ message: 'Unauthorized' }, 401);

interface Sent {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

type Reply = (request: Sent) => Response | Promise<Response>;

/** Answers requests in order. A request beyond the list fails the test. */
function stubApi(...replies: Reply[]) {
  const requests: Sent[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      const request = {
        method: init?.method ?? 'GET',
        path: url.pathname + url.search,
        headers: new Headers(init?.headers),
        body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      };
      requests.push(request);
      const reply = replies.shift();
      if (!reply) throw new Error(`Unexpected request: ${request.method} ${request.path}`);
      return reply(request);
    }),
  );
  return {
    requests,
    posts: () => requests.filter((request) => request.method === 'POST'),
    keys: () =>
      requests
        .filter((request) => request.method === 'POST')
        .map((request) => request.headers.get('idempotency-key')),
  };
}

function fakeAuth(options: { refreshes?: boolean } = {}) {
  let token = 'token-1';
  return {
    accessToken: () => token,
    refresh: vi.fn(async () => {
      if (options.refreshes === false) return false;
      token = 'token-2';
      return true;
    }),
    signIn: vi.fn(),
  };
}

async function open(
  auth: NotesAuth = fakeAuth(),
  // No automatic query retries, so each test decides what is sent.
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  // A variable keeps the typecheck passing until T061 creates the module.
  const modulePath = '../src/features/notes/notes-page.tsx';
  const { NotesPage } = (await import(/* @vite-ignore */ modulePath)) as {
    NotesPage: ComponentType<{ auth: NotesAuth }>;
  };
  return render(
    <QueryClientProvider client={queryClient}>
      <NotesPage auth={auth} />
    </QueryClientProvider>,
  );
}

const textbox = () => screen.getByRole('textbox', { name: /note/i }) as HTMLTextAreaElement;
const addButton = () => screen.getByRole('button', { name: /^add/i }) as HTMLButtonElement;
const type = (text: string) => fireEvent.change(textbox(), { target: { value: text } });
const submit = () => fireEvent.click(addButton());
const alertText = async () => (await screen.findByRole('alert')).textContent;

/** Opens the page with an empty list and waits until it is ready. */
async function openEmpty(...replies: Reply[]) {
  const api = stubApi(() => page([]), ...replies);
  await open();
  await screen.findByText('No notes yet');
  return api;
}

/** Waits until a save has finished and the button can be used again. */
const settled = () => vi.waitFor(() => expect(addButton().disabled).toBe(false));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('loading the list', () => {
  it('shows a loading message while waiting', async () => {
    stubApi(() => new Promise<Response>(() => {}));
    await open();
    expect(await screen.findByText(/loading/i)).toBeTruthy();
    expect(screen.queryByText('No notes yet')).toBeNull();
  });

  it('shows "No notes yet" with the add form, and sends the access token', async () => {
    const api = await openEmpty();
    expect(textbox()).toBeTruthy();
    expect(addButton()).toBeTruthy();
    expect(api.requests[0]).toMatchObject({ method: 'GET', path: '/api/notes' });
    expect(api.requests[0]?.headers.get('authorization')).toBe('Bearer token-1');
  });

  it('shows each note with its creation time, in the order received', async () => {
    stubApi(() => page([note(2), note(1)]));
    const { container } = await open();
    await screen.findByText('note 2');
    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual([expect.stringContaining('note 2'), expect.stringContaining('note 1')]);
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(note(2).createdAt);
  });

  it.each([
    ['the server fails', () => failure(500)],
    ['the network fails', () => Promise.reject<Response>(new TypeError('offline'))],
    ['the answer has an unexpected shape', () => json({ items: [] })],
  ])('shows an error with Retry, not the empty message, when %s', async (_name, reply) => {
    stubApi(reply, () => page([note(1)]));
    await open();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('No notes yet')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('note 1')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('showing note text', () => {
  it('renders markup as text, never as HTML', async () => {
    const markup = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    stubApi(() => page([note(1, markup)]));
    const { container } = await open();
    expect(await screen.findByText(markup)).toBeTruthy();
    expect(container.querySelector('img, script')).toBeNull();
  });
});

describe('adding a note', () => {
  it('sends the trimmed text with a new key, shows it first, and clears the box', async () => {
    const api = stubApi(
      () => page([note(1)]),
      () => json(note(2, 'hello'), 201),
      // The page may reload the list after saving.
      () => page([note(2, 'hello'), note(1)]),
    );
    await open();
    await screen.findByText('note 1');
    type('  hello  ');
    submit();

    expect(await screen.findByText('hello', { selector: ':not(textarea)' })).toBeTruthy();
    await vi.waitFor(() => expect(textbox().value).toBe(''));
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('hello');

    const [post] = api.posts();
    expect(post).toMatchObject({ path: '/api/notes', body: { text: 'hello' } });
    expect(post?.headers.get('content-type')).toBe('application/json');
    expect(post?.headers.get('authorization')).toBe('Bearer token-1');
    expect(post?.headers.get('idempotency-key')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('disables the button while saving, so a second click sends nothing', async () => {
    const api = await openEmpty(() => new Promise<Response>(() => {}));
    type('once');
    submit();
    await vi.waitFor(() => expect(addButton().disabled).toBe(true));
    submit();
    expect(api.posts()).toHaveLength(1);
  });

  it.each([
    ['blank', '   '],
    ['too long', 'a'.repeat(501)],
  ])('explains a note that is %s, keeps the text, and sends nothing', async (_name, text) => {
    const api = await openEmpty();
    type(text);
    submit();
    expect(await alertText()).toBeTruthy();
    expect(textbox().value).toBe(text);
    expect(api.posts()).toHaveLength(0);
  });

  it('accepts 500 emoji, and does not cut typing off with a length attribute', async () => {
    const api = await openEmpty(() => new Promise<Response>(() => {}));
    // "maxlength" counts UTF-16 units, so it would stop at 250 emoji.
    expect(textbox().getAttribute('maxlength')).toBeNull();
    type('\u{1F600}'.repeat(500));
    submit();
    await vi.waitFor(() => expect(api.posts()).toHaveLength(1));
  });
});

describe('a failed save', () => {
  it('shows the reference from the error and keeps the typed text', async () => {
    await openEmpty(() => failure(500));
    type('keep me');
    submit();
    expect(await alertText()).toContain('ref-123');
    expect(textbox().value).toBe('keep me');
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('keeps the typed text when offline', async () => {
    await openEmpty(() => Promise.reject<Response>(new TypeError('offline')));
    type('keep me');
    submit();
    expect(await alertText()).toBeTruthy();
    expect(textbox().value).toBe('keep me');
  });

  it('reuses the idempotency key when the same text is sent again', async () => {
    const api = await openEmpty(
      () => failure(503, 'retry_later'),
      () => Promise.reject<Response>(new TypeError('offline')),
      () => failure(500),
    );
    type('same text');
    for (const attempt of [1, 2, 3]) {
      submit();
      await vi.waitFor(() => expect(api.posts()).toHaveLength(attempt));
      await settled();
    }
    expect(new Set(api.keys()).size).toBe(1);
  });

  it('uses a new key after the text changes', async () => {
    const api = await openEmpty(
      () => failure(500),
      () => failure(500),
    );
    type('first');
    submit();
    await screen.findByRole('alert');
    await settled();
    type('second');
    submit();
    await vi.waitFor(() => expect(api.posts()).toHaveLength(2));
    expect(new Set(api.keys()).size).toBe(2);
  });

  it('uses a new key for the next note after a success, even with the same text', async () => {
    const api = await openEmpty(
      () => json(note(1, 'again'), 201),
      () => page([note(1, 'again')]),
    );
    type('again');
    submit();
    await vi.waitFor(() => expect(textbox().value).toBe(''));
    await settled();

    // Answers for the second save, whether or not the page reloaded the list first.
    const second = stubApi(
      () => json(note(2, 'again'), 201),
      () => page([note(2, 'again'), note(1, 'again')]),
    );
    type('again');
    submit();
    await vi.waitFor(() => expect(second.posts()).toHaveLength(1));
    expect(second.keys()[0]).not.toBe(api.keys()[0]);
  });
});

describe('more than one page', () => {
  it('offers "Load more", adds the next page, then removes the button', async () => {
    const api = stubApi(
      () => page([note(2)], 'next-page'),
      () => page([note(1)]),
    );
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('note 1')).toBeTruthy();
    expect(screen.getByText('note 2')).toBeTruthy();
    expect(api.requests[1]?.path).toBe('/api/notes?cursor=next-page');
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('does not offer it when everything is shown', async () => {
    stubApi(() => page([note(1)]));
    await open();
    await screen.findByText('note 1');
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });
});

describe('an expired sign-in (401)', () => {
  const askToSignIn = () => screen.findByRole('button', { name: /sign in again/i });

  it('refreshes once and repeats the request with the new token', async () => {
    const api = stubApi(unauthorized, () => page([note(1)]));
    const auth = fakeAuth();
    await open(auth);
    expect(await screen.findByText('note 1')).toBeTruthy();
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(api.requests[1]?.headers.get('authorization')).toBe('Bearer token-2');
  });

  it('asks the user to sign in again when the new token is also refused', async () => {
    const api = stubApi(unauthorized, unauthorized);
    const auth = fakeAuth();
    await open(auth);
    fireEvent.click(await askToSignIn());
    expect(auth.signIn).toHaveBeenCalledTimes(1);
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(api.requests).toHaveLength(2);
    expect(screen.queryByText('No notes yet')).toBeNull();
  });

  it('asks the user to sign in again when the refresh fails', async () => {
    const api = stubApi(unauthorized);
    await open(fakeAuth({ refreshes: false }));
    expect(await askToSignIn()).toBeTruthy();
    expect(api.requests).toHaveLength(1);
  });

  // The app's own query settings retry failures. A refused sign-in must not be retried.
  it('does not repeat the refresh when the app would retry a failed query', async () => {
    const api = stubApi(unauthorized);
    const auth = fakeAuth({ refreshes: false });
    await open(auth, new QueryClient());
    expect(await askToSignIn()).toBeTruthy();
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(api.requests).toHaveLength(1);
  });

  it('repeats a save with the same key after refreshing', async () => {
    const api = stubApi(
      () => page([]),
      unauthorized,
      () => json(note(1, 'kept'), 201),
      () => page([note(1, 'kept')]),
    );
    await open();
    await screen.findByText('No notes yet');
    type('kept');
    submit();
    await vi.waitFor(() => expect(api.posts()).toHaveLength(2));
    expect(new Set(api.keys()).size).toBe(1);
    expect(api.posts()[1]?.headers.get('authorization')).toBe('Bearer token-2');
  });

  it('keeps the typed text when a save needs a new sign-in', async () => {
    stubApi(() => page([]), unauthorized);
    await open(fakeAuth({ refreshes: false }));
    await screen.findByText('No notes yet');
    type('do not lose me');
    submit();
    expect(await askToSignIn()).toBeTruthy();
    expect(textbox().value).toBe('do not lose me');
  });
});

// How the page looks and reads in the school's style (docs/specs/003-site-branding,
// contracts/brand.md and the "Screens" table of the brand style).
describe('the notes page in the brand style', () => {
  const mainActions = () =>
    [...document.querySelectorAll('.button-primary')].map((button) => button.textContent);

  it('says under the title that other students cannot see the notes', async () => {
    await openEmpty();
    const title = screen.getByRole('heading', { level: 1, name: 'Your notes' });
    expect(title.nextElementSibling?.textContent).toBe('Other students cannot see your notes.');
  });

  it('has "Add" as its one main action', async () => {
    stubApi(() => page([note(1)], 'next-page'));
    await open();
    await screen.findByText('note 1');
    expect(mainActions()).toEqual(['Add']);
    expect(screen.getByRole('textbox', { name: 'New note' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Load more' })).toBeTruthy();
  });

  it('writes out loading, empty, and saving', async () => {
    stubApi(() => new Promise<Response>(() => {}));
    await open();
    expect(await screen.findByText('Loading notes…')).toBeTruthy();
    cleanup();

    await openEmpty(() => new Promise<Response>(() => {}));
    type('wait');
    submit();
    expect(await screen.findByRole('button', { name: 'Adding…' })).toBeTruthy();
  });

  it('says why a list failed, then offers "Retry"', async () => {
    stubApi(() => failure(500));
    await open();
    expect(await alertText()).toBe('Your notes could not be loaded. Reference: ref-123');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  it('puts a failed save under the field, and ties the two together', async () => {
    await openEmpty(() => failure(500));
    type('keep me');
    submit();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('The note was not saved. Try again. Reference: ref-123');
    expect(textbox().nextElementSibling).toBe(alert);
    expect(textbox().getAttribute('aria-describedby')).toBe(alert.id);
  });

  it('makes "Sign in again" the one main action when sign-in has expired', async () => {
    stubApi(() => page([]), unauthorized);
    await open(fakeAuth({ refreshes: false }));
    await screen.findByText('No notes yet');
    type('later');
    submit();
    expect(await alertText()).toBe('Your sign-in has expired.');
    expect(mainActions()).toEqual(['Sign in again']);
  });
});
