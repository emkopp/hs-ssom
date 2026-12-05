// The form for a new note. Typed text stays in the box until the note is saved.
import { noteTextSchema } from '@hs-ssom/shared';
import { useRef, useState, type FormEvent } from 'react';
import { ApiError, SignInRequiredError, type NotesAuth } from './api.ts';
import { referenceOf } from './reference.ts';
import { useAddNote } from './use-notes.ts';

export function AddNoteForm(props: {
  auth: NotesAuth;
  /** Whether "Add" is the page's main action. */
  isMainAction: boolean;
  onSignInRequired: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string>();
  // One key for each submission. Sending the same text again reuses it, so a note whose
  // answer was lost is not saved twice.
  const submission = useRef<{ text: string; key: string }>(undefined);
  const addNote = useAddNote(props.auth);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (addNote.isPending) return;

    // The same rule the API applies, so most mistakes need no request.
    const parsed = noteTextSchema.safeParse(draft);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message);
      return;
    }
    setProblem(undefined);

    if (submission.current?.text !== parsed.data) {
      submission.current = { text: parsed.data, key: crypto.randomUUID() };
    }
    addNote.mutate(submission.current, {
      onSuccess() {
        submission.current = undefined;
        setDraft('');
      },
      onError(error) {
        if (error instanceof SignInRequiredError) {
          props.onSignInRequired();
          return;
        }
        // The server has seen this key with other text, so it cannot be used again.
        if (error instanceof ApiError && error.status === 409) submission.current = undefined;
        setProblem(`The note was not saved. Try again.${referenceOf(error)}`);
      },
    });
  }

  return (
    <form className="note-form card" onSubmit={submit}>
      <label htmlFor="new-note">New note</label>
      {/* No "maxlength": it counts many emoji as two characters. */}
      <textarea
        id="new-note"
        rows={3}
        value={draft}
        // So that text typed during a save is not cleared when the save succeeds.
        readOnly={addNote.isPending}
        // Read out with the field, so a screen reader hears what went wrong.
        aria-describedby={problem ? 'new-note-problem' : undefined}
        onChange={(event) => setDraft(event.target.value)}
      />
      {problem && (
        <p role="alert" id="new-note-problem">
          {problem}
        </p>
      )}
      <button
        type="submit"
        className={props.isMainAction ? 'button-primary' : undefined}
        disabled={addNote.isPending}
      >
        {addNote.isPending ? 'Adding…' : 'Add'}
      </button>
    </form>
  );
}
