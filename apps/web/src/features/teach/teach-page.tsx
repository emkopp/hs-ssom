// The classes a person teaches, with how far each has come.
import type { CourseSummary } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { getCourses } from '../courses/api.ts';
import { weekName } from '../courses/words.ts';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import '../courses/courses.css';
import './teach.css';

function ClassCard({ course }: { course: CourseSummary }) {
  const { classId, yearId, className, yearName, summary } = course;
  const nameId = `class-${classId}-${yearId}`;
  return (
    <li className="card teach-card">
      <h2 id={nameId}>
        {className} · {yearName}
      </h2>
      {summary && summary.sections === 0 && (
        <p>This class has no weeks yet. Add the first ones to start.</p>
      )}
      {summary && summary.sections > 0 && (
        <>
          <div>
            <div className="teach-progress" aria-hidden="true">
              {Array.from({ length: summary.sections }, (_, place) => (
                <span key={place} data-open={place < summary.open} />
              ))}
            </div>
            <p className="muted">
              {summary.open} of {summary.sections} weeks open
            </p>
          </div>
          {summary.thisWeek ? (
            <p>
              <strong>This week</strong>
              <br />
              {weekName(summary.thisWeek)}
            </p>
          ) : (
            <p>No week is open yet.</p>
          )}
        </>
      )}
      <div className="course-actions">
        <Link
          to="/teach/$classId/$yearId"
          params={{ classId, yearId }}
          className="button button-primary"
          aria-describedby={nameId}
        >
          Go to class
        </Link>
        {summary?.next && (
          <Link
            to="/teach/$classId/$yearId/weeks/$sectionId"
            params={{ classId, yearId, sectionId: summary.next.id }}
            className="button"
            aria-describedby={nameId}
          >
            Get {summary.next.title} ready
          </Link>
        )}
      </div>
    </li>
  );
}

export function TeachPage({ auth }: { auth: NotesAuth }) {
  const courses = useQuery({
    queryKey: ['teach-courses'],
    queryFn: () => getCourses(auth, true),
  });
  return (
    <>
      <h1>Teach</h1>
      {courses.isPending && <p className="muted">Loading courses…</p>}
      {courses.error && (
        <p role="alert">The courses could not be loaded.{referenceOf(courses.error)}</p>
      )}
      {courses.data?.length === 0 && <p className="muted">You have no classes to teach yet.</p>}
      {courses.data && courses.data.length > 0 && (
        <ul className="teach-cards">
          {courses.data.map((course) => (
            <ClassCard key={`${course.classId} ${course.yearId}`} course={course} />
          ))}
        </ul>
      )}
    </>
  );
}
