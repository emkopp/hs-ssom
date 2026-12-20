// What every page of one class in Teach shares: the list of weeks with "Add weeks", the way
// to see it as a student, and a place that tells a screen reader what was done.
import type { Course } from '@hs-ssom/shared';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import type { CoursePlace } from '../courses/api.ts';
import { ClassLayout, CourseNotShown, useCourse } from '../courses/class-layout.tsx';
import { goToHeading } from '../courses/new-heading.ts';
import { WeekList } from '../courses/week-list.tsx';
import { AddWeeks } from './add-weeks.tsx';
import { Failure } from './failure.tsx';
import { useOutline, type Outline } from './use-changes.ts';
import './teach.css';

interface Props {
  place: CoursePlace;
  /** The week the page is about, or "syllabus". */
  currentOf: (course: Course) => string | undefined;
  /** `addWeeks` is for the page to show in a class with no weeks. Later it is in the list. */
  children: (outline: Outline, say: (message: string) => void, addWeeks: ReactNode) => ReactNode;
}

function TeachClass({ place, currentOf, children, course }: Props & { course: Course }) {
  const { classId, yearId } = place;
  const params = { classId, yearId };
  const navigate = useNavigate();
  const outline = useOutline(place, course);
  const [said, setSaid] = useState({ message: '', count: 0 });
  const say = (message: string) => setSaid(({ count }) => ({ message, count: count + 1 }));
  const current = currentOf(course);
  const week = course.sections.find((one) => one.id === current);
  const empty = course.sections.length === 0;

  const addWeeks = course.mayEdit && (
    <AddWeeks
      outline={outline}
      primary={empty}
      onAdded={(sectionId) => {
        say('Weeks added.');
        goToHeading();
        void navigate({
          to: '/teach/$classId/$yearId/weeks/$sectionId',
          params: { ...params, sectionId },
        });
      }}
    />
  );
  const asStudent = { search: { preview: 1 }, className: 'button' } as const;
  // Students cannot open an unopened week or syllabus, so from there it shows the class.
  const seeAsStudent = week?.open ? (
    <Link
      to="/courses/$classId/$yearId/weeks/$sectionId"
      params={{ ...params, sectionId: week.id }}
      {...asStudent}
    >
      See as a student
    </Link>
  ) : (
    <Link
      to={
        current === 'syllabus' && course.syllabusOpen
          ? '/courses/$classId/$yearId/syllabus'
          : '/courses/$classId/$yearId'
      }
      params={params}
      {...asStudent}
    >
      See as a student
    </Link>
  );

  return (
    <>
      <ClassLayout
        course={course}
        action={seeAsStudent}
        weeks={
          <WeekList {...params} teaching course={course} current={current}>
            {!empty && addWeeks}
          </WeekList>
        }
      >
        <Failure error={outline.error} of="weeks" />
        {children(outline, say, addWeeks)}
      </ClassLayout>
      <p role="status" className="only-heard">
        {/* A new element each time, so that the same words twice are heard twice. */}
        <span key={said.count}>{said.message}</span>
      </p>
    </>
  );
}

export function TeachLayout(props: Props) {
  const query = useCourse(props.place, true);
  return query.data ? (
    <TeachClass {...props} course={query.data} />
  ) : (
    <CourseNotShown heading="Teach" query={query} />
  );
}
