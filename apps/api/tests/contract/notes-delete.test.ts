// Contract: deleting a note agrees with docs/specs/001-walking-skeleton/contracts/api.openapi.yaml.
import { errorBodySchema, noteIdSchema } from '@hs-ssom/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { fakeStore, SAMPLE_NOTE, setupNotesApp } from '../support/notes-app.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

interface Operation {
  parameters: { name: string; in: string; required: boolean; schema: Record<string, unknown> }[];
  responses: Record<string, unknown>;
}

const contract = parse(
  readFileSync(
    new URL(
      '../../../../docs/specs/001-walking-skeleton/contracts/api.openapi.yaml',
      import.meta.url,
    ),
    'utf8',
  ),
) as { paths: { '/api/notes/{noteId}': { delete: Operation } } };
const operation = contract.paths['/api/notes/{noteId}'].delete;

const remove = (id: string) => [`/api/notes/${id}`, { method: 'DELETE' }] as const;

describe('DELETE /api/notes/{noteId}', () => {
  it('takes the note ID from the path', () => {
    expect(operation.parameters).toEqual([
      expect.objectContaining({ name: 'noteId', in: 'path', required: true }),
    ]);
    expect(noteIdSchema.safeParse(SAMPLE_NOTE.id).success).toBe(true);
  });

  it('answers 204 with no body, and deletes for the caller only', async () => {
    const t = await setupNotesApp();
    const response = await t.app.request(...remove(SAMPLE_NOTE.id));
    expect(response.status).toBe(204);
    expect(Object.keys(operation.responses)).toContain('204');
    expect(await response.text()).toBe('');
    expect(response.headers.get('x-correlation-id')).toBeTruthy();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(t.store.delete).toHaveBeenCalledExactlyOnceWith('user-1', SAMPLE_NOTE.id);
  });

  it.each([
    ['not an ID', 'abc'],
    ['another kind of UUID', '3f1c2b4a-9d8e-4f7a-8b6c-1a2b3c4d5e6f'],
    ['a stored key', `NOTE%23${SAMPLE_NOTE.id}`],
    ['an ID with more after it', `${SAMPLE_NOTE.id}x`],
  ])('refuses %s with 400, without touching storage', async (_name, id) => {
    const t = await setupNotesApp();
    const response = await t.app.request(...remove(id));
    expect(response.status).toBe(400);
    const body = errorBodySchema.parse(await response.json());
    expect(body.error.code).toBe('invalid_request');
    expect(t.store.delete).not.toHaveBeenCalled();
  });

  it('refuses a caller who is not signed in', async () => {
    const t = await setupNotesApp({ authenticate: null });
    expect((await t.app.request(...remove(SAMPLE_NOTE.id))).status).toBe(401);
    expect(t.store.delete).not.toHaveBeenCalled();
  });

  it('answers 500 without details when storage fails', async () => {
    const store = fakeStore({
      delete: async () => {
        throw new Error('database unavailable');
      },
    });
    const t = await setupNotesApp({ store });
    const response = await t.app.request(...remove(SAMPLE_NOTE.id));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('database');
  });

  it('logs the route, not the note ID', async () => {
    const t = await setupNotesApp();
    await t.app.request(...remove(SAMPLE_NOTE.id));
    expect(t.logs()).toContainEqual(expect.objectContaining({ route: '/api/notes/:noteId' }));
    expect(t.logLines.join()).not.toContain(SAMPLE_NOTE.id);
  });
});

describe('DELETE /api/notes/{noteId} without the ability', () => {
  it('answers 403 and deletes nothing', async () => {
    const t = await setupNotesApp({
      people: { get: async () => undefined, session: async () => undefined },
    });
    expect((await t.app.request(...remove(SAMPLE_NOTE.id))).status).toBe(403);
    expect(Object.keys(operation.responses)).toContain('403');
    expect(t.store.delete).not.toHaveBeenCalled();
  });
});
