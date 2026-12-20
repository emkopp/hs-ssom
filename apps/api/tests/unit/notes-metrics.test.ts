// The add and list failure metrics feed the "note-add-failures" and "note-list-failures"
// alarms, which fire on any server failure (plan.md "Observability"). Requests refused
// because of what the client sent are not failures of the service.
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../src/lib/errors.ts';
import { fakeStore, postNote, setupNotesApp } from '../support/notes-app.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const broken = () => {
  throw new Error('database unavailable');
};

describe('add failure metric', () => {
  it('is reported once when saving fails', async () => {
    const t = await setupNotesApp({ store: fakeStore({ create: async () => broken() }) });
    expect((await t.app.request('/api/notes', postNote({ text: 'a' }))).status).toBe(500);
    expect(t.failures()).toEqual(['add']);
  });

  // 503 is a server failure too, although the browser retries it.
  it('is reported when the client is asked to retry', async () => {
    const store = fakeStore({
      create: async () => {
        throw new AppError(503, 'retry_later', 'Please try again.');
      },
    });
    const t = await setupNotesApp({ store });
    expect((await t.app.request('/api/notes', postNote({ text: 'a' }))).status).toBe(503);
    expect(t.failures()).toEqual(['add']);
  });

  it('is not reported for a saved note', async () => {
    const t = await setupNotesApp();
    expect((await t.app.request('/api/notes', postNote({ text: 'a' }))).status).toBe(201);
    expect(t.failures()).toEqual([]);
  });

  it.each([
    ['blank text', postNote({ text: ' ' }), 400],
    ['a body that is too large', postNote({ text: 'a'.repeat(9000) }), 413],
    ['another content type', postNote({ text: 'a' }, { contentType: 'text/plain' }), 415],
  ] as const)('is not reported for %s', async (_name, request, status) => {
    const t = await setupNotesApp();
    expect((await t.app.request('/api/notes', request)).status).toBe(status);
    expect(t.failures()).toEqual([]);
  });

  it('is not reported when a key is reused with other text', async () => {
    const store = fakeStore({
      create: async () => {
        throw new AppError(409, 'idempotency_key_reused', 'That key was already used.');
      },
    });
    const t = await setupNotesApp({ store });
    expect((await t.app.request('/api/notes', postNote({ text: 'a' }))).status).toBe(409);
    expect(t.failures()).toEqual([]);
  });
});

describe('list failure metric', () => {
  it('is reported once when listing fails', async () => {
    const t = await setupNotesApp({ store: fakeStore({ list: async () => broken() }) });
    expect((await t.app.request('/api/notes')).status).toBe(500);
    expect(t.failures()).toEqual(['list']);
  });

  it('is reported when a stored note does not match the response shape', async () => {
    const store = fakeStore({
      list: async () => ({ notes: [{ id: 'broken', text: 'a', createdAt: 'yesterday' }] }),
    });
    const t = await setupNotesApp({ store });
    expect((await t.app.request('/api/notes')).status).toBe(500);
    expect(t.failures()).toEqual(['list']);
  });

  it('is not reported for a successful list or a bad request', async () => {
    const t = await setupNotesApp();
    expect((await t.app.request('/api/notes')).status).toBe(200);
    expect((await t.app.request('/api/notes?limit=0')).status).toBe(400);
    expect((await t.app.request('/api/notes?cursor=not-a-cursor!')).status).toBe(400);
    expect(t.failures()).toEqual([]);
  });
});

describe('requests without an identity', () => {
  it('report no failure', async () => {
    const t = await setupNotesApp({ authenticate: null });
    expect((await t.app.request('/api/notes')).status).toBe(401);
    expect((await t.app.request('/api/notes', postNote({ text: 'a' }))).status).toBe(401);
    expect(t.failures()).toEqual([]);
  });
});
