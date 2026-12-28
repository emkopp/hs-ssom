// The chapter bar below the four parts: every chapter of the chosen part with its name. No part
// has more than six, so a wide screen shows them all in a row, and a phone has one box that opens
// them as a list. The style file alone chooses between the two,
// as the fast track style asks.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Mark, ReadWords } from '../progress/pieces.tsx';
import { CHAPTER_NAMES, PARTS } from './study.ts';

interface Props {
  /** The chapter being read. A new object each time the reader is taken to one. */
  place: { c: number };
  /** Whether a chapter is marked as read. */
  isRead: (chapter: number) => boolean;
  onChoose: (chapter: number) => void;
}

export function ChapterBar({ place, isRead, onChoose }: Props) {
  // The list belongs to the place it was opened at: a new one, even the same chapter again,
  // closes it.
  const [openAt, setOpenAt] = useState<Props['place'] | null>(null);
  const open = openAt === place;
  const list = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLButtonElement>(null);

  const { c } = place;
  const part = PARTS.find(({ from, to }) => c >= from && c <= to)!;
  const numbers = Array.from({ length: part.to - part.from + 1 }, (_, n) => part.from + n);

  useEffect(() => {
    if (!open) return;
    const present = list.current?.querySelector<HTMLElement>('[aria-current]');
    present?.focus({ preventScroll: true });
    // Not there in the test's browser.
    present?.scrollIntoView?.({ block: 'nearest' });
  }, [open]);

  const close = () => {
    setOpenAt(null);
    box.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    // So that an open note does not close too.
    event.stopPropagation();
    close();
  };

  return (
    <nav
      id="dd-chapters"
      className="dd-chapters"
      aria-labelledby="dd-chapters-title"
      onKeyDown={onKeyDown}
    >
      <div className="dd-chapters-width">
        <p id="dd-chapters-title">Chapters in “{part.name}”</p>
        <button
          type="button"
          className="dd-box"
          ref={box}
          aria-expanded={open}
          onClick={() => (open ? close() : setOpenAt(place))}
        >
          <span>
            <span className="dd-box-place">Chapter {c}</span>{' '}
            <span className="dd-box-sub">
              {CHAPTER_NAMES[c - 1]}
              {isRead(c) && <ReadWords />}
            </span>
          </span>
          {isRead(c) && <Mark />}
          <span className="dd-box-mark" aria-hidden="true">
            {open ? '▴' : '▾'}
          </span>
        </button>
        <ul className={open ? 'dd-entries dd-open' : 'dd-entries'} ref={list}>
          {numbers.map((n) => (
            <li key={n}>
              <button
                type="button"
                className="dd-entry"
                aria-current={n === c ? 'true' : undefined}
                onClick={() => onChoose(n)}
              >
                <span className="dd-entry-top">Chapter {n}</span>{' '}
                <span className="dd-entry-sub">
                  {CHAPTER_NAMES[n - 1]}
                  {isRead(n) && <ReadWords />}
                </span>
              </button>
              {isRead(n) && <Mark className="ft-mark-entry" />}
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
