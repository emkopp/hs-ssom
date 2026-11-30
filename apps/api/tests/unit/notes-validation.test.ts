// Note text rules (data-model.md "Note.text") and the page cursor.
import {
  createNoteSchema,
  idempotencyKeySchema,
  listNotesQuerySchema,
  noteSchema,
  NOTE_TEXT_MAX_LENGTH,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';

const accepts = (text: unknown) => createNoteSchema.safeParse({ text }).success;
const parsedText = (text: string) => createNoteSchema.parse({ text }).text;

describe('note text', () => {
  it('has a limit of 500 characters', () => {
    expect(NOTE_TEXT_MAX_LENGTH).toBe(500);
  });

  it('removes leading and trailing whitespace but keeps inner whitespace', () => {
    expect(parsedText('  \t two  words\nnext line \n ')).toBe('two  words\nnext line');
  });

  it.each(['', ' ', ' \n\t ', ' 　'])('refuses empty or blank text %j', (text) => {
    expect(accepts(text)).toBe(false);
  });

  it('accepts 1 and 500 characters and refuses 501', () => {
    expect(accepts('a')).toBe(true);
    expect(accepts('a'.repeat(500))).toBe(true);
    expect(accepts('a'.repeat(501))).toBe(false);
  });

  it('checks the length after trimming', () => {
    expect(accepts(`   ${'a'.repeat(500)}   `)).toBe(true);
  });

  it('counts a simple emoji as 1, although JavaScript stores it as 2 units', () => {
    const faces = '\u{1F600}'.repeat(500);
    expect(faces).toHaveLength(1000);
    expect(accepts(faces)).toBe(true);
    expect(accepts(`${faces}\u{1F600}`)).toBe(false);
  });

  it('counts each part of a combined emoji', () => {
    // A family emoji: three people joined by two invisible joiners, 5 code points.
    const family = '\u{1F468}‍\u{1F469}‍\u{1F467}';
    expect(accepts(family.repeat(100))).toBe(true);
    expect(accepts(`${family.repeat(100)}a`)).toBe(false);
  });

  it('returns emoji, non-Latin text, and markup unchanged', () => {
    const text = 'héllo 日本語 \u{1F600} <script>alert(1)</script>';
    expect(parsedText(text)).toBe(text);
  });

  // Half of an emoji is not valid Unicode and could not be stored unchanged.
  it.each(['\ud83d', 'a\ude00b'])('refuses an unpaired surrogate %j', (text) => {
    expect(accepts(text)).toBe(false);
  });

  it.each([undefined, null, 1, true, ['a'], { a: 'b' }])(
    'refuses the non-text value %j',
    (text) => {
      expect(accepts(text)).toBe(false);
    },
  );

  it('refuses unknown fields, such as an owner chosen by the client', () => {
    expect(createNoteSchema.safeParse({ text: 'a', userId: 'someone-else' }).success).toBe(false);
  });
});

describe('note', () => {
  const note = {
    id: '019a0000-0000-7000-8000-000000000001',
    text: 'a',
    createdAt: '2026-11-30T12:00:00.000Z',
  };

  it('accepts a UUIDv7 ID and a UTC time', () => {
    expect(noteSchema.parse(note)).toEqual(note);
  });

  it.each([
    ['an ID that is not a UUIDv7', { id: '7f1b9c1e-2d3a-4b5c-8d9e-0a1b2c3d4e5f' }],
    ['a time with an offset', { createdAt: '2026-11-30T12:00:00+01:00' }],
    ['a time without a zone', { createdAt: '2026-11-30T12:00:00' }],
    ['an extra field', { userId: 'user-1' }],
  ])('refuses %s', (_name, change) => {
    expect(noteSchema.safeParse({ ...note, ...change }).success).toBe(false);
  });
});

describe('list parameters', () => {
  it('defaults to 100 per page', () => {
    expect(listNotesQuerySchema.parse({})).toEqual({ limit: 100 });
  });

  it('reads the limit from query text', () => {
    expect(listNotesQuerySchema.parse({ limit: '25' }).limit).toBe(25);
  });

  it.each(['0', '101', '-1', '1.5', '1e1', '', ' 5', 'ten'])('refuses the limit %j', (limit) => {
    expect(listNotesQuerySchema.safeParse({ limit }).success).toBe(false);
  });

  it('refuses a cursor over 200 characters', () => {
    expect(listNotesQuerySchema.safeParse({ cursor: 'a'.repeat(201) }).success).toBe(false);
  });
});

describe('idempotency key', () => {
  it('accepts a UUID', () => {
    expect(idempotencyKeySchema.safeParse(crypto.randomUUID()).success).toBe(true);
  });

  it.each([undefined, '', 'abc', 'IDEM#1'])('refuses %j', (key) => {
    expect(idempotencyKeySchema.safeParse(key).success).toBe(false);
  });
});

describe('page cursor', () => {
  // Created by T053. The path is held in a variable so the typecheck passes until then.
  interface CursorModule {
    encodeCursor(noteId: string): string;
    decodeCursor(cursor: string): string;
  }
  const modulePath = '../../src/routes/notes/cursor.ts';
  const load = async () => (await import(/* @vite-ignore */ modulePath)) as CursorModule;

  const noteId = '019a0000-0000-7000-8000-000000000001';

  const refusal = (decode: () => unknown): unknown => {
    try {
      decode();
    } catch (error) {
      return error;
    }
    return 'accepted';
  };

  it('gives back the note ID it was made from', async () => {
    const { encodeCursor, decodeCursor } = await load();
    expect(decodeCursor(encodeCursor(noteId))).toBe(noteId);
  });

  it('is short and safe to put in an address', async () => {
    const { encodeCursor } = await load();
    expect(encodeCursor(noteId)).toMatch(/^[A-Za-z0-9_-]{1,200}$/);
  });

  it.each([
    '',
    'not a cursor!',
    'abc',
    'NOTE#019a0000-0000-7000-8000-000000000001',
    'eyJ1c2VySWQiOiJzb21lb25lLWVsc2UifQ',
    'a'.repeat(201),
  ])('refuses the malformed cursor %j with 400', async (cursor) => {
    const { decodeCursor } = await load();
    expect(refusal(() => decodeCursor(cursor))).toMatchObject({
      status: 400,
      code: 'invalid_request',
    });
  });

  it('refuses a damaged cursor, or one that does not hold a note ID', async () => {
    const { encodeCursor, decodeCursor } = await load();
    const cursor = encodeCursor(noteId);
    for (const damaged of [`${cursor}AAAA`, cursor.slice(4), encodeCursor('not-a-note-id')]) {
      expect(refusal(() => decodeCursor(damaged))).toMatchObject({ status: 400 });
    }
  });
});
