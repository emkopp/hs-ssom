// The classes a person teaches, with how far each has come: the courses of programs and year
// levels, then the built classes (docs/specs/024-class-builder/contracts/screens.md).
import { classLine, type WeekSummary } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { getClasses, getCourses } from '../courses/api.ts';
import { courseLink, keyOf, weekLink, type CourseAt } from '../courses/place.ts';
import { weekName } from '../courses/words.ts';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import '../courses/courses.css';
import './teach.css';

interface Card {
  at: CourseAt;
  name: string;
  /** Under the name, for a built class with a title. */
  line?: string | undefined;
  /** A closed class. Only those who may still change it get what leads to a change. */
  closed?: boolean;
  mayEdit: boolean;
  summary?: WeekSummary | undefined;
}

function ClassCard({ at, name, line, closed, mayEdit, summary }: Card) {
  const nameId = `class-${keyOf(at).join('-')}`;
  const locked = closed && !mayEdit;
  return (
    <li className="card teach-card">
      <div>
        <h2 id={nameId}>{name}</h2>
        {line && <p className="muted">{line}</p>}
        {closed && <p className="muted">Closed</p>}
      </div>
      {summary && summary.sections === 0 && (
        <p>This class has no weeks yet.{!locked && ' Add the first ones to start.'}</p>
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
        <Link {...courseLink(at, true)} className="button button-primary" aria-describedby={nameId}>
          Go to class
        </Link>
        {summary?.next && !locked && (
          <Link
            {...weekLink(at, summary.next.id, true)}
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
  const classes = useQuery({
    queryKey: ['teach-classes'],
    queryFn: () => getClasses(auth, true),
  });
  const error = courses.error ?? classes.error;
  const cards: Card[] = [
    ...(courses.data ?? []).map((course) => ({
      at: { classId: course.classId, yearId: course.yearId },
      name: `${course.className} · ${course.yearName}`,
      mayEdit: course.mayEdit,
      summary: course.summary,
    })),
    ...(classes.data ?? []).map((one) => ({
      at: { offeringId: one.id },
      name: one.title ?? classLine(one),
      line: one.title ? classLine(one) : undefined,
      closed: one.closed,
      mayEdit: one.mayEdit,
      summary: one.summary,
    })),
  ];
  return (
    <>
      <h1>Teach</h1>
      {!error && (courses.isPending || classes.isPending) && (
        <p className="muted">Loading courses…</p>
      )}
      {error && <p role="alert">The courses could not be loaded.{referenceOf(error)}</p>}
      {courses.data && classes.data && cards.length === 0 && (
        <p className="muted">You have no classes to teach yet.</p>
      )}
      {cards.length > 0 && (
        <ul className="teach-cards">
          {cards.map((card) => (
            <ClassCard key={keyOf(card.at).join(' ')} {...card} />
          ))}
        </ul>
      )}
    </>
  );
}
