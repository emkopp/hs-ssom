// Reading courses (docs/specs/005-course-management/contracts/api.md and
// docs/specs/010-teach-and-weeks/contracts/api.md). Changing them is in features/teach.
//
// "teaching" asks for unopened weeks too. The Courses pages never ask, so they show a teacher
// exactly what a student sees.
import {
  courseListSchema,
  courseSchema,
  documentLinkSchema,
  syllabusSchema,
  textSchema,
  weekSchema,
  type Course,
  type CourseSummary,
  type LinkUse,
  type Syllabus,
  type Text,
  type Week,
} from '@hs-ssom/shared';
import { ApiError, request, type NotesAuth } from '../notes/api.ts';

/** A course in an address, and the sign-in to read it with. */
export interface CoursePlace {
  auth: NotesAuth;
  classId: string;
  yearId: string;
}

export const pathOf = ({ classId, yearId }: CoursePlace, rest = '') =>
  `/api/courses/${encodeURIComponent(classId)}/${encodeURIComponent(yearId)}${rest}`;

const query = (values: Record<string, string>, teaching: boolean) => {
  const text = new URLSearchParams({ ...values, ...(teaching ? { teaching: 'true' } : {}) });
  return text.size > 0 ? `?${text}` : '';
};

export async function getCourses(auth: NotesAuth, teaching = false): Promise<CourseSummary[]> {
  return (await request(auth, `/api/courses${query({}, teaching)}`, courseListSchema)).courses;
}

export function getCourse(place: CoursePlace, teaching = false): Promise<Course> {
  return request(place.auth, pathOf(place, query({}, teaching)), courseSchema);
}

/** A week with the words of all its texts. */
export function getWeek(place: CoursePlace, sectionId: string, teaching = false): Promise<Week> {
  const rest = `/sections/${encodeURIComponent(sectionId)}${query({}, teaching)}`;
  return request(place.auth, pathOf(place, rest), weekSchema);
}

export function getSyllabus(place: CoursePlace, teaching = false): Promise<Syllabus> {
  return request(place.auth, pathOf(place, `/syllabus${query({}, teaching)}`), syllabusSchema);
}

export function getText(place: CoursePlace, itemId: string): Promise<Text> {
  return request(place.auth, pathOf(place, `/texts/${encodeURIComponent(itemId)}`), textSchema);
}

/**
 * For a page whose links to pictures have run out: reads it again. Pictures that fail together
 * share one request.
 */
export const askAgainWith =
  (query: { refetch: (options: { cancelRefetch: boolean }) => unknown }) => () =>
    void query.refetch({ cancelRefetch: false });

/** Only to the storage address the API named: an https address, or this site's own (local). */
export function isStorageAddress(address: string): boolean {
  try {
    const url = new URL(address, window.location.origin);
    return url.protocol === 'https:' || url.origin === window.location.origin;
  } catch {
    return false;
  }
}

/** A link that works for a few minutes, so it is asked for when it is needed. */
export async function getDocumentLink(
  place: CoursePlace,
  itemId: string,
  use: LinkUse,
  teaching = false,
): Promise<string> {
  const rest = `/documents/${encodeURIComponent(itemId)}/link${query({ as: use }, teaching)}`;
  const { url } = await request(place.auth, pathOf(place, rest), documentLinkSchema);
  if (!isStorageAddress(url)) throw new ApiError();
  return url;
}
