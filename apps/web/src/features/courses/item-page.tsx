// One text or document of a class, for reading, beside the list of weeks. The course says
// which it is, so a document is never asked for as a text.
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { ApiError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { askAgainWith, getText } from './api.ts';
import { CourseNotShown, useCourse } from './class-layout.tsx';
import { DocumentView } from './document-view.tsx';
import { courseLink, keyOf, weekLink } from './place.ts';
import { ReadingLayout, type ReadingProps } from './reading-layout.tsx';
import { TextReader } from './text-reader.tsx';
import { weekName } from './words.ts';

type Props = ReadingProps & { itemId: string };

function TextView(props: Props) {
  const { at, itemId } = props;
  const text = useQuery({
    queryKey: ['text', ...keyOf(at), itemId],
    queryFn: () => getText(props, itemId),
  });
  if (text.data) {
    return (
      <>
        <h1 className="course-title">{text.data.title}</h1>
        <TextReader
          body={text.data.body}
          pictures={text.data.pictures}
          askAgain={askAgainWith(text)}
        />
      </>
    );
  }
  const refused = text.error instanceof ApiError && text.error.code === 'forbidden';
  return (
    <>
      <h1>Courses</h1>
      {refused ? (
        <p>You do not have access to this page.</p>
      ) : text.error ? (
        <p role="alert">The text could not be loaded.{referenceOf(text.error)}</p>
      ) : (
        <p className="muted">Loading…</p>
      )}
    </>
  );
}

export function ItemPage(props: Props) {
  const { at, itemId, preview } = props;
  const search = preview ? { preview: 1 as const } : {};
  const query = useCourse(props);
  const course = query.data;
  if (!course) return <CourseNotShown heading="Courses" query={query} />;

  const week = course.sections.find((one) => one.items.some(({ id }) => id === itemId));
  const item = week?.items.find(({ id }) => id === itemId);
  if (!week || !item) {
    // Deleted, or in a week that is not open: to the reader it is simply not there.
    return <Navigate {...courseLink(at)} search={search} replace />;
  }
  return (
    <ReadingLayout {...props} course={course} current={week.id}>
      <p>
        <Link className="way-back" {...weekLink(at, week.id)} search={search}>
          ← {weekName(week)}
        </Link>
      </p>
      {item.kind === 'document' ? (
        <DocumentView place={props} item={item} />
      ) : (
        <TextView {...props} />
      )}
    </ReadingLayout>
  );
}
