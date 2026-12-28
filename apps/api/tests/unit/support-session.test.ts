// What a support session does to the caller's access
// (docs/specs/004-roles-and-admin/contracts/access.md, rules 2 and 3).
import { abilitiesOf, type Role, type Status } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { accessOf, requireAbility, supportTarget } from '../../src/lib/access.ts';
import { createApp } from '../../src/lib/app.ts';
import { createLogger } from '../../src/lib/logger.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const SUPPORT = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const person = (userId: string, roles: Role[], status: Status = 'approved'): Person => ({
  userId,
  email: `${userId}@example.com`,
  status,
  roles,
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
});
const until = '2026-12-08T12:30:00.000Z';

function people(session?: SupportSession, member = person(MEMBER, ['student'])) {
  const records = new Map([
    [SUPPORT, person(SUPPORT, ['support'])],
    [MEMBER, member],
  ]);
  return {
    get: vi.fn<PeopleStore['get']>(async (userId) => records.get(userId)),
    session: vi.fn<PeopleStore['session']>(async () => session),
  };
}

describe('who may be impersonated', () => {
  it.each<[Role[], Status, boolean]>([
    [['guest'], 'approved', true],
    [['teacher'], 'suspended', true],
    [['student'], 'waiting', false],
    [[], 'declined', false],
    [[], 'new', false],
    [['administrator'], 'approved', false],
    [['support'], 'approved', false],
    [['student', 'support'], 'suspended', false],
  ])('%j who is %s: %s', (roles, status, allowed) => {
    expect(supportTarget(person(MEMBER, roles, status))).toBe(allowed);
  });
});

describe('access during a session', () => {
  it('is the member’s', async () => {
    const access = await accessOf(people({ userId: MEMBER, expiresAt: until }), SUPPORT);
    expect(access.abilities).toEqual(abilitiesOf(person(MEMBER, ['student'])));
    expect(access.person?.userId).toBe(MEMBER);
    expect(access.session).toBeDefined();
  });

  it('is the role’s, in a role view', async () => {
    const access = await accessOf(people({ role: 'guest', expiresAt: until }), SUPPORT);
    // A support view of a guest has exactly a guest's abilities.
    expect(access.abilities).toEqual(['notes.own', 'fasttracks.view']);
    expect(access.person).toMatchObject({ userId: SUPPORT, roles: ['guest'], placements: [] });
  });

  it('lets a view of the administrator role see Architecture, and view no one', async () => {
    const access = await accessOf(people({ role: 'administrator', expiresAt: until }), SUPPORT);
    expect(access.abilities).toContain('architecture.view');
    expect(access.abilities).not.toContain('support.impersonate');
  });

  it.each([
    ['became an administrator', person(MEMBER, ['administrator'])],
    ['is suspended', person(MEMBER, ['student'], 'suspended')],
  ])('is nothing when the member %s', async (_, member) => {
    const access = await accessOf(people({ userId: MEMBER, expiresAt: until }, member), SUPPORT);
    expect(access.abilities).toEqual([]);
    expect(access.session).toBeDefined();
  });

  it('is the caller’s own with no session, including one that has expired', async () => {
    // The store answers with no session once its time has passed.
    const access = await accessOf(people(undefined), SUPPORT);
    expect(access.abilities).toContain('support.impersonate');
    expect(access.session).toBeUndefined();
  });

  it('is only looked up for support', async () => {
    const store = people({ role: 'administrator', expiresAt: until });
    const access = await accessOf(store, MEMBER);
    expect(store.session).not.toHaveBeenCalled();
    expect(access.abilities).not.toContain('admin.view');
  });
});

describe('requireAbility during a session', () => {
  async function ask(
    method: string,
    ability: 'notes.own' | 'admin.view' | 'admin.change',
    session?: SupportSession,
    store = people(session),
  ) {
    const handled = vi.fn();
    const app = createApp({
      authenticate: () => ({ userId: SUPPORT }),
      loggerFor: (correlationId) =>
        createLogger({ functionName: 'test', correlationId, write: () => {} }),
    });
    app.on(method, '/thing', requireAbility(store, ability), (c) => {
      handled();
      return c.body(null, 204);
    });
    const response = await app.request('/thing', { method });
    return { status: response.status, handled };
  }

  const asAdministrator: SupportSession = { role: 'administrator', expiresAt: until };

  it('lets the role look', async () => {
    expect((await ask('GET', 'admin.view', asAdministrator)).status).toBe(204);
  });

  it.each(['POST', 'PUT', 'DELETE'])('refuses %s, whatever the role allows', async (method) => {
    const t = await ask(method, 'admin.change', asAdministrator);
    expect(t.status).toBe(403);
    expect(t.handled).not.toHaveBeenCalled();
  });

  it.each(['GET', 'POST', 'DELETE'])('refuses %s of notes', async (method) => {
    const t = await ask(method, 'notes.own', { role: 'guest', expiresAt: until });
    expect(t.status).toBe(403);
    expect(t.handled).not.toHaveBeenCalled();
  });

  it('refuses when the session cannot be read', async () => {
    const store = people();
    store.session.mockRejectedValue(new Error('unavailable'));
    expect((await ask('GET', 'admin.view', undefined, store)).status).toBe(503);
  });
});
