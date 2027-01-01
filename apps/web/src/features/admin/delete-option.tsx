// "Delete" for a retired term or group (docs/specs/024-class-builder/contracts/screens.md).
// There is no material to lose, so it only asks once. One that a class has is refused.
import type { ListEntry } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef } from 'react';
import { deleteOption } from '../account/api.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';

export function DeleteOption(props: {
  auth: NotesAuth;
  kind: 'term' | 'group';
  entry: ListEntry;
  onGone: (message: string) => void;
}) {
  const { auth, kind, entry, onGone } = props;
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  // One key for each confirmation, so that trying again goes on with the same delete.
  const key = useRef('');
  const reload = () => queryClient.invalidateQueries({ queryKey: ['admin', 'list', kind] });
  const remove = useMutation({
    mutationFn: () => deleteOption(auth, kind, entry.id, key.current),
    onSuccess: () => {
      dialog.current?.close();
      onGone(`${entry.name} was deleted.`);
      return reload();
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
      // The entry may have been closed to classes, or freed again.
      void reload();
    },
  });

  function open() {
    key.current = crypto.randomUUID();
    remove.reset();
    dialog.current?.showModal();
    heading.current?.focus();
  }

  function close() {
    dialog.current?.close();
    opener.current?.focus();
  }

  const code = remove.error instanceof ApiError ? remove.error.code : undefined;

  return (
    <>
      <button ref={opener} type="button" onClick={open}>
        {entry.deleting ? 'Finish deleting' : 'Delete'}
      </button>
      <dialog
        ref={dialog}
        className="delete-entry"
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <h2 ref={heading} id={titleId} tabIndex={-1}>
          Delete &quot;{entry.name}&quot;?
        </h2>
        {code === 'in_use' ? (
          <p role="alert">A class uses this. It cannot be deleted.</p>
        ) : code === 'not_retired' ? (
          <p role="alert">This is no longer retired. Nothing was deleted.</p>
        ) : code === 'not_found' ? (
          <p role="alert">This was already deleted.</p>
        ) : remove.error && !(remove.error instanceof SignInRequiredError) ? (
          <p role="alert">It was not deleted. Try again.{referenceOf(remove.error)}</p>
        ) : (
          <p>This cannot be undone.</p>
        )}
        <div className="applicant-actions">
          {code !== 'in_use' && code !== 'not_retired' && code !== 'not_found' && (
            <button type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>
              Delete for good
            </button>
          )}
          <button type="button" onClick={close}>
            {code ? 'Close' : 'Cancel'}
          </button>
        </div>
      </dialog>
    </>
  );
}
