// Test support for the notes API. The interfaces here are what the later tasks must
// provide: the app (T053) and its storage (T051).
import type { Note } from '@hs-ssom/shared';
import { vi } from 'vitest';
import type { AppOptions } from '../../src/lib/app.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics, type Metrics } from '../../src/lib/metrics.ts';

export interface NotesStore {
  /**
   * Saves a note, or returns the original one when the same key is repeated with the same
   * text. Throws AppError 409 "idempotency_key_reused" or 503 "retry_later".
   */
  create(userId: string, input: { idempotencyKey: string; text: string }): Promise<Note>;
  /** Newest first. "lastNoteId" is set only when more notes follow this page. */
  list(
    userId: string,
    page: { limit: number; afterNoteId?: string | undefined },
  ): Promise<{ notes: Note[]; lastNoteId?: string | undefined }>;
}

export type NotesAppOptions = AppOptions & { store: NotesStore; metrics: Metrics };

interface NotesAppModule {
  createNotesApp(options: NotesAppOptions): {
    request(path: string, init?: RequestInit): Response | Promise<Response>;
  };
}

export const SAMPLE_NOTE: Note = {
  id: '019a0000-0000-7000-8000-000000000001',
  text: 'buy milk',
  createdAt: '2026-11-30T12:00:00.000Z',
};

export function fakeStore(overrides: Partial<NotesStore> = {}) {
  return {
    create: vi.fn<NotesStore['create']>(
      overrides.create ?? (async (_userId, { text }) => ({ ...SAMPLE_NOTE, text })),
    ),
    list: vi.fn<NotesStore['list']>(overrides.list ?? (async () => ({ notes: [SAMPLE_NOTE] }))),
  };
}

/** Builds the app with captured log and metric lines. Signed in as "user-1" by default. */
export async function setupNotesApp(
  options: { store?: NotesStore; authenticate?: AppOptions['authenticate'] | null } = {},
) {
  // A variable keeps the typecheck passing until T053 creates the module.
  const modulePath = '../../src/routes/notes/app.ts';
  const { createNotesApp } = (await import(/* @vite-ignore */ modulePath)) as NotesAppModule;

  const store = options.store ?? fakeStore();
  const logLines: string[] = [];
  const metricLines: string[] = [];
  const authenticate =
    options.authenticate === null
      ? undefined
      : (options.authenticate ?? (() => ({ userId: 'user-1' })));

  const app = createNotesApp({
    ...(authenticate ? { authenticate } : {}),
    store,
    metrics: createMetrics({ environment: 'test', write: (line) => metricLines.push(line) }),
    loggerFor: (correlationId) =>
      createLogger({
        functionName: 'notes',
        correlationId,
        write: (line) => logLines.push(line),
      }),
  });

  return {
    app,
    store,
    logLines,
    logs: () => logLines.map((line) => JSON.parse(line) as Record<string, unknown>),
    /** The operations that reported a failure, in order. */
    failures: () =>
      metricLines
        .map((line) => JSON.parse(line) as Record<string, unknown>)
        .filter((line) => line.NoteOperationFailure === 1)
        .map((line) => line.Operation),
  };
}

export function postNote(
  body: unknown,
  options: { key?: string | null; contentType?: string | null; raw?: string } = {},
): RequestInit {
  const headers: Record<string, string> = {};
  const key = options.key === undefined ? crypto.randomUUID() : options.key;
  const contentType = options.contentType === undefined ? 'application/json' : options.contentType;
  if (key !== null) headers['idempotency-key'] = key;
  if (contentType !== null) headers['content-type'] = contentType;
  return { method: 'POST', headers, body: options.raw ?? JSON.stringify(body) };
}
