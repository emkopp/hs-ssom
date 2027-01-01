// Changing courses (docs/specs/005-course-management/contracts/api.md and
// docs/specs/010-teach-and-weeks/contracts/api.md). Reading them is in features/courses.
import {
  createdDocumentSchema,
  createdTextSchema,
  pictureFormSchema,
  savedTextSchema,
  uploadFormSchema,
  type AddDocument,
  type AddText,
  type BuiltCourse,
  type Course,
  type SaveCourse,
  type SaveSyllabus,
  type SaveText,
  type UploadForm,
  type UploadRequest,
} from '@hs-ssom/shared';
import { courseSchemaOf, isStorageAddress, pathOf, type CoursePlace } from '../courses/api.ts';
import { ApiError, request } from '../notes/api.ts';

const send = (method: 'POST' | 'PUT', body: unknown, idempotencyKey: string) => ({
  method,
  headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
  body: JSON.stringify(body),
});

const inSection = (place: CoursePlace, sectionId: string, rest: string) =>
  pathOf(place, `/sections/${encodeURIComponent(sectionId)}/${rest}`);

export function saveCourse(place: CoursePlace, change: SaveCourse, key: string) {
  const options = send('PUT', change, key);
  return request<Course | BuiltCourse>(place.auth, pathOf(place), courseSchemaOf(place), options);
}

export function addText(place: CoursePlace, sectionId: string, text: AddText, key: string) {
  const path = inSection(place, sectionId, 'texts');
  return request(place.auth, path, createdTextSchema, send('POST', text, key));
}

export function saveText(place: CoursePlace, itemId: string, change: SaveText, key: string) {
  const path = pathOf(place, `/texts/${encodeURIComponent(itemId)}`);
  return request(place.auth, path, savedTextSchema, send('PUT', change, key));
}

export function saveSyllabus(place: CoursePlace, change: SaveSyllabus, key: string) {
  const path = pathOf(place, '/syllabus');
  return request(place.auth, path, savedTextSchema, send('PUT', change, key));
}

export function startUpload(
  place: CoursePlace,
  sectionId: string,
  file: UploadRequest,
  key: string,
): Promise<UploadForm> {
  const path = inSection(place, sectionId, 'uploads');
  return request(place.auth, path, uploadFormSchema, send('POST', file, key));
}

/**
 * Sends the file straight to storage with the signed form. The sign-in token is not sent
 * there. The form's own fields come first and the file last, as storage requires.
 */
export async function sendFile(
  form: Pick<UploadForm, 'url' | 'fields'>,
  file: Blob,
): Promise<void> {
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
  place: CoursePlace,
  sectionId: string,
  document: AddDocument,
  key: string,
) {
  const path = inSection(place, sectionId, 'documents');
  return request(place.auth, path, createdDocumentSchema, send('POST', document, key));
}

/**
 * Sends a picture, and gives its ID and a link that shows it. No text holds it until one is
 * saved, and storage removes it if none is. So trying again may simply send it again.
 */
export async function addPicture(place: CoursePlace, file: Blob) {
  const options = send('POST', { size: file.size }, crypto.randomUUID());
  const form = await request(place.auth, pathOf(place, '/pictures'), pictureFormSchema, options);
  if (!isStorageAddress(form.viewUrl)) throw new ApiError();
  await sendFile(form, file);
  return { id: form.id, viewUrl: form.viewUrl };
}
