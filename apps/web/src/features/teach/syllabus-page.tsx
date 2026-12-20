// The syllabus of a class, to prepare: whether it is open, its words, and the schedule.
import type { Syllabus, TextBody } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { askAgainWith, getSyllabus, type CoursePlace } from '../courses/api.ts';
import { useNewHeading } from '../courses/new-heading.ts';
import { Schedule } from '../courses/schedule.tsx';
import { TextReader } from '../courses/text-reader.tsx';
import { referenceOf } from '../notes/reference.ts';
import { Action, useFocusBack } from './action.tsx';
import { TeachLayout } from './teach-layout.tsx';
import { TextForm } from './text-form.tsx';
import { useSaveSyllabus, type Outline } from './use-changes.ts';

/** What a new syllabus starts with, to change or delete. */
const SUGGESTED: TextBody = {
  type: 'doc',
  content: ['About this class', 'What you need', 'How the class works'].flatMap((text) => [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] },
    { type: 'paragraph' },
  ]),
};

interface Props {
  place: CoursePlace;
  outline: Outline;
  say: (message: string) => void;
}

/** Whether students can see the syllabus, and the button that decides it. */
function Gate({ outline, say }: Pick<Props, 'outline' | 'say'>) {
  const box = useRef<HTMLDivElement>(null);
  const { mayEdit, syllabusOpen } = outline.course;
  const setOpen = (open: boolean) =>
    outline.change(
      (now) => ({ ...now, syllabusOpen: open }),
      () => {
        say(open ? 'The syllabus is open.' : 'The syllabus is closed.');
        // The button that was pressed is gone.
        box.current?.focus();
      },
    );
  return (
    <div className="week-gate" data-open={syllabusOpen} ref={box} tabIndex={-1}>
      <p>
        <strong>{syllabusOpen ? 'The syllabus is open.' : 'The syllabus is not open.'}</strong>{' '}
        {syllabusOpen
          ? 'Students see your changes as soon as you save.'
          : 'Students cannot see it yet.'}
      </p>
      {mayEdit &&
        (syllabusOpen ? (
          <Action onClick={() => setOpen(false)}>Close syllabus</Action>
        ) : (
          <button type="button" className="button-primary" onClick={() => setOpen(true)}>
            Open syllabus
          </button>
        ))}
    </div>
  );
}

/** Writes over the syllabus from the version that was shown when the editor was opened. */
function EditSyllabus(props: {
  place: CoursePlace;
  syllabus: Syllabus;
  askAgain: () => void;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [start] = useState(props.syllabus);
  const save = useSaveSyllabus(props.place);
  return (
    <TextForm
      name="Syllabus"
      place={props.place}
      pictures={props.syllabus.pictures}
      askAgain={props.askAgain}
      withTitle={false}
      initial={start.version === 0 ? SUGGESTED : start.body}
      saving={save.isPending}
      error={save.error}
      onSave={(_, body) =>
        save.mutate({ version: start.version, body }, { onSuccess: props.onSaved })
      }
      onCancel={props.onCancel}
    />
  );
}

function SyllabusToPrepare({ place, outline, say, addWeeks }: Props & { addWeeks: ReactNode }) {
  const { classId, yearId } = place;
  const { course } = outline;
  const heading = useNewHeading('syllabus');
  const [editing, setEditing] = useState(false);
  const editButton = useFocusBack(editing);
  const syllabus = useQuery({
    queryKey: ['teach-syllabus', classId, yearId],
    queryFn: () => getSyllabus(place, true),
  });
  const askAgain = askAgainWith(syllabus);
  return (
    <>
      <div>
        <h1 {...heading}>Syllabus</h1>
        {course.mayEdit && syllabus.data && !editing && (
          <div className="quiet-actions">
            <Action ref={editButton} onClick={() => setEditing(true)}>
              Edit syllabus
            </Action>
          </div>
        )}
      </div>
      {course.sections.length === 0 && (
        <div>
          <p>This class has no weeks yet. Add the first ones to start.</p>
          <div className="course-actions">{addWeeks}</div>
        </div>
      )}
      <Gate outline={outline} say={say} />
      {syllabus.error && (
        <p role="alert">The syllabus could not be loaded.{referenceOf(syllabus.error)}</p>
      )}
      {syllabus.isLoading && <p className="muted">Loading…</p>}
      {syllabus.data &&
        (editing ? (
          <EditSyllabus
            place={place}
            syllabus={syllabus.data}
            askAgain={askAgain}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              say('Saved.');
            }}
          />
        ) : (
          <TextReader
            body={syllabus.data.body}
            pictures={syllabus.data.pictures}
            askAgain={askAgain}
          />
        ))}
      <Schedule classId={classId} yearId={yearId} course={course} teaching />
    </>
  );
}

export function TeachSyllabusPage({ auth, classId, yearId }: CoursePlace) {
  const place = { auth, classId, yearId };
  return (
    <TeachLayout place={place} currentOf={() => 'syllabus'}>
      {(outline, say, addWeeks) => (
        <SyllabusToPrepare place={place} outline={outline} say={say} addWeeks={addWeeks} />
      )}
    </TeachLayout>
  );
}
