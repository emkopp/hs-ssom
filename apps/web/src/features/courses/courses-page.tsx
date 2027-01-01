// The courses the caller may open: those of programs and year levels, then the built classes
// (docs/specs/024-class-builder/contracts/screens.md).
import { classLine } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getClasses, getCourses } from './api.ts';
import { courseLink } from './place.ts';
import './courses.css';

export function CoursesPage({ auth }: { auth: NotesAuth }) {
  const courses = useQuery({ queryKey: ['courses'], queryFn: () => getCourses(auth) });
  const classes = useQuery({ queryKey: ['classes'], queryFn: () => getClasses(auth) });
  const error = courses.error ?? classes.error;
  const count = (courses.data?.length ?? 0) + (classes.data?.length ?? 0);

  return (
    <>
      <h1>Courses</h1>
      {!error && (courses.isPending || classes.isPending) && (
        <p className="muted">Loading courses…</p>
      )}
      {error && <p role="alert">The courses could not be loaded.{referenceOf(error)}</p>}
      {courses.data && classes.data && count === 0 && (
        <p className="muted">You have no courses yet.</p>
      )}
      {count > 0 && (
        <ul className="course-list">
          {courses.data?.map((course) => (
            <li key={`${course.classId} ${course.yearId}`} className="card">
              <Link {...courseLink(course)}>
                {course.className} · {course.yearName}
              </Link>
            </li>
          ))}
          {classes.data?.map((one) => (
            <li key={one.id} className="card">
              <p>
                <Link {...courseLink({ offeringId: one.id })}>{one.title ?? classLine(one)}</Link>
              </p>
              {one.title && <p className="muted">{classLine(one)}</p>}
              {one.closed && <p className="muted">Closed</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
