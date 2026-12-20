// A class, for reading: this week, or the week in the address, with its texts in full and its
// documents. Nobody can change anything here, whatever their role.
import { type Course, type Section } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { referenceOf } from '../notes/reference.ts';
import { askAgainWith, getWeek } from './api.ts';
import { CourseNotShown, isCode, useCourse } from './class-layout.tsx';
import { goToHeading, useNewHeading } from './new-heading.ts';
import { ReadingLayout, type ReadingProps } from './reading-layout.tsx';
import { OpenSyllabus } from './syllabus-page.tsx';
import { TextReader } from './text-reader.tsx';
import { documentKind, shownDate, weekName } from './words.ts';

type Props = ReadingProps & { course: Course; week: Section };

const NOT_OPEN = 'This week is not open yet.';

function WeekHeading({ course, week }: { course: Course; week: Section }) {
  const heading = useNewHeading(week.id);
  const below = [week.topic && week.title, week.date && shownDate(week.date, 'long')];
  return (
    <div>
      {week.id === course.thisWeek && <p className="week-eyebrow">This week</p>}
      <h1 {...heading}>{week.topic || week.title}</h1>
      {below.some(Boolean) && <p className="muted">{below.filter(Boolean).join(' · ')}</p>}
    </div>
  );
}

function OpenWeek(props: Props) {
  const { classId, yearId, week, preview } = props;
  const content = useQuery({
    queryKey: ['week', classId, yearId, week.id],
    queryFn: () => getWeek(props, week.id),
    retry: (count, error) => count < 3 && !isCode(error, 'not_found'),
  });
  if (content.error) {
    // Closed since the list of weeks was read.
    if (isCode(content.error, 'not_found')) return <p>{NOT_OPEN}</p>;
    return <p role="alert">The week could not be loaded.{referenceOf(content.error)}</p>;
  }
  if (!content.data) return <p className="muted">Loading…</p>;
  const { section, texts, pictures } = content.data;
  const askAgain = askAgainWith(content);
  if (section.items.length === 0) {
    return <p className="muted">Nothing has been added to this week yet.</p>;
  }
  return section.items.map((item) => {
    const text = texts[item.id];
    const headingId = `item-${item.id}`;
    return item.kind === 'text' ? (
      <section key={item.id} aria-labelledby={headingId}>
        <h2 id={headingId} className="course-title">
          {item.title}
        </h2>
        {text && <TextReader body={text.body} pictures={pictures} askAgain={askAgain} />}
      </section>
    ) : (
      <div key={item.id} className="document-row">
        <span className="document-mark" aria-hidden="true">
          {item.fileType === 'pdf' ? 'PDF' : 'Word'}
        </span>
        <div>
          <Link
            to="/courses/$classId/$yearId/items/$itemId"
            params={{ classId, yearId, itemId: item.id }}
            search={preview ? { preview: 1 } : {}}
            className="course-title"
          >
            {item.title}
          </Link>
          <p className="muted">{documentKind(item)}</p>
        </div>
      </div>
    );
  });
}

/** The open weeks before and after this one. */
function Neighbors({ classId, yearId, course, week, preview }: Props) {
  const open = course.sections.filter((one) => one.open);
  const place = open.findIndex((one) => one.id === week.id);
  const [before, after] = [open[place - 1], open[place + 1]];
  const to = (one: Section, words: string) => (
    <Link
      to="/courses/$classId/$yearId/weeks/$sectionId"
      params={{ classId, yearId, sectionId: one.id }}
      search={preview ? { preview: 1 } : {}}
      onClick={goToHeading}
    >
      {words}
    </Link>
  );
  if (!before && !after) return null;
  return (
    <nav className="week-neighbors" aria-label="Other weeks">
      <span>{before && to(before, `← ${weekName(before)}`)}</span>
      <span>{after && to(after, `${weekName(after)} →`)}</span>
    </nav>
  );
}

export function ClassPage(props: ReadingProps & { sectionId?: string | undefined }) {
  const { classId, yearId, sectionId, preview } = props;
  const query = useCourse(props);
  const course = query.data;
  if (!course) return <CourseNotShown heading="Courses" query={query} />;

  const shown = sectionId ?? course.thisWeek;
  const week = course.sections.find((one) => one.id === shown);
  if (sectionId && !week) {
    // Deleted, or never there.
    return (
      <Navigate
        to="/courses/$classId/$yearId"
        params={{ classId, yearId }}
        search={preview ? { preview: 1 } : {}}
        replace
      />
    );
  }
  if (!week && course.syllabusOpen) return <OpenSyllabus {...props} course={course} />;
  return (
    <ReadingLayout {...props} course={course} current={week?.id}>
      {!week ? (
        <>
          <h1>This class has not started yet</h1>
          <p className="muted">Your teacher has not opened a week.</p>
        </>
      ) : (
        <>
          <WeekHeading course={course} week={week} />
          {week.open ? <OpenWeek {...props} course={course} week={week} /> : <p>{NOT_OPEN}</p>}
          {week.open && <Neighbors {...props} course={course} week={week} />}
        </>
      )}
    </ReadingLayout>
  );
}
