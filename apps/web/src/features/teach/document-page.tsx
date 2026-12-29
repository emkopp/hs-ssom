// One document as a teacher sees it, also when its week is not open.
import { Link, Navigate } from '@tanstack/react-router';
import type { CoursePlace } from '../courses/api.ts';
import { DocumentView } from '../courses/document-view.tsx';
import { weekName } from '../courses/words.ts';
import { TeachLayout } from './teach-layout.tsx';

export function TeachDocumentPage(props: CoursePlace & { itemId: string }) {
  const { auth, classId, yearId, itemId } = props;
  const place = { auth, classId, yearId };
  const holds = ({ items }: { items: { id: string }[] }) => items.some(({ id }) => id === itemId);
  return (
    <TeachLayout place={place} currentOf={({ sections }) => sections.find(holds)?.id}>
      {({ course }) => {
        const week = course.sections.find(holds);
        const item = week?.items.find(({ id }) => id === itemId);
        if (!week || !item) {
          return <Navigate to="/teach/$classId/$yearId" params={{ classId, yearId }} replace />;
        }
        const params = { classId, yearId, sectionId: week.id };
        if (item.kind !== 'document') {
          return <Navigate to="/teach/$classId/$yearId/weeks/$sectionId" params={params} replace />;
        }
        return (
          <>
            <p>
              <Link
                className="way-back"
                to="/teach/$classId/$yearId/weeks/$sectionId"
                params={params}
              >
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
