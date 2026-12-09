// One course: its sections in order. Those who may edit can add, rename, move, and delete
// them. Each change sends the whole outline with the version it was made from, so a change
// made meanwhile by someone else is refused rather than overwritten.
import {
  MAX_SECTIONS,
  TITLE_MAX_LENGTH,
  type Course,
  type SaveCourse,
  type Section,
} from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getCourse, saveCourse } from './api.ts';
import './courses.css';

interface Props {
  auth: NotesAuth;
  classId: string;
  yearId: string;
}

/** A section as a change sends it: items by ID and title only. */
type Wanted = SaveCourse['sections'][number];
const wanted = ({ id, title, items }: Section): Wanted => ({
  id,
  title,
  items: items.map((item) => ({ id: item.id, title: item.title })),
});

function useSave({ auth, classId, yearId }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ['course', classId, yearId];
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: (change: SaveCourse) => {
      const id = JSON.stringify(change);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return saveCourse(auth, classId, yearId, change, key);
    },
    onSuccess(course) {
      keys.current.clear();
      queryClient.setQueryData(queryKey, course);
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
      else if (error instanceof ApiError && error.code === 'conflict') {
        return queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

type Save = ReturnType<typeof useSave>;

function Failure({ error }: { error: Error | null }) {
  if (!error || error instanceof SignInRequiredError) return null;
  return (
    <p role="alert">
      {error instanceof ApiError && error.code === 'conflict'
        ? 'Someone else changed this course. It has been refreshed.'
        : `The change was not saved. Try again.${referenceOf(error)}`}
    </p>
  );
}

function SectionCard(props: { section: Section; index: number; course: Course; save: Save }) {
  const { section, index, course, save } = props;
  const [name, setName] = useState<string>();
  const headingId = `section-${section.id}`;

  const send = (sections: Wanted[], onSuccess?: () => void) =>
    save.mutate({ version: course.version, sections }, { onSuccess });
  const all = () => course.sections.map(wanted);

  function move(by: -1 | 1) {
    const sections = all();
    const [moved] = sections.splice(index, 1);
    if (!moved) return;
    sections.splice(index + by, 0, moved);
    send(sections);
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    const title = name?.trim();
    if (!title || save.isPending) return;
    send(
      all().map((one) => (one.id === section.id ? { ...one, title } : one)),
      () => setName(undefined),
    );
  }

  return (
    <section className="card" aria-labelledby={headingId}>
      <h2 id={headingId} className="course-title">
        {section.title}
      </h2>
      {section.items.length === 0 ? (
        <p className="muted">This section is empty.</p>
      ) : (
        <ul className="course-items">
          {section.items.map((item) => (
            <li key={item.id} className="course-title">
              {item.title}
            </li>
          ))}
        </ul>
      )}
      {course.mayEdit &&
        (name === undefined ? (
          <div className="course-actions">
            <button type="button" disabled={save.isPending} onClick={() => setName(section.title)}>
              Rename
            </button>
            <button type="button" disabled={save.isPending || index === 0} onClick={() => move(-1)}>
              Move up
            </button>
            <button
              type="button"
              disabled={save.isPending || index === course.sections.length - 1}
              onClick={() => move(1)}
            >
              Move down
            </button>
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => {
                if (confirm('Delete this section and everything in it? This cannot be undone.')) {
                  send(all().filter((one) => one.id !== section.id));
                }
              }}
            >
              Delete
            </button>
          </div>
        ) : (
          <form className="course-actions" onSubmit={rename}>
            <input
              aria-label="Section name"
              maxLength={TITLE_MAX_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" disabled={save.isPending}>
              Save
            </button>
            <button type="button" onClick={() => setName(undefined)}>
              Cancel
            </button>
          </form>
        ))}
    </section>
  );
}

function AddSection({ course, save }: { course: Course; save: Save }) {
  const [name, setName] = useState('');
  // Kept until the section is saved, so a second try cannot add it twice.
  const id = useRef<string>(undefined);

  function add(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title || save.isPending) return;
    id.current ??= crypto.randomUUID();
    save.mutate(
      {
        version: course.version,
        sections: [...course.sections.map(wanted), { id: id.current, title, items: [] }],
      },
      {
        onSuccess: () => {
          id.current = undefined;
          setName('');
        },
      },
    );
  }

  if (course.sections.length >= MAX_SECTIONS) {
    return <p className="muted">A course can have at most {MAX_SECTIONS} sections.</p>;
  }
  return (
    <form className="course-actions" onSubmit={add}>
      <input
        aria-label="Add a section"
        placeholder="Add a section"
        maxLength={TITLE_MAX_LENGTH}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          id.current = undefined;
        }}
      />
      <button type="submit" disabled={save.isPending}>
        Add
      </button>
    </form>
  );
}

export function CoursePage(props: Props) {
  const { auth, classId, yearId } = props;
  const query = useQuery({
    queryKey: ['course', classId, yearId],
    queryFn: () => getCourse(auth, classId, yearId),
  });
  const save = useSave(props);
  const course = query.data;

  if (query.error instanceof ApiError && query.error.code === 'forbidden') {
    return (
      <>
        <h1>Courses</h1>
        <p>You do not have access to this page.</p>
      </>
    );
  }
  if (!course) {
    return (
      <>
        <h1>Courses</h1>
        {query.error ? (
          <p role="alert">The course could not be loaded.{referenceOf(query.error)}</p>
        ) : (
          <p className="muted">Loading the course…</p>
        )}
      </>
    );
  }
  return (
    <>
      <h1 className="course-title">
        {course.className} · {course.yearName}
      </h1>
      <Failure error={save.error} />
      {course.sections.length === 0 && <p className="muted">This course has no sections yet.</p>}
      {course.sections.map((section, index) => (
        <SectionCard key={section.id} section={section} index={index} course={course} save={save} />
      ))}
      {course.mayEdit && <AddSection course={course} save={save} />}
    </>
  );
}
