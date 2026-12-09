// Test support for the notes API. The app interface here is what T053 must provide.
import type { Note } from '@hs-ssom/shared';
import { vi } from 'vitest';
import type { NotesStore } from '../../src/data/notes.ts';
import type { Person } from '../../src/data/people.ts';
import type { PeopleLookup } from '../../src/lib/access.ts';
import type { AppOptions } from '../../src/lib/app.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics, type Metrics } from '../../src/lib/metrics.ts';

export type { NotesStore };

export type NotesAppOptions = AppOptions & {
  store: NotesStore;
  people: PeopleLookup;
  metrics: Metrics;
};

/** Every caller is an approved guest, unless a test says otherwise. */
export const approvedGuest: PeopleLookup = {
  session: async () => undefined,
  get: async (userId): Promise<Person> => ({
    userId,
    email: 'someone@example.com',
    status: 'approved',
    roles: ['guest'],
    placements: [],
    createdAt: '2026-11-30T12:00:00.000Z',
    version: 1,
  }),
};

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
    delete: vi.fn<NotesStore['delete']>(overrides.delete ?? (async () => {})),
  };
}

/** Builds the app with captured log and metric lines. Signed in as "user-1" by default. */
export async function setupNotesApp(
  options: {
    store?: NotesStore;
    people?: PeopleLookup;
    authenticate?: AppOptions['authenticate'] | null;
  } = {},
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
    people: options.people ?? approvedGuest,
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
