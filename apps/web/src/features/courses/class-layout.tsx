// How a class is laid out, for reading and for teaching: its name on top, its weeks at the
// side, and the page. Also what stands there while the class is loading or cannot be read.
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { classLine, type BuiltCourse, type Course } from '@hs-ssom/shared';
import type { ReactNode } from 'react';
import { ApiError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getCourse, type CoursePlace } from './api.ts';
import { keyOf } from './place.ts';
import './courses.css';

export const useCourse = (place: CoursePlace, teaching = false) =>
  useQuery({
    queryKey: [teaching ? 'teach-course' : 'course', ...keyOf(place.at)],
    queryFn: () => getCourse(place, teaching),
  });

export const isCode = (error: unknown, code: ApiError['code']) =>
  error instanceof ApiError && error.code === code;

/**
 * A built class's name: its title, or else its line. With a title the line stands under it.
 * With it, what everyone in the class reads, and in Teach what only its teachers read.
 */
function ClassName({ course }: { course: Course | BuiltCourse }) {
  if (!('termName' in course)) {
    return (
      <p className="class-name">
        {course.className} · {course.yearName}
      </p>
    );
  }
  const line = classLine({ ...course, programName: course.className });
  return (
    <div>
      <p className="class-name">{course.title ?? line}</p>
      {course.title && <p className="muted">{line}</p>}
      {course.closed && <p className="muted">Closed</p>}
    </div>
  );
}

function ClassAbout({ course }: { course: Course | BuiltCourse }) {
  if (!('termName' in course) || !(course.description || course.notes)) return null;
  return (
    <div className="class-about">
      {course.description && <p className="class-text">{course.description}</p>}
      {course.notes && (
        <section aria-labelledby="class-notes">
          <h2 id="class-notes">Notes</h2>
          <p className="class-text">{course.notes}</p>
        </section>
      )}
    </div>
  );
}

export function CourseNotShown(props: { heading: string; query: UseQueryResult<Course> }) {
  const { error } = props.query;
  return (
    <>
      <h1>{props.heading}</h1>
      {isCode(error, 'forbidden') ? (
        <p>You do not have access to this page.</p>
      ) : error ? (
        <p role="alert">The course could not be loaded.{referenceOf(error)}</p>
      ) : (
        <p className="muted">Loading the course…</p>
      )}
    </>
  );
}

export function ClassLayout(props: {
  course: Course;
  /** Beside the class's name. */
  action?: ReactNode;
  weeks: ReactNode;
  children: ReactNode;
}) {
  const { course, action, weeks, children } = props;
  return (
    <div className="class-page">
      <div className="class-top">
        <ClassName course={course} />
        {action}
      </div>
      <ClassAbout course={course} />
      <div className="class-columns">
        {weeks}
        <div className="class-content">{children}</div>
      </div>
    </div>
  );
}
