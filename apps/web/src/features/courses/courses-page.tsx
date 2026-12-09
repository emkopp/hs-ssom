// The courses the caller may open.
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getCourses } from './api.ts';
import './courses.css';

export function CoursesPage({ auth }: { auth: NotesAuth }) {
  const courses = useQuery({ queryKey: ['courses'], queryFn: () => getCourses(auth) });

  return (
    <>
      <h1>Courses</h1>
      {courses.isPending && <p className="muted">Loading courses…</p>}
      {courses.error && (
        <p role="alert">The courses could not be loaded.{referenceOf(courses.error)}</p>
      )}
      {courses.data?.length === 0 && <p className="muted">You have no courses yet.</p>}
      {courses.data && courses.data.length > 0 && (
        <ul className="course-list">
          {courses.data.map((course) => (
            <li key={`${course.classId} ${course.yearId}`} className="card">
              <Link
                to="/courses/$classId/$yearId"
                params={{ classId: course.classId, yearId: course.yearId }}
              >
                {course.className} · {course.yearName}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
