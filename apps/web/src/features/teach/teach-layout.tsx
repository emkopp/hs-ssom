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
  /** The week the page is about. */
  currentOf: (course: Course) => string | undefined;
  children: (outline: Outline, say: (message: string) => void) => ReactNode;
}

function TeachClass({ place, currentOf, children, course }: Props & { course: Course }) {
  const { classId, yearId } = place;
  const params = { classId, yearId };
  const navigate = useNavigate();
  const outline = useOutline(place, course);
  const [said, setSaid] = useState({ message: '', count: 0 });
  const say = (message: string) => setSaid(({ count }) => ({ message, count: count + 1 }));
  const current = course.sections.find((one) => one.id === currentOf(course));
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
  // Students cannot open an unopened week, so from there it shows the class.
  const seeAsStudent = current?.open ? (
    <Link
      to="/courses/$classId/$yearId/weeks/$sectionId"
      params={{ ...params, sectionId: current.id }}
      search={{ preview: 1 }}
      className="button"
    >
      See as a student
    </Link>
  ) : (
    <Link to="/courses/$classId/$yearId" params={params} search={{ preview: 1 }} className="button">
      See as a student
    </Link>
  );

  return (
    <>
      <ClassLayout
        course={course}
        action={seeAsStudent}
        weeks={
          !empty && (
            <WeekList {...params} teaching course={course} current={current?.id}>
              {addWeeks}
            </WeekList>
          )
        }
      >
        <Failure error={outline.error} of="weeks" />
        {empty ? (
          <>
            <h1>Weeks</h1>
            <p>This class has no weeks yet. Add the first ones to start.</p>
            {addWeeks}
          </>
        ) : (
          children(outline, say)
        )}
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
