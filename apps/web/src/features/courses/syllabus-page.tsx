// The syllabus of a class, for reading, with the schedule under it.
import type { Course } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { referenceOf } from '../notes/reference.ts';
import { askAgainWith, getSyllabus } from './api.ts';
import { CourseNotShown, useCourse } from './class-layout.tsx';
import { useNewHeading } from './new-heading.ts';
import { ReadingLayout, type ReadingProps } from './reading-layout.tsx';
import { Schedule } from './schedule.tsx';
import { TextReader } from './text-reader.tsx';

/** For a class whose syllabus is open. */
export function OpenSyllabus(props: ReadingProps & { course: Course }) {
  const { classId, yearId, course, preview } = props;
  const heading = useNewHeading('syllabus');
  const syllabus = useQuery({
    queryKey: ['syllabus', classId, yearId],
    queryFn: () => getSyllabus(props),
  });
  return (
    <ReadingLayout {...props} current="syllabus">
      <h1 {...heading}>Syllabus</h1>
      {syllabus.data ? (
        <TextReader
          body={syllabus.data.body}
          pictures={syllabus.data.pictures}
          askAgain={askAgainWith(syllabus)}
        />
      ) : syllabus.error ? (
        <p role="alert">The syllabus could not be loaded.{referenceOf(syllabus.error)}</p>
      ) : (
        <p className="muted">Loading…</p>
      )}
      <Schedule classId={classId} yearId={yearId} course={course} preview={preview} />
    </ReadingLayout>
  );
}

export function SyllabusPage(props: ReadingProps) {
  const { classId, yearId, preview } = props;
  const query = useCourse(props);
  const course = query.data;
  if (!course) return <CourseNotShown heading="Courses" query={query} />;
  if (!course.syllabusOpen) {
    // To the reader it is simply not there.
    return (
      <Navigate
        to="/courses/$classId/$yearId"
        params={{ classId, yearId }}
        search={preview ? { preview: 1 } : {}}
        replace
      />
    );
  }
  return <OpenSyllabus {...props} course={course} />;
}
