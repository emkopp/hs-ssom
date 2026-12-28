// Riddle's numbered notes: the number that opens one, and the box it opens in, at the bottom of
// the screen. Focus goes into the box, and back to the number when it is closed.
import { useEffect, useRef } from 'react';
import { BibleLink } from './bible-link.tsx';
import { CHAPTERS } from './text.ts';

export interface NotePlace {
  c: number;
  note: number;
}

export type OpenNote = (place: NotePlace, opener: HTMLElement) => void;

/** The notes of a chapter that no verse marks: they are on the chapter as a whole. */
export function notesOnWholeChapter(c: number): number[] {
  const chapter = CHAPTERS[c - 1]!;
  const marked = new Set(chapter.verses.flatMap((verse) => verse.marks.map(([, note]) => note)));
  return Object.keys(chapter.notes)
    .map(Number)
    .filter((note) => !marked.has(note));
}

export function NoteButton({ c, note, onOpen }: NotePlace & { onOpen: OpenNote }) {
  return (
    <button
      type="button"
      className="fn"
      aria-label={`Note ${note}`}
      onClick={(event) => onOpen({ c, note }, event.currentTarget)}
    >
      {note}
    </button>
  );
}

export function NoteBox({ place, onClose }: { place: NotePlace; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { c, note } = place;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [place]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside className="notebox" role="dialog" aria-labelledby="note-title">
      <h2 id="note-title" ref={heading} tabIndex={-1}>
        Riddle’s note {note} on chapter {c}
      </h2>
      <p>
        {CHAPTERS[c - 1]?.notes[note]?.map((part, index) =>
          typeof part === 'string' ? (
            part
          ) : (
            <BibleLink key={index} passage={part}>
              {part.t}
            </BibleLink>
          ),
        )}
      </p>
      <button type="button" className="button-quiet" onClick={onClose}>
        Close
      </button>
    </aside>
  );
}
