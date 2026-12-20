// The list of a class's pages, which stays beside the page: the syllabus, and its weeks. One
// line joins the weeks, lit as far as the class has come. Used for reading and for teaching; a
// reader's unopened weeks are not links, and an unopened syllabus is not listed.
import { thisWeekOf, type Course, type Section } from '@hs-ssom/shared';
import { Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { goToHeading } from './new-heading.ts';
import { shownDate } from './words.ts';

interface Props {
  classId: string;
  yearId: string;
  course: Course;
  /** The week being shown, or the one that holds the item being shown, or "syllabus". */
  current?: string | undefined;
  teaching?: boolean;
  /** Keeps "See as a student" on from week to week. */
  preview?: boolean;
  children?: ReactNode;
}

function stateOf(week: Section, isThisWeek: boolean, teaching: boolean) {
  if (isThisWeek) return <span className="week-now">This week</span>;
  // A reader is not told: that it is a link says so.
  if (week.open) return teaching && <span>Open</span>;
  const words = teaching ? 'Not open' : 'Not open yet';
  return <span>{week.date ? `${words} · ${shownDate(week.date, 'short')}` : words}</span>;
}

export function WeekList(props: Props) {
  const { classId, yearId, course, current, teaching = false, preview, children } = props;
  // Only a narrow screen folds the list away; the style file shows it always on a wide one.
  const [shown, setShown] = useState(false);
  const hasWeeks = course.sections.length > 0;
  const hasSyllabus = teaching || course.syllabusOpen;
  if (!hasWeeks && !hasSyllabus) return null;
  const opened = () => {
    setShown(false);
    goToHeading();
  };
  const search = preview ? ({ preview: 1 } as const) : {};
  const thisWeek = thisWeekOf(course);
  const lastOpen = course.sections.findLastIndex((one) => one.open);

  return (
    <div className="week-list" data-shown={shown}>
      <button
        type="button"
        className="week-list-toggle"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
      >
        <span>
          {current === 'syllabus'
            ? 'Syllabus'
            : (course.sections.find((one) => one.id === current)?.title ?? 'Weeks')}
        </span>{' '}
        <span className="week-list-fold">{shown ? 'Hide' : 'Show'}</span>
      </button>
      <div className="week-list-body">
        <nav aria-label="Class">
          {hasSyllabus && (
            <Link
              to={
                teaching ? '/teach/$classId/$yearId/syllabus' : '/courses/$classId/$yearId/syllabus'
              }
              params={{ classId, yearId }}
              search={search}
              className="week-link"
              aria-current={current === 'syllabus' ? 'page' : undefined}
              onClick={opened}
            >
              <strong>Syllabus</strong>
              {teaching && <span>{course.syllabusOpen ? 'Open' : 'Not open'}</span>}
            </Link>
          )}
          {hasWeeks && (
            <p id="week-list-name" className="week-list-name">
              Weeks
            </p>
          )}
          <ol aria-labelledby="week-list-name" hidden={!hasWeeks}>
            {course.sections.map((week, place) => {
              const line = week.open ? 'lit' : place === lastOpen + 1 ? 'edge' : 'unlit';
              const words = (
                <>
                  <strong>{week.title}</strong>
                  {week.topic && <span>{week.topic}</span>}
                  {stateOf(week, week.id === thisWeek, teaching)}
                </>
              );
              return (
                <li key={week.id} data-line={line} data-now={week.id === thisWeek}>
                  {week.open || teaching ? (
                    <Link
                      to={
                        teaching
                          ? '/teach/$classId/$yearId/weeks/$sectionId'
                          : '/courses/$classId/$yearId/weeks/$sectionId'
                      }
                      params={{ classId, yearId, sectionId: week.id }}
                      search={search}
                      className="week-link"
                      aria-current={week.id === current ? 'page' : undefined}
                      onClick={opened}
                    >
                      {words}
                    </Link>
                  ) : (
                    <div className="week-link">{words}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
        {children}
      </div>
    </div>
  );
}
