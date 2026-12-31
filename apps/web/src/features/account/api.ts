// Calls about the caller's account and the approval queue
// (docs/specs/004-roles-and-admin/contracts/api.md).
import {
  classListSchema,
  classSchema,
  completionsSchema,
  decisionResultSchema,
  deleteResultSchema,
  materialSchema,
  memberListSchema,
  linksAnswerSchema,
  linkTokenSchema,
  meSchema,
  ownLinksSchema,
  personDetailSchema,
  pictureSchema,
  queueSchema,
  signinSchema,
  yearListSchema,
  yearSchema,
  type Decision,
  type ListEntry,
  type ListKind,
  type LinkService,
  type SaveLinks,
  type Placement,
  type Me,
  type MemberList,
  type PersonDetail,
  type Queue,
  type Role,
  type Status,
} from '@hs-ssom/shared';
import { request, requestNothing, type NotesAuth } from '../notes/api.ts';

export function getMe(auth: NotesAuth): Promise<Me> {
  return request(auth, '/api/me', meSchema);
}

const change = (method: 'PUT' | 'POST' | 'DELETE', body: unknown, idempotencyKey: string) => ({
  method,
  headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
  body: JSON.stringify(body),
});

export const getCompletions = (auth: NotesAuth) =>
  request(auth, '/api/me/completions', completionsSchema);

// A person's own picture (docs/specs/023-account-and-navigation/contracts/pictures.md).

export const savePicture = (auth: NotesAuth, jpeg: string, idempotencyKey: string) =>
  request(auth, '/api/me/picture', pictureSchema, change('PUT', { jpeg }, idempotencyKey));

export const removePicture = (auth: NotesAuth, idempotencyKey: string) =>
  requestNothing(auth, '/api/me/picture', {
    method: 'DELETE',
    headers: { 'idempotency-key': idempotencyKey },
  });

// A person's own links (docs/specs/023-account-and-navigation/plan-parts-2-and-3.md).

export const getLinks = (auth: NotesAuth) => request(auth, '/api/me/links', linksAnswerSchema);

export const saveLinks = (auth: NotesAuth, body: SaveLinks, idempotencyKey: string) =>
  request(auth, '/api/me/links', ownLinksSchema, change('PUT', body, idempotencyKey));

export const setLinksPrivate = (auth: NotesAuth, value: boolean, idempotencyKey: string) =>
  request(
    auth,
    '/api/me/links/private',
    ownLinksSchema,
    change('PUT', { private: value }, idempotencyKey),
  );

export const removeOwnLink = (auth: NotesAuth, service: LinkService, idempotencyKey: string) =>
  requestNothing(auth, `/api/me/links/${service}`, {
    method: 'DELETE',
    headers: { 'idempotency-key': idempotencyKey },
  });

export function setName(auth: NotesAuth, name: string, idempotencyKey: string): Promise<Me> {
  return request(auth, '/api/me/name', meSchema, change('PUT', { name }, idempotencyKey));
}

const jsonPost = (body: unknown) => ({
  method: 'POST' as const,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

// Signing in with Amazon (docs/specs/006-amazon-sign-in/contracts/api.md).

export const getSignin = (auth: NotesAuth) => request(auth, '/api/me/signin', signinSchema);

export const sendSigninCode = (auth: NotesAuth) =>
  requestNothing(auth, '/api/me/signin/code', { method: 'POST' });

export const confirmSigninCode = (auth: NotesAuth, code: string) =>
  request(auth, '/api/me/signin/code/confirm', meSchema, jsonPost({ code }));

export const startLink = (auth: NotesAuth) =>
  request(auth, '/api/me/signin/link', linkTokenSchema, { method: 'POST' });

export const confirmLink = (auth: NotesAuth, linkToken: string) =>
  request(auth, '/api/me/signin/link/confirm', meSchema, jsonPost({ linkToken }));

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

export const removePersonPicture = (auth: NotesAuth, userId: string, idempotencyKey: string) =>
  requestNothing(auth, `/api/admin/people/${encodeURIComponent(userId)}/picture`, {
    method: 'DELETE',
    headers: { 'idempotency-key': idempotencyKey },
  });

export const removePersonLink = (
  auth: NotesAuth,
  userId: string,
  service: LinkService,
  idempotencyKey: string,
) =>
  requestNothing(auth, `/api/admin/people/${encodeURIComponent(userId)}/links/${service}`, {
    method: 'DELETE',
    headers: { 'idempotency-key': idempotencyKey },
  });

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

export interface NewCompletion {
  version: number;
  classId: string;
  yearId: string;
  date: string;
  semester?: string;
}

const completionsPath = (userId: string) =>
  `/api/admin/people/${encodeURIComponent(userId)}/completions`;

export const addCompletion = (
  auth: NotesAuth,
  userId: string,
  completion: NewCompletion,
  idempotencyKey: string,
) =>
  request(
    auth,
    completionsPath(userId),
    decisionResultSchema,
    change('POST', completion, idempotencyKey),
  );

export const removeCompletion = (
  auth: NotesAuth,
  userId: string,
  completionId: string,
  version: number,
  idempotencyKey: string,
) =>
  request(
    auth,
    `${completionsPath(userId)}/${encodeURIComponent(completionId)}`,
    decisionResultSchema,
    change('DELETE', { version }, idempotencyKey),
  );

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

// Deleting a class or year level (docs/specs/013-class-cleanup/contracts/api.md).

const entryPath = (kind: ListKind, id: string) => `${LIST_PATHS[kind]}/${encodeURIComponent(id)}`;

/** What a delete would lose, and the state that the delete must confirm. */
export const getMaterial = (auth: NotesAuth, kind: ListKind, id: string) =>
  request(auth, `${entryPath(kind, id)}/material`, materialSchema);

/** Not done means that the same request, with the same key, must be sent again. */
export const deleteEntry = (
  auth: NotesAuth,
  kind: ListKind,
  id: string,
  { state, key }: { state: string; key: string },
) =>
  request(auth, `${entryPath(kind, id)}?${new URLSearchParams({ state })}`, deleteResultSchema, {
    method: 'DELETE',
    headers: { 'idempotency-key': key },
  });
