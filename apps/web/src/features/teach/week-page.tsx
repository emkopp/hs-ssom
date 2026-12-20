// One week, to prepare: its name and date, whether it is open, and what is in it.
import {
  TITLE_MAX_LENGTH,
  chooseWeek,
  closeWeek,
  deleteWeek,
  openWeek,
  type SaveCourse,
  type Section,
} from '@hs-ssom/shared';
import { Navigate } from '@tanstack/react-router';
import { useRef, useState, type FormEvent } from 'react';
import type { CoursePlace } from '../courses/api.ts';
import { goToHeading, useNewHeading } from '../courses/new-heading.ts';
import { shownDate } from '../courses/words.ts';
import { Action, useFocusBack } from './action.tsx';
import { moved } from './moved.ts';
import { TeachLayout } from './teach-layout.tsx';
import type { Outline } from './use-changes.ts';
import { WeekItems } from './week-items.tsx';

interface WeekProps {
  outline: Outline;
  week: Section;
  say: (message: string) => void;
}

function DetailsForm({ outline, week, onClose }: WeekProps & { onClose: () => void }) {
  const [title, setTitle] = useState(week.title);
  const [topic, setTopic] = useState(week.topic);
  const [date, setDate] = useState(week.date ?? '');

  function save(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    const details = { title: title.trim(), topic: topic.trim(), date: date || null };
    outline.change(
      (now) => ({
        ...now,
        sections: now.sections.map((one) => (one.id === week.id ? { ...one, ...details } : one)),
      }),
      onClose,
    );
  }

  return (
    <form className="week-details" onSubmit={save}>
      <label>
        Name
        <input
          autoFocus
          required
          maxLength={TITLE_MAX_LENGTH}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Topic (optional)
        <input
          maxLength={TITLE_MAX_LENGTH}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
      </label>
      <label>
        Date (optional)
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="course-actions">
        <button type="submit" className="button-primary">
          Save
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function WeekActions(props: WeekProps) {
  const { outline, week } = props;
  const [editing, setEditing] = useState(false);
  const editButton = useFocusBack(editing);
  const { sections } = outline.course;
  const place = sections.findIndex((one) => one.id === week.id);

  const move = (by: -1 | 1) =>
    outline.change((now) => ({ ...now, sections: moved(now.sections, place, by) }));

  if (editing) return <DetailsForm {...props} onClose={() => setEditing(false)} />;
  return (
    <div className="quiet-actions">
      <Action ref={editButton} onClick={() => setEditing(true)}>
        Edit name and date
      </Action>
      <Action unavailable={place === 0} onClick={() => move(-1)}>
        Move earlier
      </Action>
      <Action unavailable={place === sections.length - 1} onClick={() => move(1)}>
        Move later
      </Action>
      <Action
        onClick={() => {
          if (confirm('Delete this week and everything in it? This cannot be undone.')) {
            // The page then goes to another week by itself, because this one is not there.
            outline.change((now) => deleteWeek(now, week.id), goToHeading);
          }
        }}
      >
        Delete week
      </Action>
    </div>
  );
}

/** Whether students can see the week, and the buttons that decide it. */
function Gate({ outline, week, say }: WeekProps) {
  const box = useRef<HTMLDivElement>(null);
  const { mayEdit, thisWeek } = outline.course;
  const isThisWeek = thisWeek === week.id;
  const name = week.title;

  function apply(make: (outline: SaveCourse, id: string) => SaveCourse, message: string) {
    outline.change(
      (now) => make(now, week.id),
      () => {
        say(message);
        // The button that was pressed is gone.
        box.current?.focus();
      },
    );
  }

  return (
    <div className="week-gate" data-open={week.open} ref={box} tabIndex={-1}>
      {week.open ? (
        <p>
          <strong>{isThisWeek ? 'Open, and shown as “This week”.' : 'Open.'}</strong> Students see
          your changes as soon as you save.
        </p>
      ) : (
        <p>
          <strong>{name} is not open.</strong>
          <br />
          Students see its name, topic, and date only. Opening it shows them this page and makes it
          “This week”.
        </p>
      )}
      {mayEdit && !week.open && (
        <button
          type="button"
          className="button-primary"
          onClick={() => apply(openWeek, `${name} is open. It is now this week.`)}
        >
          Open {name}
        </button>
      )}
      {mayEdit && week.open && (
        <div className="course-actions">
          {!isThisWeek && (
            <button type="button" onClick={() => apply(chooseWeek, `${name} is now this week.`)}>
              Make this week
            </button>
          )}
          <Action onClick={() => apply(closeWeek, `${name} is closed.`)}>Close {name}</Action>
        </div>
      )}
    </div>
  );
}

function Week(props: WeekProps & { place: CoursePlace }) {
  const { place, outline, week, say } = props;
  const { ref, tabIndex } = useNewHeading(week.id);
  return (
    <>
      <div>
        <p className="muted">
          {[week.title, week.date && shownDate(week.date, 'long')].filter(Boolean).join(' · ')}
        </p>
        <h1 ref={ref} tabIndex={tabIndex}>
          {week.topic || week.title}
        </h1>
        {outline.course.mayEdit && <WeekActions outline={outline} week={week} say={say} />}
      </div>
      <Gate outline={outline} week={week} say={say} />
      <WeekItems
        place={place}
        outline={outline}
        week={week}
        say={say}
        onDeleted={() => ref.current?.focus()}
      />
    </>
  );
}

export function TeachWeekPage(props: CoursePlace & { sectionId?: string | undefined }) {
  const { auth, classId, yearId, sectionId } = props;
  const place = { auth, classId, yearId };
  return (
    <TeachLayout place={place} currentOf={() => sectionId}>
      {(outline, say) => {
        const { course } = outline;
        const week = course.sections.find((one) => one.id === sectionId);
        if (week) {
          // A new page for each week, so nothing typed for one carries to another.
          return <Week key={week.id} place={place} outline={outline} week={week} say={say} />;
        }
        // No week was asked for, or it was deleted.
        const instead = course.thisWeek ?? course.sections[0]?.id;
        return instead ? (
          <Navigate
            to="/teach/$classId/$yearId/weeks/$sectionId"
            params={{ classId, yearId, sectionId: instead }}
            replace
          />
        ) : (
          <Navigate to="/teach/$classId/$yearId/syllabus" params={{ classId, yearId }} replace />
        );
      }}
    </TeachLayout>
  );
}
