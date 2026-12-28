// The chapter bar below the book buttons: every chapter of the chosen book with its short
// subtitle, as a row of six, a phone's box, or the whole list. The style file alone chooses
// between the row and the box (docs/specs/018-irenaeus-chapters/plan.md D5).
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Mark, ReadWords } from '../progress/pieces.tsx';
import { ROMAN } from './passage.ts';
import { entriesIn, placeName, ROW, rowStart, stopAt, type Place } from './places.ts';
import { SUBTITLES } from './subtitles.ts';

interface Props {
  /** The chapter being read. */
  place: Place;
  /** Whether a chapter is marked as read. */
  isRead: (place: Place) => boolean;
  onChoose: (place: Place) => void;
}

export function ChapterBar({ place, isRead, onChoose }: Props) {
  const fresh = () => ({ of: place, start: rowStart(place), open: false });
  const [view, setView] = useState(fresh);
  // The row and the list belong to the place they were made for: a new one, even the same
  // chapter again, puts the row back around it and closes the list.
  const { start, open } = view.of === place ? view : fresh();
  const list = useRef<HTMLUListElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const { b, c } = place;
  const count = entriesIn(b);
  const last = count - ROW;
  const numbers = Array.from({ length: count }, (_, n) => n);

  useEffect(() => {
    if (!open) return;
    const present = list.current?.querySelector<HTMLElement>('[aria-current]');
    present?.focus({ preventScroll: true });
    // Not there in the test's browser.
    present?.scrollIntoView?.({ block: 'nearest' });
  }, [open]);

  const show = (next: { start?: number; open?: boolean }) =>
    setView({ of: place, start, open, ...next });

  const close = () => {
    show({ open: false });
    opener.current?.focus();
  };

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (open) return close();
    opener.current = event.currentTarget;
    show({ open: true });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    // So that an open note does not close too.
    event.stopPropagation();
    close();
  };

  const entry = (n: number) => {
    const stop = stopAt({ b, c: n });
    const read = isRead({ b, c: n });
    return (
      <li key={n} className={read ? 'ir-read' : undefined}>
        <button
          type="button"
          className="ir-entry"
          aria-current={n === c ? 'true' : undefined}
          onClick={() => onChoose({ b, c: n })}
        >
          <span className="ir-entry-top">
            <span>{n ? `Chapter ${n}` : 'Preface'}</span>{' '}
            {stop >= 0 && <span>Stop {stop + 1}</span>}
          </span>{' '}
          <span className="ir-entry-sub">
            {SUBTITLES[b - 1]![n]}
            {read && <ReadWords />}
          </span>
        </button>
        {read && <Mark className="ft-mark-entry" />}
      </li>
    );
  };

  const arrow = (label: string, sign: string, to: number) => (
    // Not "disabled" at an end: that would drop the keyboard's place (plan.md D8).
    <button
      type="button"
      className="ir-arrow"
      aria-label={label}
      aria-disabled={to === start}
      onClick={() => show({ start: to })}
    >
      {sign}
    </button>
  );

  return (
    <nav
      id="ir-chapters"
      className="ir-chapters"
      aria-labelledby="ir-chapters-title"
      onKeyDown={onKeyDown}
    >
      <div className="ir-width">
        <div className="ir-chapters-head">
          <p id="ir-chapters-title">Chapters in Book {ROMAN[b]}</p>
          <button type="button" className="ir-allbtn" aria-expanded={open} onClick={toggle}>
            {open ? 'Close the list' : `All ${count - 1} chapters`}
          </button>
        </div>
        <button type="button" className="ir-box" aria-expanded={open} onClick={toggle}>
          <span>
            <span className="ir-box-place">{placeName(place)}</span>{' '}
            <span className="ir-box-sub">
              {SUBTITLES[b - 1]![c]}
              {isRead(place) && <ReadWords />}
            </span>
          </span>
          {isRead(place) && <Mark />}
          <span className="ir-box-mark" aria-hidden="true">
            {open ? '▴' : '▾'}
          </span>
        </button>
        {open ? (
          <ul className="ir-all" ref={list}>
            {numbers.map(entry)}
          </ul>
        ) : (
          <div className="ir-row">
            {arrow('Earlier chapters', '‹', Math.max(0, start - ROW))}
            <ul className="ir-six">{numbers.slice(start, start + ROW).map(entry)}</ul>
            {arrow('Later chapters', '›', Math.min(last, start + ROW))}
          </div>
        )}
      </div>
    </nav>
  );
}
