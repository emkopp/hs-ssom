// Calls about the caller's account and the approval queue
// (specs/004-roles-and-admin/contracts/api.md).
import {
  classListSchema,
  classSchema,
  decisionResultSchema,
  memberListSchema,
  meSchema,
  personDetailSchema,
  queueSchema,
  yearListSchema,
  yearSchema,
  type Decision,
  type ListEntry,
  type ListKind,
  type Placement,
  type Me,
  type MemberList,
  type PersonDetail,
  type Queue,
  type Role,
  type Status,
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

export type MemberFilter =
  { email: string } | { status: Status; role?: Role; classId?: string; yearId?: string };

export function getMembers(
  auth: NotesAuth,
  filter: MemberFilter,
  cursor: string | null,
): Promise<MemberList> {
  const query = new URLSearchParams({ ...filter, ...(cursor === null ? {} : { cursor }) });
  return request(auth, `/api/admin/people?${query}`, memberListSchema);
}

export function getPerson(auth: NotesAuth, userId: string): Promise<PersonDetail> {
  return request(auth, `/api/admin/people/${encodeURIComponent(userId)}`, personDetailSchema);
}

export type PersonChange =
  | { to: 'decision'; body: Decision }
  | { to: 'roles'; body: { version: number; roles: Role[] } }
  | { to: 'status'; body: { version: number; status: 'approved' | 'suspended' } }
  | { to: 'placements'; body: { version: number; placements: Placement[] } };

export function changePerson(
  auth: NotesAuth,
  userId: string,
  { to, body }: PersonChange,
  idempotencyKey: string,
) {
  return request(
    auth,
    `/api/admin/people/${encodeURIComponent(userId)}/${to}`,
    decisionResultSchema,
    change(to === 'decision' ? 'POST' : 'PUT', body, idempotencyKey),
  );
}

const LIST_PATHS = { class: '/api/admin/classes', year: '/api/admin/years' } as const;

export async function getEntries(auth: NotesAuth, kind: ListKind): Promise<ListEntry[]> {
  const schema = kind === 'class' ? classListSchema : yearListSchema;
  return (await request(auth, LIST_PATHS[kind], schema)).items;
}

export function saveEntry(
  auth: NotesAuth,
  kind: ListKind,
  { id, ...entry }: ListEntry,
  idempotencyKey: string,
): Promise<ListEntry> {
  return request(
    auth,
    `${LIST_PATHS[kind]}/${encodeURIComponent(id)}`,
    kind === 'class' ? classSchema : yearSchema,
    change('PUT', entry, idempotencyKey),
  );
}
