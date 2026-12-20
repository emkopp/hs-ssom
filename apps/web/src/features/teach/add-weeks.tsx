// "Add weeks": how many, and the date of the first. The rest are named and dated from that.
import { MAX_ADDED_WEEKS, MAX_SECTIONS, addedWeeks, nextWeekDate } from '@hs-ssom/shared';
import { useRef, useState, type FormEvent } from 'react';
import { shownDate } from '../courses/words.ts';
import { Failure } from './failure.tsx';
import type { Outline } from './use-changes.ts';

interface Props {
  outline: Outline;
  /** Called with the first week that was added. */
  onAdded: (sectionId: string) => void;
  primary?: boolean;
}

export function AddWeeks({ outline, onAdded, primary = false }: Props) {
  const { course } = outline;
  const dialog = useRef<HTMLDialogElement>(null);
  const [count, setCount] = useState('1');
  const [from, setFrom] = useState('');
  // Only this dialog's own failure is shown in it.
  const [tried, setTried] = useState(false);
  // Made once each time the dialog opens, so trying again asks for the same weeks.
  const [ids, setIds] = useState<string[]>([]);
  const most = Math.min(MAX_ADDED_WEEKS, MAX_SECTIONS - course.sections.length);

  if (most <= 0) return <p className="muted">A class can have at most {MAX_SECTIONS} weeks.</p>;

  const weeks = addedWeeks(course.sections, {
    count: Math.min(most, Math.max(1, Math.trunc(Number(count)) || 1)),
    from: from || null,
    ids,
  });

  function open() {
    setCount('1');
    setTried(false);
    setFrom(nextWeekDate(course.sections) ?? '');
    setIds(Array.from({ length: MAX_ADDED_WEEKS }, () => crypto.randomUUID()));
    dialog.current?.showModal();
  }

  function add(event: FormEvent) {
    event.preventDefault();
    const [first] = weeks;
    if (!first) return;
    setTried(true);
    const added = weeks.map((week) => ({ ...week, items: [] }));
    outline.change(
      (now) => ({ ...now, sections: [...now.sections, ...added] }),
      () => {
        dialog.current?.close();
        onAdded(first.id);
      },
    );
  }

  return (
    <>
      <button type="button" className={primary ? 'button-primary' : undefined} onClick={open}>
        Add weeks
      </button>
      <dialog ref={dialog} className="add-weeks" aria-labelledby="add-weeks-title">
        <form onSubmit={add}>
          <h2 id="add-weeks-title">Add weeks</h2>
          <label>
            How many weeks
            <input
              type="number"
              min={1}
              max={most}
              required
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
          <label>
            Date of the first one (optional)
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <ul className="add-weeks-preview">
            {weeks.map((week) => (
              <li key={week.id}>
                {week.title}
                {week.date && ` · ${shownDate(week.date, 'long')}`}
              </li>
            ))}
          </ul>
          <p className="muted">
            New weeks are not open. Students see the name, topic, and date only.
          </p>
          {tried && <Failure error={outline.error} of="weeks" />}
          <div className="course-actions">
            <button type="submit" className="button-primary">
              Add weeks
            </button>
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
