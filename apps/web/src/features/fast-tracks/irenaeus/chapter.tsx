// A chapter and its passages, with the note buttons in their places, or what stands there while
// its book is loading or after it failed. Its heading stays the same element through that, so
// that the focus it holds is not lost.
import type { ReactNode } from 'react';
import { LoadAgain } from '../../../ui/load-again.tsx';
import { Mark } from '../progress/pieces.tsx';
import { chapterRefs } from './bible.ts';
import { RefList } from './bible-link.tsx';
import type { Book, Passage } from './books.ts';
import { HEADING_NOTES, NoteButton, type OpenNote } from './notes.tsx';
import { boldRanges, citation, cut, ROMAN, type Part } from './passage.ts';
import { ranges, terms } from './search.ts';

/** Text, and note buttons where the parts have them. */
export function Parts({ parts, book, onNote }: { parts: Part[]; book: Book; onNote?: OpenNote }) {
  return parts.map((part, index) => {
    if (part.kind === 'note') {
      if (!onNote) return null;
      const { mark, number } = part;
      return <NoteButton key={index} book={book} mark={mark} number={number} onOpen={onNote} />;
    }
    let content = part.hit ? <mark>{part.text}</mark> : <>{part.text}</>;
    if (part.bold) content = <strong>{content}</strong>;
    return <span key={index}>{content}</span>;
  });
}

interface PassageProps {
  book: Book;
  c: number;
  passage: Passage;
  query: string;
  onNote: OpenNote;
}

function PassageText({ book, c, passage, query, onNote }: PassageProps) {
  const parts = cut(passage.text, {
    marks: passage.marks,
    bold: boldRanges(book.n, c, passage),
    hits: ranges(passage.text, terms(query)),
  });
  return (
    <p className="ir-v" id={`v-${book.n}-${c}-${passage.n}`} tabIndex={-1}>
      <span className="ir-n">{citation(book.n, c, passage.n)}</span>{' '}
      <Parts parts={parts} book={book} onNote={onNote} />
    </p>
  );
}

interface Props {
  b: number;
  c: number;
  /** None until it has arrived. */
  book: Book | undefined;
  failed: boolean;
  /** Whether this chapter says that its book is loading or failed. */
  reports?: boolean;
  onRetry: () => void;
  query: string;
  onNote: OpenNote;
  /** What stands after the heading and its caption. */
  back?: ReactNode;
  /** What stands between the heading and the text, also while there is no text. */
  note?: ReactNode;
  /** Marked as read: the heading says so. */
  read: boolean;
  /** Below the chapter's text, once there is one. */
  after: ReactNode;
}

export function Chapter(props: Props) {
  const { b, c, book, failed, reports, onRetry, query, onNote, back, note, read, after } = props;
  const chapter = book?.chapters.find((one) => one.n === c);
  const refs = book && chapter ? chapterRefs(book, chapter) : [];
  return (
    <section className="ir-chapter" aria-labelledby={`ir-ch-${c}-title`}>
      <h2 className="ir-ch" id={`ir-ch-${c}-title`} tabIndex={-1}>
        <span>
          Book {ROMAN[b]}
          {c > 0 && `, chapter ${c}`}
          {read && (
            <>
              {' '}
              <span className="ft-read">
                <Mark /> Read
              </span>
            </>
          )}
        </span>{' '}
        {chapter ? chapter.title : c === 0 && 'Preface'}
      </h2>
      {reports && (
        // Always there, so that a screen reader hears what appears in it.
        <p className="muted" role="status">
          {!book && !failed && `Loading Book ${ROMAN[b]}…`}
        </p>
      )}
      {reports && !book && failed && (
        <div className="ir-failed">
          <p role="alert">
            Book {ROMAN[b]} could not be loaded. If trying again does not help, load the page again.
          </p>
          <div className="ir-failed-actions">
            <button type="button" onClick={onRetry}>
              Try again
            </button>
            <LoadAgain />
          </div>
        </div>
      )}
      {book && chapter && (
        <p className="ir-heading-kind">
          The edition’s heading
          {HEADING_NOTES[`${b}.${c}`]?.map((number) => (
            <NoteButton key={number} book={book} mark="n" number={number} onOpen={onNote} />
          ))}
        </p>
      )}
      {back && <p className="ir-back">{back}</p>}
      {note}
      {book && chapter && (
        <>
          {chapter.s.map((passage) => (
            <PassageText
              key={passage.n}
              book={book}
              c={c}
              passage={passage}
              query={query}
              onNote={onNote}
            />
          ))}
          {refs.length > 0 && (
            <div className="ir-chrefs">
              <h3>Scripture in this chapter</h3>
              <RefList refs={refs} />
            </div>
          )}
          {after}
        </>
      )}
    </section>
  );
}
