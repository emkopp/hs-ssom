// A class as everyone who may read it sees it. A teacher who came from "See as a student" is
// also told so, with the way back.
import type { Course } from '@hs-ssom/shared';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { CoursePlace } from './api.ts';
import { ClassLayout } from './class-layout.tsx';
import { WeekList } from './week-list.tsx';

export interface ReadingProps extends CoursePlace {
  preview: boolean;
}

export function ReadingLayout(
  props: ReadingProps & { course: Course; current?: string | undefined; children: ReactNode },
) {
  const { classId, yearId, preview, course, current, children } = props;
  const isWeek = course.sections.some((one) => one.id === current);
  return (
    <>
      {preview && (
        <div className="preview-banner">
          <p>
            <strong>This is what students see.</strong> Nothing can be changed here.
          </p>
          {current && isWeek ? (
            <Link
              to="/teach/$classId/$yearId/weeks/$sectionId"
              params={{ classId, yearId, sectionId: current }}
              className="button"
            >
              Back to teaching
            </Link>
          ) : (
            <Link
              to={
                current === 'syllabus'
                  ? '/teach/$classId/$yearId/syllabus'
                  : '/teach/$classId/$yearId'
              }
              params={{ classId, yearId }}
              className="button"
            >
              Back to teaching
            </Link>
          )}
        </div>
      )}
      <ClassLayout
        course={course}
        weeks={
          <WeekList
            classId={classId}
            yearId={yearId}
            course={course}
            current={current}
            preview={preview}
          />
        }
      >
        {children}
      </ClassLayout>
    </>
  );
}
