// The approval queue (docs/specs/004-roles-and-admin/contracts/pages-and-text.md).
import type { Ability, Queue } from '@hs-ssom/shared';
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

const ADA = {
  userId: '019a0000-0000-4000-8000-000000000002',
  name: 'Ada',
  email: 'ada@example.com',
  queuedAt: '2026-12-08T12:00:00.000Z',
  version: 2,
};

let abilities: Ability[];
let waiting: Queue['people'];
let decisions: { path: string; key: string | null; body: unknown }[];
let decisionReply: () => Response;

beforeEach(() => {
  abilities = ['notes.own', 'admin.view', 'admin.change'];
  waiting = [ADA];
  decisions = [];
  decisionReply = () => {
    waiting = [];
    return json({ userId: ADA.userId, status: 'approved', roles: ['student'], version: 3 });
  };
  signedIn();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'https://site.example').pathname;
      if (path === '/config.json') return json(config);
      if (path === '/api/me') return json(me({ abilities }));
      if (path === '/api/admin/queue') return json({ people: waiting, nextCursor: null });
      decisions.push({
        path,
        key: new Headers(init?.headers).get('idempotency-key'),
        body: JSON.parse(String(init?.body)) as unknown,
      });
      return decisionReply();
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function open() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/admin'] }), {
    navigate: vi.fn(),
  });
  render(<App router={router} queryClient={createQueryClient()} />);
}

const row = async () => within(await screen.findByRole('listitem'));
const failure = (status: number, code: string) => () =>
  json({ error: { code, message: 'No.' }, correlationId: 'ref-9' }, status);
const path = `/api/admin/people/${ADA.userId}/decision`;

describe('/admin', () => {
  it('shows each waiting person with their address', async () => {
    open();
    const ada = await row();
    expect(ada.getByText('Ada')).toBeTruthy();
    expect(ada.getByText('ada@example.com')).toBeTruthy();
  });

  it('approves with the chosen role', async () => {
    open();
    const ada = await row();
    fireEvent.change(ada.getByRole('combobox', { name: 'Role' }), {
      target: { value: 'student' },
    });
    fireEvent.click(ada.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('No one is waiting.')).toBeTruthy();
    expect(decisions).toEqual([
      {
        path,
        key: expect.any(String),
        body: { version: 2, decision: 'approve', role: 'student' },
      },
    ]);
  });

  it('declines', async () => {
    open();
    fireEvent.click((await row()).getByRole('button', { name: 'Decline' }));
    expect(await screen.findByText('No one is waiting.')).toBeTruthy();
    expect(decisions[0]?.body).toEqual({ version: 2, decision: 'decline' });
  });

  it('reuses the key when a failed decision is tried again', async () => {
    decisionReply = failure(500, 'internal_error');
    open();
    const ada = await row();
    fireEvent.click(ada.getByRole('button', { name: 'Approve' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/ref-9/);
    fireEvent.click(ada.getByRole('button', { name: 'Approve' }));
    await vi.waitFor(() => expect(decisions).toHaveLength(2));
    expect(decisions[1]?.key).toBe(decisions[0]?.key);
  });

  it('says so, and reloads, when someone else decided first', async () => {
    decisionReply = () => {
      waiting = [];
      return failure(409, 'conflict')();
    };
    open();
    fireEvent.click((await row()).getByRole('button', { name: 'Approve' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/changed by someone else/);
    expect(await screen.findByText('No one is waiting.')).toBeTruthy();
  });

  it('lets support look but not decide', async () => {
    abilities = ['notes.own', 'admin.view'];
    open();
    const ada = await row();
    expect(ada.queryByRole('button')).toBeNull();
    expect(ada.queryByRole('combobox')).toBeNull();
  });
});
