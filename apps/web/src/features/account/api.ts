// Calls about the caller's account and the approval queue
// (specs/004-roles-and-admin/contracts/api.md).
import {
  decisionResultSchema,
  meSchema,
  queueSchema,
  type Decision,
  type Me,
  type Queue,
} from '@hs-ssom/shared';
import { request, type NotesAuth } from '../notes/api.ts';

export function getMe(auth: NotesAuth): Promise<Me> {
  return request(auth, '/api/me', meSchema);
}

const change = (method: 'PUT' | 'POST', body: unknown, idempotencyKey: string) => ({
  method,
  headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
  body: JSON.stringify(body),
});

export function setName(auth: NotesAuth, name: string, idempotencyKey: string): Promise<Me> {
  return request(auth, '/api/me/name', meSchema, change('PUT', { name }, idempotencyKey));
}

export function getQueue(auth: NotesAuth, cursor: string | null): Promise<Queue> {
  const query = cursor === null ? '' : `?${new URLSearchParams({ cursor })}`;
  return request(auth, `/api/admin/queue${query}`, queueSchema);
}

export function decide(
  auth: NotesAuth,
  userId: string,
  decision: Decision,
  idempotencyKey: string,
) {
  return request(
    auth,
    `/api/admin/people/${encodeURIComponent(userId)}/decision`,
    decisionResultSchema,
    change('POST', decision, idempotencyKey),
  );
}
