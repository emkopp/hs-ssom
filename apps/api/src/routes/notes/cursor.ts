// The page cursor: where the next page of notes starts. It holds only the last note's ID.
// The full database key is rebuilt with the caller's own user ID, so a changed cursor
// cannot reach anyone else's notes. "Opaque" encoding tells clients not to build their own.
import { noteSchema } from '@hs-ssom/shared';
import { AppError } from '../../lib/errors.ts';

export function encodeCursor(noteId: string): string {
  return Buffer.from(noteId).toString('base64url');
}

export function decodeCursor(cursor: string): string {
  const noteId = Buffer.from(cursor, 'base64url').toString();
  // Decoding skips characters it does not know, so encoding again must give the same text.
  if (!noteSchema.shape.id.safeParse(noteId).success || encodeCursor(noteId) !== cursor) {
    throw new AppError(400, 'invalid_request', 'The page cursor is not valid.');
  }
  return noteId;
}
