// The notes routes: list, create, and delete.
// Contract: specs/001-walking-skeleton/contracts/api.openapi.yaml.
import {
  createNoteSchema,
  idempotencyKeySchema,
  listNotesQuerySchema,
  NOTE_BODY_MAX_BYTES,
  noteIdSchema,
  noteListSchema,
  noteSchema,
} from '@hs-ssom/shared';
import type { Context, MiddlewareHandler } from 'hono';
import type { z } from 'zod';
import type { NotesStore } from '../../data/notes.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { AppError } from '../../lib/errors.ts';
import type { Metrics, NoteOperation } from '../../lib/metrics.ts';
import { decodeCursor, encodeCursor } from './cursor.ts';

export type NotesAppOptions = AppOptions & { store: NotesStore; metrics: Metrics };

const invalid = () => new AppError(400, 'invalid_request', 'The request is not valid.');

async function readJson(c: Context<AppEnv>): Promise<unknown> {
  const mediaType = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new AppError(415, 'unsupported_media_type', 'Send the request as JSON.');
  }
  // Measured on the bytes received, not on a length the client claims.
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength > NOTE_BODY_MAX_BYTES) {
    throw new AppError(413, 'payload_too_large', 'The request is too large.');
  }
  try {
    // "fatal" refuses bytes that are not UTF-8, instead of quietly replacing them.
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw invalid();
  }
}

/**
 * Checks a response before it is sent. A mismatch is the service's fault, so it must not
 * become the 400 that a failed check of a request does.
 */
function checked<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new Error('A response did not match its schema.');
  return result.data;
}

export function createNotesApp(options: NotesAppOptions) {
  const { store, metrics } = options;
  const app = createApp(options);

  // The failure alarms count server failures only, not refused requests.
  const countFailures =
    (operation: NoteOperation): MiddlewareHandler<AppEnv> =>
    async (c, next) => {
      await next();
      if (c.res.status >= 500) metrics.noteOperationFailure(operation);
    };

  /** Runs a database call and logs how long it took, whether or not it worked. */
  async function timed<T>(
    c: Context<AppEnv>,
    operation: NoteOperation,
    work: () => Promise<T>,
  ): Promise<T> {
    const started = performance.now();
    try {
      return await work();
    } finally {
      c.get('logger').info('database.completed', {
        operation,
        dbDurationMs: Math.round(performance.now() - started),
      });
    }
  }

  app.get('/api/notes', countFailures('list'), async (c) => {
    const { limit, cursor } = listNotesQuerySchema.parse(c.req.query());
    const afterNoteId = cursor === undefined ? undefined : decodeCursor(cursor);
    const page = await timed(c, 'list', () => store.list(c.get('userId'), { limit, afterNoteId }));
    return c.json(
      checked(noteListSchema, {
        notes: page.notes,
        nextCursor: page.lastNoteId ? encodeCursor(page.lastNoteId) : null,
      }),
      200,
    );
  });

  app.post('/api/notes', countFailures('add'), async (c) => {
    const body = await readJson(c);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const { text } = createNoteSchema.parse(body);
    const note = await timed(c, 'add', () =>
      store.create(c.get('userId'), { idempotencyKey, text }),
    );
    return c.json(checked(noteSchema, note), 201);
  });

  // The same answer whether the note existed, was already deleted, or is someone else's,
  // so repeating a delete is safe and nothing is revealed.
  app.delete('/api/notes/:noteId', countFailures('delete'), async (c) => {
    const noteId = noteIdSchema.parse(c.req.param('noteId'));
    await timed(c, 'delete', () => store.delete(c.get('userId'), noteId));
    return c.body(null, 204);
  });

  return app;
}
