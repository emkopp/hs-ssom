// Calls about courses (specs/005-course-management/contracts/api.md).
import {
  courseListSchema,
  courseSchema,
  type Course,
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
