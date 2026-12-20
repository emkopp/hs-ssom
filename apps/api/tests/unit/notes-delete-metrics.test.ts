// The delete failure metric feeds the "note-delete-failures" alarm, which fires on any
// server failure (plan.md "Observability").
import { describe, expect, it, vi } from 'vitest';
import { fakeStore, SAMPLE_NOTE, setupNotesApp } from '../support/notes-app.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

const remove = { method: 'DELETE' };

describe('delete failure metric', () => {
  it('is reported once when deleting fails', async () => {
    const store = fakeStore({
      delete: async () => {
        throw new Error('database unavailable');
      },
    });
    const t = await setupNotesApp({ store });
    expect((await t.app.request(`/api/notes/${SAMPLE_NOTE.id}`, remove)).status).toBe(500);
    expect(t.failures()).toEqual(['delete']);
  });

  it.each([
    ['a deleted note', SAMPLE_NOTE.id, 204],
    ['an ID that is not valid', 'abc', 400],
  ])('is not reported for %s', async (_name, id, status) => {
    const t = await setupNotesApp();
    expect((await t.app.request(`/api/notes/${id}`, remove)).status).toBe(status);
    expect(t.failures()).toEqual([]);
  });
});
