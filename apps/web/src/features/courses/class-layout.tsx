// How a class is laid out, for reading and for teaching: its name on top, its weeks at the
// side, and the page. Also what stands there while the class is loading or cannot be read.
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { Course } from '@hs-ssom/shared';
import type { ReactNode } from 'react';
import { ApiError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getCourse, type CoursePlace } from './api.ts';
import './courses.css';

export const useCourse = (place: CoursePlace, teaching = false) =>
  useQuery({
    queryKey: [teaching ? 'teach-course' : 'course', place.classId, place.yearId],
    queryFn: () => getCourse(place, teaching),
  });

export const isCode = (error: unknown, code: ApiError['code']) =>
  error instanceof ApiError && error.code === code;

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
        <p className="class-name">
          {course.className} · {course.yearName}
        </p>
        {action}
      </div>
      <div className="class-columns">
        {weeks}
        <div className="class-content">{children}</div>
      </div>
    </div>
  );
}
