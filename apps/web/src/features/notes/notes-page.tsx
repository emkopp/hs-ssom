// The notes page (contracts/web-and-auth.md "Notes page behavior"). React shows note text
// as text, never as HTML, so a note cannot run code in the page.
import type { Note } from '@hs-ssom/shared';
import { useState } from 'react';
import { AddNoteForm } from './add-note-form.tsx';
import { SignInRequiredError, type NotesAuth } from './api.ts';
import { referenceOf } from './reference.ts';
import { useDeleteNote, useNoteList } from './use-notes.ts';
import './notes.css';

function NoteItem(props: { note: Note; auth: NotesAuth; onSignInRequired: () => void }) {
  const { note } = props;
  // Each note has its own delete, so waiting for one does not block the others.
  const remove = useDeleteNote(props.auth);
  const textId = `note-${note.id}`;

  return (
    <li>
      <p className="note-text" id={textId}>
        {note.text}
      </p>
      {/* Shown in the reader's own date format and time zone. */}
      <time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleString()}</time>{' '}
      {/* Takes effect at once, with no undo. "aria-describedby" tells a screen reader
          which note this button belongs to. */}
      <button
        type="button"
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
      <h1>Your notes</h1>

      {signInRequired && (
        <>
          <p role="alert">Your sign-in has expired.</p>
          <button type="button" onClick={() => auth.signIn()}>
            Sign in again
          </button>
        </>
      )}

      {/* Stays in place when sign-in expires, so typed text is not lost from view. */}
      {notes && <AddNoteForm auth={auth} onSignInRequired={() => setChangeNeedsSignIn(true)} />}

      {list.isPending && <p>Loading notes…</p>}

      {/* A failed list is never shown as an empty one. */}
      {list.error && !signInRequired && (
        <>
          <p role="alert">Your notes could not be loaded.{referenceOf(list.error)}</p>
          <button
            type="button"
            disabled={list.isFetching}
            onClick={() => void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch())}
          >
            Retry
          </button>
        </>
      )}

      {/* Deleting can empty the pages loaded so far while older notes remain. */}
      {notes?.length === 0 && !list.hasNextPage && <p>No notes yet</p>}

      {notes && notes.length > 0 && (
        <ul>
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
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </>
  );
}
