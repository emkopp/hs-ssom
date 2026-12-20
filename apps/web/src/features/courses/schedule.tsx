// The class schedule under the syllabus. It is made from the weeks, so nobody types it.
import type { Course } from '@hs-ssom/shared';
import { Link } from '@tanstack/react-router';
import { goToHeading } from './new-heading.ts';
import { shownDate } from './words.ts';

interface Props {
  classId: string;
  yearId: string;
  course: Course;
  teaching?: boolean;
  preview?: boolean;
}

export function Schedule({ classId, yearId, course, teaching = false, preview }: Props) {
  if (course.sections.length === 0) return null;
  return (
    <section aria-labelledby="schedule">
      <h2 id="schedule">Class schedule</h2>
      {teaching && <p className="muted">Made from your weeks. It updates itself.</p>}
      <table className="schedule">
        <thead className="only-heard">
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Topic</th>
            <th scope="col">Date</th>
          </tr>
        </thead>
        <tbody>
          {course.sections.map((week) => (
            <tr key={week.id}>
              <th scope="row">
                {teaching || week.open ? (
                  <Link
                    to={
                      teaching
                        ? '/teach/$classId/$yearId/weeks/$sectionId'
                        : '/courses/$classId/$yearId/weeks/$sectionId'
                    }
                    params={{ classId, yearId, sectionId: week.id }}
                    search={preview ? { preview: 1 } : {}}
                    onClick={goToHeading}
                  >
                    {week.title}
                  </Link>
                ) : (
                  week.title
                )}
              </th>
              <td>{week.topic || <span className="muted">To come</span>}</td>
              <td>{week.date && shownDate(week.date, 'long')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
