// The edition's notes and Bible notes: the button that opens one, and the box it opens in, at
// the bottom of the screen. Focus goes into the box, and back to the button when it is closed.
import { useEffect, useRef } from 'react';
import { BibleLink } from './bible-link.tsx';
import type { Book } from './books.ts';
import { ROMAN } from './passage.ts';

export interface NotePlace {
  book: Book;
  mark: 'n' | 'b';
  number: number;
}

export type OpenNote = (place: NotePlace, opener: HTMLElement) => void;

/** Edition notes that mark a chapter's heading, by book and chapter: no passage has them. */
export const HEADING_NOTES: Readonly<Record<string, readonly number[]>> = { '2.2': [4] };

export function NoteButton({ book, mark, number, onOpen }: NotePlace & { onOpen: OpenNote }) {
  return (
    <button
      type="button"
      className="ir-fn"
      aria-label={`${mark === 'b' ? 'Bible reference' : 'Note'} ${number}`}
      onClick={(event) => onOpen({ book, mark, number }, event.currentTarget)}
    >
      {mark === 'b' ? '✝' : number}
    </button>
  );
}

export function NoteBox({ place, onClose }: { place: NotePlace; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { book, mark, number } = place;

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
    <aside className="ir-notebox" role="dialog" aria-labelledby="ir-note-title">
      <h2 id="ir-note-title" ref={heading} tabIndex={-1}>
        {mark === 'b'
          ? `Scripture, Book ${ROMAN[book.n]}, reference ${number}`
          : `Edition note ${number}, Book ${ROMAN[book.n]}`}
      </h2>
      <p>
        {mark === 'n'
          ? book.notes[number]
          : book.refs[number]?.map((part, index) =>
              typeof part === 'string' ? (
                part
              ) : (
                <BibleLink key={index} to={part}>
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
