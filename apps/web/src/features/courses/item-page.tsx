// An item of a course: a text or a document. The course says which, so a document is never
// asked for as a text.
import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import type { NotesAuth } from '../notes/api.ts';
import { getCourse } from './api.ts';
import { DocumentPage } from './document-page.tsx';
import { TextPage } from './text-page.tsx';

interface Props {
  auth: NotesAuth;
  classId: string;
  yearId: string;
  itemId: string;
}

export function ItemPage(props: Props) {
  const { auth, classId, yearId, itemId } = props;
  // Shared with the course page, which usually has it already.
  const course = useQuery({
    queryKey: ['course', classId, yearId],
    queryFn: () => getCourse(auth, classId, yearId),
  });

  // Once the course has answered, a text's page stays: asking for the course again must not
  // take it away and bring it back.
  const answered = useRef(false);
  if (course.data || course.error) answered.current = true;

  const item = course.data?.sections.flatMap((one) => one.items).find((one) => one.id === itemId);
  if (course.data && item?.kind === 'document') {
    return (
      <DocumentPage
        auth={auth}
        classId={classId}
        yearId={yearId}
        item={item}
        courseName={`${course.data.className} · ${course.data.yearName}`}
      />
    );
  }
  if (answered.current) return <TextPage {...props} />;
  return (
    <>
      <h1>Courses</h1>
      <p className="muted">Loading…</p>
    </>
  );
}
