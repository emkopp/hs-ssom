// The check every protected route makes (docs/specs/004-roles-and-admin/contracts/access.md).
// Anything unknown or failing refuses.
import { STATUSES, type Status } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Person } from '../../src/data/people.ts';
import { requireAbility } from '../../src/lib/access.ts';
import { createApp } from '../../src/lib/app.ts';
import { createLogger } from '../../src/lib/logger.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const person = (status: Status): Person => ({
  userId: 'user-1',
  email: 'someone@example.com',
  status,
  roles: ['guest'],
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
});

async function ask(get: () => Promise<Person | undefined>) {
  const lines: string[] = [];
  const handled = vi.fn();
  const getPerson = vi.fn(get);
  const app = createApp({
    authenticate: () => ({ userId: 'user-1' }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  });
  app.get(
    '/thing',
    requireAbility({ get: getPerson, session: async () => undefined }, 'notes.own'),
    (c) => {
      handled();
      return c.body(null, 204);
    },
  );
  const response = await app.request('/thing');
  return { response, handled, getPerson, lines };
}

const codeOf = async (response: Response) =>
  ((await response.json()) as { error: { code: string } }).error.code;

describe('requireAbility', () => {
  it('lets through a person whose role allows it', async () => {
    const t = await ask(async () => person('approved'));
    expect(t.response.status).toBe(204);
    expect(t.getPerson).toHaveBeenCalledExactlyOnceWith('user-1');
  });

  it.each(STATUSES.filter((status) => status !== 'approved'))(
    'refuses a person who is %s',
    async (status) => {
      const t = await ask(async () => person(status));
      expect(t.response.status).toBe(403);
      expect(await codeOf(t.response)).toBe('forbidden');
      expect(t.handled).not.toHaveBeenCalled();
    },
  );

  it('refuses an account with no record', async () => {
    const t = await ask(async () => undefined);
    expect(t.response.status).toBe(403);
    expect(t.handled).not.toHaveBeenCalled();
  });

  it('refuses, and asks for a retry, when the lookup fails', async () => {
    const t = await ask(async () => {
      throw new Error('someone@example.com could not be read');
    });
    expect(t.response.status).toBe(503);
    expect(await codeOf(t.response)).toBe('retry_later');
    expect(t.handled).not.toHaveBeenCalled();
    expect(t.lines.join('')).not.toContain('someone@example.com');
  });
});
