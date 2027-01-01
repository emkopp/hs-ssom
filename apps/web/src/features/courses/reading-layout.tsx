// A class as everyone who may read it sees it. A teacher who came from "See as a student" is
// also told so, with the way back.
import type { Course } from '@hs-ssom/shared';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { CoursePlace } from './api.ts';
import { ClassLayout } from './class-layout.tsx';
import { courseLink, syllabusLink, weekLink } from './place.ts';
import { WeekList } from './week-list.tsx';

export interface ReadingProps extends CoursePlace {
  preview: boolean;
}

export function ReadingLayout(
  props: ReadingProps & { course: Course; current?: string | undefined; children: ReactNode },
) {
  const { at, preview, course, current, children } = props;
  const isWeek = course.sections.some((one) => one.id === current);
  return (
    <>
      {preview && (
        <div className="preview-banner">
          <p>
            <strong>This is what students see.</strong> Nothing can be changed here.
          </p>
          <Link
            {...(current && isWeek
              ? weekLink(at, current, true)
              : current === 'syllabus'
                ? syllabusLink(at, true)
                : courseLink(at, true))}
            className="button"
          >
            Back to teaching
          </Link>
        </div>
      )}
      <ClassLayout
        course={course}
        weeks={<WeekList at={at} course={course} current={current} preview={preview} />}
      >
        {children}
      </ClassLayout>
    </>
  );
}
