// Contract tests for deleting a class or year level
// (docs/specs/013-class-cleanup/contracts/api.md). Who may do it is in access-matrix.test.ts too.
import { deleteResultSchema, errorBodySchema, materialSchema } from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { DeleteStore } from '../../src/data/class-delete.ts';
import type { PeopleStore, Person } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createClassDeleteApp } from '../../src/routes/class-delete/app.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const ID = '019a0000-0000-4000-8000-00000000000c';
const STATE = '0123456789abcdef0123456789abcdef';
const SECRETS = /Going|caller@example\.com|Sam|syllabus/;

function setup() {
  const caller: Person = {
    userId: CALLER,
    email: 'caller@example.com',
    name: 'Sam',
    status: 'approved',
    roles: ['administrator'],
    placements: [],
    createdAt: '2026-12-08T12:00:00.000Z',
    version: 1,
  };
  const store = {
    material: vi.fn<DeleteStore['material']>(async () => ({
      people: 0,
      weeks: 2,
      texts: 1,
      files: 3,
      state: STATE,
      deleting: false,
    })),
    remove: vi.fn<DeleteStore['remove']>(async () => true),
  };
  const lines: string[] = [];
  const failures: string[] = [];
  const app = createClassDeleteApp({
    authenticate: () => ({ userId: CALLER }),
    store,
    people: {
      get: vi.fn<PeopleStore['get']>(async () => caller),
      session: vi.fn<PeopleStore['session']>(),
    },
    metrics: createMetrics({ environment: 'test', write: (line) => void failures.push(line) }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => void lines.push(line) }),
  });
  return { app, store, lines, failures };
}

const remove = (key: string | null = crypto.randomUUID()) => ({
  method: 'DELETE',
  headers: key === null ? {} : { 'idempotency-key': key },
});
const results = (lines: string[]) =>
  lines
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter(({ event }) => event === 'entry.delete');

describe.each([
  ['classes', 'class'],
  ['years', 'year'],
  ['offerings', 'offering'],
] as const)('/api/admin/%s', (list, kind) => {
  const path = `/api/admin/${list}/${ID}`;

  it('says what a delete would lose', async () => {
    const t = setup();
    const response = await t.app.request(`${path}/material`);
    expect(response.status).toBe(200);
    expect(materialSchema.parse(await response.json())).toMatchObject({ weeks: 2, state: STATE });
    expect(t.store.material).toHaveBeenCalledExactlyOnceWith(kind, ID);
    expect(results(t.lines)).toEqual([]);
  });

  it.each([true, false])('deletes, and says whether it is done: %s', async (done) => {
    const t = setup();
    t.store.remove.mockResolvedValue(done);
    const key = crypto.randomUUID();
    const response = await t.app.request(`${path}?state=${STATE}`, remove(key));
    expect(response.status).toBe(200);
    expect(deleteResultSchema.parse(await response.json())).toEqual({ done });
    expect(t.store.remove).toHaveBeenCalledExactlyOnceWith({
      kind,
      id: ID,
      state: STATE,
      actorId: CALLER,
      requestKey: key,
    });
    expect(results(t.lines)).toMatchObject([
      { operation: kind, entryId: ID, outcome: done ? 'deleted' : 'not_finished' },
    ]);
  });

  it.each([
    [404, 'not_found'],
    [409, 'not_retired'],
    [409, 'people_placed'],
    [409, 'conflict'],
    [409, 'in_use'],
    [409, 'not_closed'],
    [409, 'people_attached'],
  ] as const)('passes on the refusal %i %s, which is no failure', async (status, code) => {
    const t = setup();
    t.store.remove.mockRejectedValue(new AppError(status, code, '3 people are placed here.'));
    const response = await t.app.request(`${path}?state=${STATE}`, remove());
    expect(response.status).toBe(status);
    expect(errorBodySchema.parse(await response.json()).error.code).toBe(code);
    expect(results(t.lines)).toMatchObject([{ operation: kind, entryId: ID, outcome: code }]);
    expect(t.failures).toEqual([]);
  });

  it('counts a failure, and says nothing about it', async () => {
    const t = setup();
    t.store.remove.mockRejectedValue(new Error('Going, the syllabus of Sam'));
    t.store.material.mockRejectedValue(new Error('Going, the syllabus of Sam'));
    for (const response of [
      await t.app.request(`${path}?state=${STATE}`, remove()),
      await t.app.request(`${path}/material`),
    ]) {
      expect(response.status).toBe(500);
      expect(await response.text()).not.toMatch(SECRETS);
    }
    expect(t.failures).toHaveLength(2);
    expect(t.failures.join()).toContain('PeopleOperationFailure');
    expect(t.lines.join()).not.toMatch(SECRETS);
    expect(results(t.lines)).toMatchObject([{ outcome: 'failed' }]);
  });

  it.each([
    ['no state', path, remove()],
    ['a made-up state', `${path}?state=x`, remove()],
    ['anything else in the address', `${path}?state=${STATE}&force=true`, remove()],
    ['no request key', `${path}?state=${STATE}`, remove(null)],
    ['a made-up request key', `${path}?state=${STATE}`, remove('x')],
    ['a made-up ID', `/api/admin/${list}/abc?state=${STATE}`, remove()],
    ['a made-up ID to look at', `/api/admin/${list}/abc/material`, {}],
  ])('refuses %s with 400', async (_what, address, init) => {
    const t = setup();
    expect((await t.app.request(address, init)).status).toBe(400);
    expect(t.store.remove).not.toHaveBeenCalled();
    expect(t.store.material).not.toHaveBeenCalled();
  });
});

it('deletes nothing but classes and year levels', async () => {
  const t = setup();
  expect((await t.app.request(`/api/admin/people/${ID}?state=${STATE}`, remove())).status).toBe(
    404,
  );
  expect(t.store.remove).not.toHaveBeenCalled();
});
