// The notes page (contracts/web-and-auth.md "Notes page behavior"). React shows note text
// as text, never as HTML, so a note cannot run code in the page.
import type { Note } from '@hs-ssom/shared';
import { useState } from 'react';
import { AddNoteForm } from './add-note-form.tsx';
import { SignInRequiredError, type NotesAuth } from './api.ts';
import { referenceOf } from './reference.ts';
import { useNoteList } from './use-notes.ts';
import './notes.css';

function NoteItem({ note }: { note: Note }) {
  return (
    <li>
      <p className="note-text">{note.text}</p>
      {/* Shown in the reader's own date format and time zone. */}
      <time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleString()}</time>
    </li>
  );
}

export function NotesPage({ auth }: { auth: NotesAuth }) {
  const list = useNoteList(auth);
  const [saveNeedsSignIn, setSaveNeedsSignIn] = useState(false);
  const signInRequired = saveNeedsSignIn || list.error instanceof SignInRequiredError;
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
      {notes && <AddNoteForm auth={auth} onSignInRequired={() => setSaveNeedsSignIn(true)} />}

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

      {notes?.length === 0 && <p>No notes yet</p>}

      {notes && notes.length > 0 && (
        <ul>
          {notes.map((note) => (
            <NoteItem key={note.id} note={note} />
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
