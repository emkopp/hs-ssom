// One document as a teacher sees it, also when its week is not open.
import { Link, Navigate } from '@tanstack/react-router';
import type { CoursePlace } from '../courses/api.ts';
import { DocumentView } from '../courses/document-view.tsx';
import { weekName } from '../courses/words.ts';
import { courseLink, weekLink } from '../courses/place.ts';
import { TeachLayout } from './teach-layout.tsx';

export function TeachDocumentPage(props: CoursePlace & { itemId: string }) {
  const { auth, at, itemId } = props;
  const place = { auth, at };
  const holds = ({ items }: { items: { id: string }[] }) => items.some(({ id }) => id === itemId);
  return (
    <TeachLayout place={place} currentOf={({ sections }) => sections.find(holds)?.id}>
      {({ course }) => {
        const week = course.sections.find(holds);
        const item = week?.items.find(({ id }) => id === itemId);
        if (!week || !item) {
          return <Navigate {...courseLink(at, true)} replace />;
        }
        if (item.kind !== 'document') {
          return <Navigate {...weekLink(at, week.id, true)} replace />;
        }
        return (
          <>
            <p>
              <Link className="way-back" {...weekLink(at, week.id, true)}>
                ← {weekName(week)}
              </Link>
            </p>
            <DocumentView key={item.id} place={place} item={item} teaching />
          </>
        );
      }}
    </TeachLayout>
  );
}
