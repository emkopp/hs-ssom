// Contract tests: the notes API and the shared schemas agree with
// docs/specs/001-walking-skeleton/contracts/api.openapi.yaml. Delete arrives with User Story 3.
import {
  createNoteSchema,
  CURSOR_MAX_LENGTH,
  errorBodySchema,
  errorCodeSchema,
  listNotesQuerySchema,
  NOTE_BODY_MAX_BYTES,
  noteListSchema,
  noteSchema,
  NOTES_PAGE_SIZE,
} from '@hs-ssom/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { AppError } from '../../src/lib/errors.ts';
import { fakeStore, postNote, SAMPLE_NOTE, setupNotesApp } from '../support/notes-app.ts';

// The site hides notes (spec 011). These tests show that they would work.
vi.mock('../../../../packages/shared/src/notes-shown.ts', () => ({ NOTES_SHOWN: true }));

interface ObjectSchema {
  additionalProperties: boolean;
  required: string[];
  properties: Record<string, { enum?: string[]; properties?: ObjectSchema['properties'] }>;
}

interface Operation {
  parameters?: { name: string; in: string; schema: Record<string, unknown> }[];
  requestBody?: { description: string };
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
) as {
  paths: { '/api/notes': { get: Operation; post: Operation } };
  components: { schemas: Record<'CreateNote' | 'Note' | 'NoteList' | 'Error', ObjectSchema> };
};
const { get, post } = contract.paths['/api/notes'];
const { schemas } = contract.components;

describe('shared schemas agree with the OpenAPI file', () => {
  it.each([
    ['CreateNote', createNoteSchema],
    ['Note', noteSchema],
    ['NoteList', noteListSchema],
    ['Error', errorBodySchema],
  ] as const)('%s has the same fields, all required, and no others', (name, schema) => {
    const fields = Object.keys(schema.shape).sort();
    expect(Object.keys(schemas[name].properties).sort()).toEqual(fields);
    expect([...schemas[name].required].sort()).toEqual(fields);
    expect(schemas[name].additionalProperties).toBe(false);
  });

  it('has the same error codes', () => {
    expect(schemas.Error.properties.error?.properties?.code?.enum).toEqual(errorCodeSchema.options);
  });

  it('has the same list limits', () => {
    const parameter = (name: string) => get.parameters?.find((p) => p.name === name)?.schema;
    expect(parameter('limit')).toMatchObject({
      minimum: 1,
      maximum: NOTES_PAGE_SIZE,
      default: NOTES_PAGE_SIZE,
    });
    expect(listNotesQuerySchema.parse({}).limit).toBe(NOTES_PAGE_SIZE);
    expect(parameter('cursor')).toMatchObject({ maxLength: CURSOR_MAX_LENGTH });
  });

  it('has the same body size limit', () => {
    expect(post.requestBody?.description).toBe(`At most ${NOTE_BODY_MAX_BYTES / 1024} KB`);
  });
});

/** Checks the status is in the OpenAPI file, then returns the parsed body. */
async function bodyOf(response: Response, operation: Operation, status: number) {
  expect(response.status).toBe(status);
  expect(Object.keys(operation.responses)).toContain(String(status));
  expect(response.headers.get('x-correlation-id')).toBeTruthy();
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('content-type')).toContain('application/json');
  return (await response.json()) as unknown;
}

async function errorOf(response: Response, operation: Operation, status: number) {
  const body = errorBodySchema.parse(await bodyOf(response, operation, status));
  expect(body.correlationId).toBe(response.headers.get('x-correlation-id'));
  return body.error;
}

describe('GET /api/notes', () => {
  it('returns one page with a null cursor when nothing follows', async () => {
    const t = await setupNotesApp();
    const response = await t.app.request('/api/notes');
    expect(noteListSchema.parse(await bodyOf(response, get, 200))).toEqual({
      notes: [SAMPLE_NOTE],
      nextCursor: null,
    });
    expect(t.store.list).toHaveBeenCalledWith('user-1', {
      limit: NOTES_PAGE_SIZE,
      afterNoteId: undefined,
    });
  });

  it('returns a cursor that leads to the next page', async () => {
    const store = fakeStore({
      list: async () => ({ notes: [SAMPLE_NOTE], lastNoteId: SAMPLE_NOTE.id }),
    });
    const t = await setupNotesApp({ store });
    const first = noteListSchema.parse(
      await bodyOf(await t.app.request('/api/notes?limit=1'), get, 200),
    );
    expect(first.nextCursor).toBeTruthy();

    await t.app.request(`/api/notes?limit=1&cursor=${first.nextCursor}`);
    expect(store.list).toHaveBeenLastCalledWith('user-1', {
      limit: 1,
      afterNoteId: SAMPLE_NOTE.id,
    });
  });

  it('takes the owner from the verified identity only', async () => {
    const store = fakeStore();
    const t = await setupNotesApp({ store });
    await t.app.request('/api/notes?userId=attacker', { headers: { 'x-user-id': 'attacker' } });
    expect(store.list.mock.calls[0]?.[0]).toBe('user-1');
  });

  it.each(['limit=0', 'limit=101', 'limit=abc', 'cursor=nonsense!', `cursor=${'a'.repeat(201)}`])(
    'refuses %s with 400',
    async (query) => {
      const t = await setupNotesApp();
      const error = await errorOf(await t.app.request(`/api/notes?${query}`), get, 400);
      expect(error.code).toBe('invalid_request');
      expect(t.store.list).not.toHaveBeenCalled();
    },
  );

  it('hides an unexpected failure behind a 500', async () => {
    const store = fakeStore({
      list: async () => {
        throw new Error('table secret-table is missing');
      },
    });
    const t = await setupNotesApp({ store });
    const error = await errorOf(await t.app.request('/api/notes'), get, 500);
    expect(error.code).toBe('internal_error');
    expect(error.message).not.toContain('secret-table');
  });
});

describe('POST /api/notes', () => {
  it('creates a note from the trimmed text, for the signed-in user', async () => {
    const t = await setupNotesApp();
    const key = crypto.randomUUID();
    const response = await t.app.request('/api/notes', postNote({ text: '  hello  ' }, { key }));
    expect(noteSchema.parse(await bodyOf(response, post, 201))).toEqual({
      ...SAMPLE_NOTE,
      text: 'hello',
    });
    expect(t.store.create).toHaveBeenCalledWith('user-1', { idempotencyKey: key, text: 'hello' });
  });

  it('accepts a content type that names a character set', async () => {
    const t = await setupNotesApp();
    const request = postNote({ text: 'a' }, { contentType: 'application/json; charset=utf-8' });
    expect((await t.app.request('/api/notes', request)).status).toBe(201);
  });

  it.each([
    ['blank text', postNote({ text: '   ' })],
    ['text that is too long', postNote({ text: 'a'.repeat(501) })],
    ['a missing field', postNote({})],
    ['an unknown field', postNote({ text: 'a', userId: 'attacker' })],
    ['text that is not a string', postNote({ text: 5 })],
    ['a body that is not an object', postNote(['a'])],
    ['broken JSON', postNote(null, { raw: '{"text":' })],
    ['an empty body', postNote(null, { raw: '' })],
    ['a missing idempotency key', postNote({ text: 'a' }, { key: null })],
    ['a key that is not a UUID', postNote({ text: 'a' }, { key: 'abc' })],
  ])('refuses %s with 400', async (_name, request) => {
    const t = await setupNotesApp();
    const error = await errorOf(await t.app.request('/api/notes', request), post, 400);
    expect(error.code).toBe('invalid_request');
    expect(t.store.create).not.toHaveBeenCalled();
  });

  it('refuses a body over 8 KB with 413', async () => {
    const t = await setupNotesApp();
    // Padding with spaces: the text would be short enough after trimming.
    const request = postNote({ text: `a${' '.repeat(NOTE_BODY_MAX_BYTES)}` });
    const error = await errorOf(await t.app.request('/api/notes', request), post, 413);
    expect(error.code).toBe('payload_too_large');
    expect(t.store.create).not.toHaveBeenCalled();
  });

  it('accepts 500 emoji, the largest valid text', async () => {
    const t = await setupNotesApp();
    const request = postNote({ text: '\u{1F600}'.repeat(500) });
    expect((await t.app.request('/api/notes', request)).status).toBe(201);
  });

  it.each(['text/plain', 'application/x-www-form-urlencoded', null])(
    'refuses the content type %s with 415',
    async (contentType) => {
      const t = await setupNotesApp();
      const request = postNote({ text: 'a' }, { contentType });
      const error = await errorOf(await t.app.request('/api/notes', request), post, 415);
      expect(error.code).toBe('unsupported_media_type');
      expect(t.store.create).not.toHaveBeenCalled();
    },
  );

  it.each([
    [409, 'idempotency_key_reused'],
    [503, 'retry_later'],
  ] as const)('passes on %i %s from storage', async (status, code) => {
    const store = fakeStore({
      create: async () => {
        throw new AppError(status, code, 'A public message.');
      },
    });
    const t = await setupNotesApp({ store });
    const response = await t.app.request('/api/notes', postNote({ text: 'a' }));
    expect(await errorOf(response, post, status)).toEqual({ code, message: 'A public message.' });
  });

  it('hides an unexpected failure behind a 500', async () => {
    const store = fakeStore({
      create: async () => {
        throw new Error('table secret-table is missing');
      },
    });
    const t = await setupNotesApp({ store });
    const response = await t.app.request('/api/notes', postNote({ text: 'a' }));
    expect((await errorOf(response, post, 500)).code).toBe('internal_error');
  });
});

describe('identity and logs', () => {
  it('refuses a request without a verified identity with 401', async () => {
    const t = await setupNotesApp({ authenticate: null });
    for (const response of [
      await t.app.request('/api/notes'),
      await t.app.request('/api/notes', postNote({ text: 'a' })),
    ]) {
      expect(response.status).toBe(401);
    }
    expect(t.store.list).not.toHaveBeenCalled();
    expect(t.store.create).not.toHaveBeenCalled();
  });

  it('logs the database time but never note text or the idempotency key', async () => {
    const t = await setupNotesApp();
    const key = crypto.randomUUID();
    await t.app.request('/api/notes', postNote({ text: 'private words' }, { key }));
    await t.app.request('/api/notes');
    const timed = t.logs().filter((entry) => typeof entry.dbDurationMs === 'number');
    expect(timed).toHaveLength(2);
    for (const secret of ['private words', SAMPLE_NOTE.text, key]) {
      expect(t.logLines.join('')).not.toContain(secret);
    }
  });
});

describe('without the ability to keep notes', () => {
  const noRecord = { get: async () => undefined, session: async () => undefined };

  it.each([
    ['listing', get, {}],
    ['adding', post, postNote({ text: 'hello' })],
  ] as const)('answers 403 to %s, and touches no note', async (_name, operation, init) => {
    const t = await setupNotesApp({ people: noRecord });
    const response = await t.app.request('/api/notes', init);
    expect((await errorOf(response, operation, 403)).code).toBe('forbidden');
    expect(t.store.list).not.toHaveBeenCalled();
    expect(t.store.create).not.toHaveBeenCalled();
    expect(t.failures()).toEqual([]);
  });

  it('counts a check that cannot be made as a note failure', async () => {
    const t = await setupNotesApp({
      people: {
        session: async () => undefined,
        get: async () => {
          throw new Error('down');
        },
      },
    });
    expect((await t.app.request('/api/notes')).status).toBe(503);
    expect(t.failures()).toEqual(['list']);
  });
});
