// A chapter and its verses, with the note numbers in their places.
import type { ReactNode } from 'react';
import { Mark } from '../progress/pieces.tsx';
import { chapterRefs } from './bible.ts';
import { RefList } from './bible-link.tsx';
import { NoteButton, notesOnWholeChapter, type OpenNote } from './notes.tsx';
import { CHAPTER_NAMES } from './study.ts';
import { CHAPTERS } from './text.ts';
import { cutVerse } from './verse.ts';

interface VerseTextProps {
  c: number;
  v: number;
  query: string;
  /** Without it, the verse has no note numbers. */
  onNote?: OpenNote;
}

export function VerseText({ c, v, query, onNote }: VerseTextProps) {
  return cutVerse(c, v, { query, notes: onNote !== undefined }).map((part, index) => {
    if (part.kind === 'note') {
      return <NoteButton key={`n${part.note}`} c={c} note={part.note} onOpen={onNote!} />;
    }
    let content = part.hit ? <mark>{part.text}</mark> : <>{part.text}</>;
    if (part.bold) content = <strong>{content}</strong>;
    return <span key={index}>{content}</span>;
  });
}

interface ChapterProps {
  c: number;
  query: string;
  onNote: OpenNote;
  /** Marked as read: the heading says so. */
  read: boolean;
  /** Below the chapter's text. */
  after: ReactNode;
}

export function Chapter({ c, query, onNote, read, after }: ChapterProps) {
  const chapter = CHAPTERS[c - 1]!;
  const refs = chapterRefs(c);
  return (
    <section className="chapter" id={`ch-${c}`} aria-labelledby={`ch-${c}-title`}>
      <h2 className="ch" id={`ch-${c}-title`} tabIndex={-1}>
        <span>
          Chapter {c}
          {read && (
            <>
              {' '}
              <span className="ft-read">
                <Mark /> Read
              </span>
            </>
          )}
        </span>{' '}
        {CHAPTER_NAMES[c - 1]}
      </h2>
      <p className="riddle">
        Riddle’s title: {chapter.title}
        {notesOnWholeChapter(c).map((note) => (
          <NoteButton key={note} c={c} note={note} onOpen={onNote} />
        ))}
      </p>
      {chapter.verses.map((verse) => (
        <p key={verse.n} className="v" id={`v-${c}-${verse.n}`} tabIndex={-1}>
          <span className="n">
            {c}.{verse.n}
          </span>{' '}
          <VerseText c={c} v={verse.n} query={query} onNote={onNote} />
        </p>
      ))}
      {refs.length > 0 && (
        <div className="chrefs">
          <h3>Scripture in this chapter</h3>
          <RefList refs={refs} />
        </div>
      )}
      {after}
    </section>
  );
}
