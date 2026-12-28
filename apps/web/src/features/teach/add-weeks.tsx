// "Add weeks": how many, how often, and the date of the first. The rest are named and dated
// from that (docs/specs/012-week-cadence/contracts/pages.md).
import {
  EVERY,
  MAX_ADDED_WEEKS,
  MAX_SECTIONS,
  addedWeeks,
  nextWeekDate,
  type Every,
} from '@hs-ssom/shared';
import { useRef, useState, type FormEvent } from 'react';
import { shownDate } from '../courses/words.ts';
import { Failure } from './failure.tsx';
import type { Outline } from './use-changes.ts';

const OFTEN: Record<Every, string> = {
  week: 'Every week',
  '2-weeks': 'Every 2 weeks',
  month: 'Every month',
};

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
  const [every, setEvery] = useState<Every>('week');
  // Until the date is changed by hand, it follows how often the class meets.
  const [byHand, setByHand] = useState(false);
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
    every,
  });

  function open() {
    // The class's own frequency, or every week for a class that has none.
    const usual = course.every ?? 'week';
    setCount('1');
    setEvery(usual);
    setByHand(false);
    setTried(false);
    setFrom(nextWeekDate(course.sections, usual) ?? '');
    setIds(Array.from({ length: MAX_ADDED_WEEKS }, () => crypto.randomUUID()));
    dialog.current?.showModal();
  }

  function choose(value: Every) {
    setEvery(value);
    if (!byHand) setFrom(nextWeekDate(course.sections, value) ?? '');
  }

  function add(event: FormEvent) {
    event.preventDefault();
    const [first] = weeks;
    if (!first) return;
    setTried(true);
    const added = weeks.map((week) => ({ ...week, items: [] }));
    outline.change(
      // The class remembers how often it meets, in the same change as the weeks.
      (now) => ({ ...now, every, sections: [...now.sections, ...added] }),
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
          <fieldset className="add-weeks-often">
            <legend>How often</legend>
            {EVERY.map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="every"
                  value={value}
                  checked={every === value}
                  onChange={() => choose(value)}
                />
                {OFTEN[value]}
              </label>
            ))}
          </fieldset>
          <label>
            Date of the first one (optional)
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setByHand(true);
              }}
            />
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
