// Starting and ending a support session (docs/specs/004-roles-and-admin/contracts/api.md).
import { supportSessionSchema, type SessionTarget } from '@hs-ssom/shared';
import { request, requestNothing, type NotesAuth } from '../notes/api.ts';

const PATH = '/api/support/session';

export function startSession(auth: NotesAuth, target: SessionTarget, idempotencyKey: string) {
  return request(auth, PATH, supportSessionSchema, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
    body: JSON.stringify(target),
  });
}

export function endSession(auth: NotesAuth) {
  return requestNothing(auth, PATH, { method: 'DELETE' });
}
