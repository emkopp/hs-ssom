// Contract tests for GET /api/me (docs/specs/004-roles-and-admin/contracts/api.md).
import { meSchema } from '@hs-ssom/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createMeApp } from '../../src/routes/me/app.ts';
import { noClasses } from '../support/offerings.ts';
import { noProfile } from '../support/profile.ts';

// Both states of the switch that hides notes (spec 011).
const notes = vi.hoisted(() => ({ shown: false }));
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({
  get NOTES_SHOWN() {
    return notes.shown;
  },
}));

const person: Person = {
  userId: 'user-1',
  email: 'someone@example.com',
  name: 'Ada',
  status: 'approved',
  roles: ['student'],
  placements: [{ classId: 'c1', yearId: 'y1' }],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 3,
};

function setup(
  get: (userId: string) => Promise<Person | undefined> = async () => person,
  signedIn = true,
) {
  const lines: string[] = [];
  const getPerson = vi.fn(get);
  const app = createMeApp({
    ...noClasses(),
    ...(signedIn ? { authenticate: () => ({ userId: 'user-1' }) } : {}),
    store: {
      get: getPerson,
      session: async () => undefined,
      completions: async () => [],
      entry: async (kind, id) => ({ id, name: `${kind} name`, retired: false }),
      setName: async () => {
        throw new Error('not used here');
      },
    },
    ...noProfile(),
    metrics: createMetrics({ environment: 'test', write: () => {} }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'people', correlationId, write: (line) => lines.push(line) }),
  });
  return { app, getPerson, lines };
}

afterEach(() => {
  notes.shown = false;
});

describe('GET /api/me', () => {
  it("answers with the caller's own status, roles, abilities, and placements", async () => {
    const t = setup();
    const response = await t.app.request('/api/me');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(meSchema.parse(await response.json())).toEqual({
      name: 'Ada',
      status: 'approved',
      roles: ['student'],
      abilities: ['fasttracks.view', 'placement.own', 'courses.view'],
      placements: [{ classId: 'c1', yearId: 'y1', className: 'class name', yearName: 'year name' }],
    });
    expect(t.getPerson).toHaveBeenCalledWith('user-1');
  });

  it('lists notes among the abilities once they are shown', async () => {
    notes.shown = true;
    const body = meSchema.parse(await (await setup().app.request('/api/me')).json());
    expect(body.abilities).toEqual([
      'notes.own',
      'fasttracks.view',
      'placement.own',
      'courses.view',
    ]);
  });

  it('never sends the address or logs the name', async () => {
    const t = setup();
    const body = await (await t.app.request('/api/me?userId=other')).text();
    expect(body).not.toContain('someone@example.com');
    expect(t.lines.join('')).not.toContain('Ada');
    expect(t.getPerson).toHaveBeenCalledWith('user-1');
  });

  it('gives no abilities to an account with no record', async () => {
    const response = await setup(async () => undefined).app.request('/api/me');
    expect(await response.json()).toEqual({
      name: null,
      status: 'none',
      roles: [],
      abilities: [],
      placements: [],
    });
  });

  it('gives no abilities while waiting', async () => {
    const t = setup(async () => ({ ...person, status: 'waiting' }));
    expect(await (await t.app.request('/api/me')).json()).toMatchObject({ abilities: [] });
  });

  it('answers 500, with no details, when the record cannot be read', async () => {
    const t = setup(async () => {
      throw new Error('table is gone');
    });
    const response = await t.app.request('/api/me');
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('table');
  });

  it('refuses a request that is not signed in, and reads nothing', async () => {
    const t = setup(undefined, false);
    expect((await t.app.request('/api/me')).status).toBe(401);
    expect(t.getPerson).not.toHaveBeenCalled();
  });
});
