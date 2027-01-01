// The member list and one person's page (docs/specs/004-roles-and-admin/contracts/pages-and-text.md).
import type { Ability, PersonDetail } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ID = '019a0000-0000-4000-8000-000000000002';

let abilities: Ability[];
let ada: PersonDetail;
let listed: string[];
let changes: { path: string; key: string | null; body: unknown }[];
let changeReply: () => Response;

const detail = (over: Partial<PersonDetail> = {}): PersonDetail => ({
  userId: ID,
  name: 'Ada',
  email: 'ada@example.com',
  status: 'approved',
  roles: ['guest'],
  placements: [],
  version: 3,
  createdAt: '2026-12-08T12:00:00.000Z',
  changes: [
    {
      at: '2026-12-08T13:00:00.000Z',
      action: 'approve',
      by: 'Grace',
      before: { status: 'waiting', roles: [] },
      after: { status: 'approved', roles: ['guest'] },
    },
  ],
  ...over,
});

beforeEach(() => {
  abilities = ['notes.own', 'admin.view', 'admin.change'];
  ada = detail();
  listed = [];
  changes = [];
  changeReply = () => json({ userId: ID, status: 'approved', roles: ['guest'], version: 4 });
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'https://site.example');
      if (url.pathname === '/config.json') return json(config);
      if (url.pathname === '/api/me') return json(me({ abilities }));
      if (url.pathname === '/api/admin/classes' || url.pathname === '/api/admin/years') {
        return json({ items: [] });
      }
      if (url.pathname === '/api/admin/terms' || url.pathname === '/api/admin/groups') {
        return json({ items: [] });
      }
      if (url.pathname === '/api/admin/offerings') return json({ move: 'none', offerings: [] });
      if (url.pathname.endsWith('/classes') && url.pathname.includes('/people/'))
        return json({ classes: [] });
      if (url.pathname === '/api/admin/people') {
        listed.push(url.search);
        const { userId, name, email, status, roles, version } = ada;
        const people = url.search.includes('nobody')
          ? []
          : [{ userId, name, email, status, roles, version }];
        return json({ people, nextCursor: null });
      }
      if (url.pathname === `/api/admin/people/${ID}` && !init?.method) return json(ada);
      changes.push({
        path: url.pathname,
        key: new Headers(init?.headers).get('idempotency-key'),
        body: JSON.parse(String(init?.body)) as unknown,
      });
      return changeReply();
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open(address: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [address] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const button = (name: string) => screen.findByRole('button', { name });
const box = (name: string) => screen.findByRole('checkbox', { name });
const failure = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-9' }, status);

describe('the way back to the list', () => {
  const back = () => screen.findByRole('link', { name: '← People' });

  it('stands above the person’s name, with People marked in the bar', async () => {
    open(`/admin/people/${ID}`);
    const heading = await screen.findByRole('heading', { level: 1, name: 'Ada' });
    const link = await back();
    expect(link.getAttribute('href')).toBe('/admin/people');
    // With the circle, which stands beside the name.
    expect(link.nextElementSibling!.contains(heading)).toBe(true);
    const current = screen
      .getByRole('navigation', { name: 'Admin pages' })
      .querySelector('[aria-current="page"] .option-title');
    expect(current?.textContent).toBe('People');
  });

  it('is there while the person is loading, and when that fails', async () => {
    const usual = vi.mocked(fetch).getMockImplementation()!;
    let answer: (reply: Response) => void = () => {};
    vi.mocked(fetch).mockImplementation((input, init) =>
      String(input).includes(ID)
        ? new Promise<Response>((resolve) => {
            answer = resolve;
          })
        : usual(input, init),
    );
    open(`/admin/people/${ID}`);
    await screen.findByText('Loading…');
    expect(await back()).toBeTruthy();
    // A failed read is tried again before the page says so.
    await vi.waitFor(
      () => {
        answer(failure(404, 'not_found')());
        expect(screen.getByRole('alert')).toBeTruthy();
      },
      { timeout: 10_000 },
    );
    expect(await back()).toBeTruthy();
  }, 15_000);
});

describe('/admin/people', () => {
  it('lists approved members, each linking to their page', async () => {
    open('/admin/people');
    const link = await screen.findByRole('link', { name: 'Ada' });
    expect(link.getAttribute('href')).toBe(`/admin/people/${ID}`);
    expect(listed).toEqual(['?status=approved']);
  });

  it('narrows by status and role', async () => {
    open('/admin/people');
    await screen.findByRole('link', { name: 'Ada' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
      target: { value: 'suspended' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Role' }), {
      target: { value: 'teacher' },
    });
    await vi.waitFor(() => expect(listed.at(-1)).toBe('?status=suspended&role=teacher'));
  });

  it('finds an address', async () => {
    open('/admin/people');
    await screen.findByRole('link', { name: 'Ada' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), {
      target: { value: ' nobody@example.com ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Find' }));
    expect(await screen.findByText('No one matches.')).toBeTruthy();
    expect(listed.at(-1)).toBe('?email=nobody%40example.com');
  });

  it('refuses someone without the ability, asking for nothing', async () => {
    abilities = ['notes.own'];
    open('/admin/people');
    expect(await screen.findByText('You do not have access to this page.')).toBeTruthy();
    expect(listed).toEqual([]);
  });
});

describe('/admin/people/{id}', () => {
  it('shows the person and their history', async () => {
    open(`/admin/people/${ID}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ada' })).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.getByRole('listitem').textContent).toMatch(/Approved.*Grace/);
  });

  it('saves the chosen roles', async () => {
    open(`/admin/people/${ID}`);
    fireEvent.click(await box('Teacher'));
    fireEvent.click(await button('Save roles'));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]).toEqual({
      path: `/api/admin/people/${ID}/roles`,
      key: expect.any(String),
      body: { version: 3, roles: ['guest', 'teacher'] },
    });
  });

  it('asks for at least one role', async () => {
    open(`/admin/people/${ID}`);
    fireEvent.click(await box('Guest'));
    fireEvent.click(await button('Save roles'));
    expect((await screen.findByRole('alert')).textContent).toBe('Choose at least one role.');
    expect(changes).toEqual([]);
  });

  it('suspends a member', async () => {
    open(`/admin/people/${ID}`);
    fireEvent.click(await button('Suspend'));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.body).toEqual({ version: 3, status: 'suspended' });
  });

  it('restores a suspended member', async () => {
    ada = detail({ status: 'suspended' });
    open(`/admin/people/${ID}`);
    fireEvent.click(await button('Restore access'));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]?.body).toEqual({ version: 3, status: 'approved' });
  });

  it('approves someone who was declined', async () => {
    ada = detail({ status: 'declined', roles: [] });
    open(`/admin/people/${ID}`);
    fireEvent.click(await button('Approve'));
    await vi.waitFor(() => expect(changes).toHaveLength(1));
    expect(changes[0]).toMatchObject({
      path: `/api/admin/people/${ID}/decision`,
      body: { version: 3, decision: 'approve', role: 'guest' },
    });
  });

  it('says why the last administrator cannot be removed', async () => {
    changeReply = failure(409, 'last_administrator');
    open(`/admin/people/${ID}`);
    fireEvent.click(await button('Suspend'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The last administrator cannot be removed or suspended.',
    );
  });

  it('says so when someone else changed the person first', async () => {
    changeReply = failure(409, 'conflict');
    open(`/admin/people/${ID}`);
    fireEvent.click(await button('Suspend'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/changed by someone else/);
  });

  it('reuses the key when a failed change is tried again', async () => {
    changeReply = failure(500, 'internal_error');
    open(`/admin/people/${ID}`);
    fireEvent.click(await button('Suspend'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/ref-9/);
    fireEvent.click(await button('Suspend'));
    await vi.waitFor(() => expect(changes).toHaveLength(2));
    expect(changes[1]?.key).toBe(changes[0]?.key);
  });

  it('lets support look but not change', async () => {
    abilities = ['notes.own', 'admin.view'];
    open(`/admin/people/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Ada' });
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Suspend' })).toBeNull();
  });
});
