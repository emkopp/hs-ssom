// The notes page (contracts/web-and-auth.md "Notes page behavior"). React shows note text
// as text, never as HTML, so a note cannot run code in the page.
import type { Note } from '@hs-ssom/shared';
import { useState } from 'react';
import { AddNoteForm } from './add-note-form.tsx';
import { SignInRequiredError, type NotesAuth } from './api.ts';
import { NotesTitle } from './notes-title.tsx';
import { referenceOf } from './reference.ts';
import { useDeleteNote, useNoteList } from './use-notes.ts';
import './notes.css';

function NoteItem(props: { note: Note; auth: NotesAuth; onSignInRequired: () => void }) {
  const { note } = props;
  // Each note has its own delete, so waiting for one does not block the others.
  const remove = useDeleteNote(props.auth);
  const textId = `note-${note.id}`;

  return (
    <li className="note card">
      <p className="note-text" id={textId}>
        {note.text}
      </p>
      <div className="note-footer">
        {/* Shown in the reader's own date format and time zone. */}
        <time dateTime={note.createdAt}>
          {new Date(note.createdAt).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </time>
        {/* Takes effect at once, with no undo. "aria-describedby" tells a screen reader
            which note this button belongs to. */}
        <button
          type="button"
          className="button-quiet"
          aria-describedby={textId}
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(note.id, {
              onError(error) {
                if (error instanceof SignInRequiredError) props.onSignInRequired();
              },
            })
          }
        >
          {remove.isPending ? 'Deleting…' : 'Delete'}
        </button>
      </div>
      {remove.error && !(remove.error instanceof SignInRequiredError) && (
        <p role="alert">The note was not deleted. Try again.{referenceOf(remove.error)}</p>
      )}
    </li>
  );
}

export function NotesPage({ auth }: { auth: NotesAuth }) {
  const list = useNoteList(auth);
  const [changeNeedsSignIn, setChangeNeedsSignIn] = useState(false);
  const signInRequired = changeNeedsSignIn || list.error instanceof SignInRequiredError;
  const notes = list.data?.pages.flatMap((page) => page.notes);

  return (
    <>
      <NotesTitle />

      {signInRequired && (
        <div className="notes-problem">
          <p role="alert">Your sign-in has expired.</p>
          <button type="button" className="button-primary" onClick={() => auth.signIn('button')}>
            Sign in again
          </button>
        </div>
      )}

      {/* Stays in place when sign-in expires, so typed text is not lost from view. */}
      {notes && (
        <AddNoteForm
          auth={auth}
          // A page has one main action: signing in again takes its place.
          isMainAction={!signInRequired}
          onSignInRequired={() => setChangeNeedsSignIn(true)}
        />
      )}

      {list.isPending && <p className="muted">Loading notes…</p>}

      {/* A failed list is never shown as an empty one. */}
      {list.error && !signInRequired && (
        <div className="notes-problem">
          <p role="alert">Your notes could not be loaded.{referenceOf(list.error)}</p>
          <button
            type="button"
            disabled={list.isFetching}
            onClick={() => void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch())}
          >
            Retry
          </button>
        </div>
      )}

      {/* Deleting can empty the pages loaded so far while older notes remain. */}
      {notes?.length === 0 && !list.hasNextPage && <p className="muted">No notes yet</p>}

      {notes && notes.length > 0 && (
        <ul className="note-list">
          {notes.map((note) => (
            <NoteItem
              key={note.id}
              note={note}
              auth={auth}
              onSignInRequired={() => setChangeNeedsSignIn(true)}
            />
          ))}
        </ul>
      )}

      {list.hasNextPage && !list.error && !signInRequired && (
        <button
          type="button"
          className="load-more"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </>
  );
}
