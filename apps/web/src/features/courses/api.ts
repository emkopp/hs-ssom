// Calls about courses (specs/005-course-management/contracts/api.md).
import {
  courseListSchema,
  courseSchema,
  createdTextSchema,
  savedTextSchema,
  textSchema,
  type AddText,
  type Course,
  type SaveText,
  type Text,
  type CourseSummary,
  type SaveCourse,
} from '@hs-ssom/shared';
import { request, type NotesAuth } from '../notes/api.ts';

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
