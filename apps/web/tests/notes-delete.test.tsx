// Deleting a note on the notes page (contracts/web-and-auth.md "Notes page behavior"). The
// network is replaced at fetch.
import type { Note } from '@hs-ssom/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotesPage } from '../src/features/notes/notes-page.tsx';

const note = (n: number): Note => ({
  id: `019a0000-0000-7000-8000-${String(n).padStart(12, '0')}`,
  text: `note ${n}`,
  createdAt: `2026-11-30T12:00:0${n}.000Z`,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const page = (notes: Note[], nextCursor: string | null = null) => json({ notes, nextCursor });
const deleted = () => new Response(null, { status: 204 });
const failure = () =>
  json({ error: { code: 'internal_error', message: 'No.' }, correlationId: 'ref-123' }, 500);
const unauthorized = () => json({ message: 'Unauthorized' }, 401);

type Reply = () => Response | Promise<Response>;

/** Answers requests in order. A request beyond the list fails the test. */
function stubApi(...replies: Reply[]) {
  const requests: { method: string; path: string; headers: Headers }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      const method = init?.method ?? 'GET';
      requests.push({
        method,
        path: url.pathname + url.search,
        headers: new Headers(init?.headers),
      });
      const reply = replies.shift();
      if (!reply) throw new Error(`Unexpected request: ${method} ${url.pathname}`);
      return reply();
    }),
  );
  return { requests, deletes: () => requests.filter((r) => r.method === 'DELETE') };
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

function open(auth = fakeAuth()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotesPage auth={auth} />
    </QueryClientProvider>,
  );
}

const item = (text: string) => screen.getByText(text).closest('li')!;
const deleteButton = (text: string) =>
  within(item(text)).getByRole('button', { name: /^delet/i }) as HTMLButtonElement;
const remove = (text: string) => fireEvent.click(deleteButton(text));
const gone = (text: string) => vi.waitFor(() => expect(screen.queryByText(text)).toBeNull());

async function openWithTwo(...replies: Reply[]) {
  const api = stubApi(() => page([note(2), note(1)]), ...replies);
  open();
  await screen.findByText('note 2');
  return api;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('deleting a note', () => {
  it('sends the delete with the access token and removes only that note', async () => {
    const api = await openWithTwo(deleted);
    remove('note 1');
    await gone('note 1');
    expect(screen.getByText('note 2')).toBeTruthy();
    expect(api.deletes()).toHaveLength(1);
    expect(api.deletes()[0]?.path).toBe(`/api/notes/${note(1).id}`);
    expect(api.deletes()[0]?.headers.get('authorization')).toBe('Bearer token-1');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the note, with its button disabled, while waiting', async () => {
    const api = await openWithTwo(() => new Promise<Response>(() => {}));
    remove('note 1');
    await vi.waitFor(() => expect(deleteButton('note 1').disabled).toBe(true));
    remove('note 1');
    expect(deleteButton('note 2').disabled).toBe(false);
    expect(api.deletes()).toHaveLength(1);
  });

  it.each([
    ['the server fails', failure, /ref-123/],
    ['the network fails', () => Promise.reject<Response>(new TypeError('offline')), /not deleted/i],
  ])('keeps the note, says so, and can try again when %s', async (_name, reply, message) => {
    await openWithTwo(reply, deleted);
    remove('note 1');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/not deleted/i);
    expect(alert.textContent).toMatch(message);
    expect(screen.getByText('note 1')).toBeTruthy();
    await vi.waitFor(() => expect(deleteButton('note 1').disabled).toBe(false));
    remove('note 1');
    await gone('note 1');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // The API answers 204 for a note already deleted, for example in another tab.
  it('removes a note that was already deleted, with no error', async () => {
    await openWithTwo(deleted);
    remove('note 2');
    await gone('note 2');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows "No notes yet" after the last note', async () => {
    stubApi(() => page([note(1)]), deleted);
    open();
    await screen.findByText('note 1');
    remove('note 1');
    expect(await screen.findByText('No notes yet')).toBeTruthy();
  });

  it('does not claim there are no notes while more can be loaded', async () => {
    stubApi(
      () => page([note(2)], 'cursor-1'),
      deleted,
      () => page([note(1)]),
    );
    open();
    await screen.findByText('note 2');
    remove('note 2');
    await gone('note 2');
    expect(screen.queryByText('No notes yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('note 1')).toBeTruthy();
  });

  it('tries one token refresh after a 401', async () => {
    const api = await openWithTwo(unauthorized, deleted);
    remove('note 1');
    await gone('note 1');
    expect(api.deletes().at(-1)?.headers.get('authorization')).toBe('Bearer token-2');
  });

  it('asks for sign-in when the refresh fails, and keeps the note', async () => {
    stubApi(() => page([note(1)]), unauthorized);
    open(fakeAuth({ refreshes: false }));
    await screen.findByText('note 1');
    remove('note 1');
    expect(await screen.findByRole('button', { name: /sign in again/i })).toBeTruthy();
    expect(screen.getByText('note 1')).toBeTruthy();
  });
});

describe('a note in the brand style', () => {
  it('is a list item with its text, date, and a quiet "Delete"', async () => {
    await openWithTwo();
    const card = item('note 1');
    expect(card.querySelector('time')?.textContent).toBe(
      new Date(note(1).createdAt).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    );
    expect(deleteButton('note 1').textContent).toBe('Delete');
    expect(deleteButton('note 1').className).toBe('button-quiet');
  });

  it('writes out deleting, and shows a failure inside that note', async () => {
    await openWithTwo(failure, () => new Promise<Response>(() => {}));
    remove('note 1');
    const alert = await screen.findByRole('alert');
    expect(item('note 1').contains(alert)).toBe(true);
    expect(alert.textContent).toBe('The note was not deleted. Try again. Reference: ref-123');
    await vi.waitFor(() => expect(deleteButton('note 1').disabled).toBe(false));
    remove('note 1');
    await vi.waitFor(() => expect(deleteButton('note 1').textContent).toBe('Deleting…'));
  });
});
