// Calls about courses (specs/005-course-management/contracts/api.md).
import {
  courseListSchema,
  courseSchema,
  createdDocumentSchema,
  createdTextSchema,
  documentLinkSchema,
  savedTextSchema,
  textSchema,
  uploadFormSchema,
  type AddDocument,
  type AddText,
  type Course,
  type LinkUse,
  type SaveText,
  type Text,
  type CourseSummary,
  type SaveCourse,
  type UploadForm,
  type UploadRequest,
} from '@hs-ssom/shared';
import { ApiError, request, type NotesAuth } from '../notes/api.ts';

const pathOf = (classId: string, yearId: string) =>
  `/api/courses/${encodeURIComponent(classId)}/${encodeURIComponent(yearId)}`;

export async function getCourses(auth: NotesAuth): Promise<CourseSummary[]> {
  return (await request(auth, '/api/courses', courseListSchema)).courses;
}

export function getCourse(auth: NotesAuth, classId: string, yearId: string): Promise<Course> {
  return request(auth, pathOf(classId, yearId), courseSchema);
}

export function saveCourse(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  change: SaveCourse,
  idempotencyKey: string,
): Promise<Course> {
  return request(auth, pathOf(classId, yearId), courseSchema, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
    body: JSON.stringify(change),
  });
}

export function getText(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  itemId: string,
): Promise<Text> {
  return request(
    auth,
    `${pathOf(classId, yearId)}/texts/${encodeURIComponent(itemId)}`,
    textSchema,
  );
}

const send = (method: 'POST' | 'PUT', body: unknown, idempotencyKey: string) => ({
  method,
  headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
  body: JSON.stringify(body),
});

export function addText(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  sectionId: string,
  text: AddText,
  idempotencyKey: string,
) {
  return request(
    auth,
    `${pathOf(classId, yearId)}/sections/${encodeURIComponent(sectionId)}/texts`,
    createdTextSchema,
    send('POST', text, idempotencyKey),
  );
}

export function saveText(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  itemId: string,
  change: SaveText,
  idempotencyKey: string,
) {
  return request(
    auth,
    `${pathOf(classId, yearId)}/texts/${encodeURIComponent(itemId)}`,
    savedTextSchema,
    send('PUT', change, idempotencyKey),
  );
}

export function startUpload(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  sectionId: string,
  file: UploadRequest,
  idempotencyKey: string,
): Promise<UploadForm> {
  return request(
    auth,
    `${pathOf(classId, yearId)}/sections/${encodeURIComponent(sectionId)}/uploads`,
    uploadFormSchema,
    send('POST', file, idempotencyKey),
  );
}

/** Only to the storage address the API named: an https address, or this site's own (local). */
function isStorageAddress(address: string): boolean {
  try {
    const url = new URL(address, window.location.origin);
    return url.protocol === 'https:' || url.origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Sends the file straight to storage with the signed form. The sign-in token is not sent
 * there. The form's own fields come first and the file last, as storage requires.
 */
export async function sendFile(form: UploadForm, file: File): Promise<void> {
  if (!isStorageAddress(form.url)) throw new ApiError();
  const data = new FormData();
  for (const [name, value] of Object.entries(form.fields)) data.append(name, value);
  data.append('file', file);
  let response: Response;
  try {
    response = await fetch(form.url, { method: 'POST', body: data });
  } catch {
    // No answer, for example when offline.
    throw new ApiError();
  }
  if (!response.ok) throw new ApiError({ status: response.status });
}

export function addDocument(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  sectionId: string,
  document: AddDocument,
  idempotencyKey: string,
) {
  return request(
    auth,
    `${pathOf(classId, yearId)}/sections/${encodeURIComponent(sectionId)}/documents`,
    createdDocumentSchema,
    send('POST', document, idempotencyKey),
  );
}

/** A link that works for a few minutes, so it is asked for when it is needed. */
export async function getDocumentLink(
  auth: NotesAuth,
  classId: string,
  yearId: string,
  itemId: string,
  use: LinkUse,
): Promise<string> {
  const { url } = await request(
    auth,
    `${pathOf(classId, yearId)}/documents/${encodeURIComponent(itemId)}/link?${new URLSearchParams({ as: use })}`,
    documentLinkSchema,
  );
  if (!isStorageAddress(url)) throw new ApiError();
  return url;
}
