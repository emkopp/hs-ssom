// "Delete" for a retired program or year level, or a closed class: what will be lost, a word
// to type, and the delete itself (docs/specs/013-class-cleanup/contracts/pages.md and
// docs/specs/024-class-builder/contracts/screens.md).
import type { Material } from '@hs-ssom/shared';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { deleteEntry, getMaterial, type Deletable } from '../account/api.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';

/** What the dialog shows. */
type View =
  | { at: 'loading' }
  | { at: 'not-loaded'; error: Error }
  /** `changed`: a delete was refused, because this is not what was confirmed. */
  | { at: 'numbers'; material: Material; changed: boolean }
  | { at: 'running' }
  | { at: 'failed'; error: Error; state: string }
  | { at: 'not-retired' }
  | { at: 'in-use' }
  | { at: 'gone' };

const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

function lossOf(kind: Deletable, { weeks, texts, files }: Material): string {
  if (weeks + texts + files === 0) return 'It has no weeks, texts, or files.';
  const where = kind === 'year' ? ', in every program' : '';
  const what = `${counted(weeks, 'week')}, ${counted(texts, 'text')}, and ${counted(files, 'file')}`;
  return `This will be lost for good${where}: ${what}.`;
}

const peopleWords = (kind: Deletable, people: number) => {
  if (kind === 'offering') {
    return people === 1
      ? '1 person is in this class. Take them out first.'
      : `${people} people are in this class. Take them out first.`;
  }
  return people === 1
    ? '1 person is placed here. Take them out on their own page first.'
    : `${people} people are placed here. Take them out on their own pages first.`;
};

interface Props {
  auth: NotesAuth;
  kind: Deletable;
  entry: { id: string; name: string; deleting?: boolean | undefined };
  /** The list to load again after a change. */
  listKey: QueryKey;
  /** Called when the entry is no longer there, with what to say about it. */
  onGone: (message: string) => void;
}

export function DeleteEntry({ auth, kind, entry, listKey, onGone }: Props) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [view, setView] = useState<View>({ at: 'loading' });
  const [typed, setTyped] = useState('');
  // One key for each confirmation, so that repeating the request goes on with the same delete.
  const key = useRef('');
  // Counts what was started, so that an answer from before the dialog was closed is ignored.
  const turn = useRef(0);
  /** Set when a delete that was running is done, so that the dialog may close. */
  const closing = useRef(false);

  // A button that was used may be gone in the next view. The focus must stay in the dialog.
  useEffect(() => {
    const { current } = dialog;
    if (current?.open && !current.contains(document.activeElement)) heading.current?.focus();
  }, [view]);

  const reload = () => queryClient.invalidateQueries({ queryKey: listKey });

  /** What an error means here, whichever request it answers. */
  function refused(error: unknown, otherwise: (error: Error) => View): View {
    if (error instanceof SignInRequiredError) auth.signIn();
    const code = error instanceof ApiError ? error.code : undefined;
    if (code === 'not_retired' || code === 'not_closed') return { at: 'not-retired' };
    if (code === 'in_use') return { at: 'in-use' };
    if (code === 'not_found') return { at: 'gone' };
    return otherwise(error instanceof Error ? error : new ApiError());
  }

  async function load(changed = false) {
    const mine = (turn.current += 1);
    key.current = crypto.randomUUID();
    setTyped('');
    setView({ at: 'loading' });
    const loaded = await getMaterial(auth, kind, entry.id).then(
      (material): View => ({ at: 'numbers', material, changed }),
      (error: unknown) => refused(error, (one) => ({ at: 'not-loaded', error: one })),
    );
    if (turn.current === mine) setView(loaded);
  }

  async function run(state: string) {
    setView({ at: 'running' });
    try {
      let result;
      do result = await deleteEntry(auth, kind, entry.id, { state, key: key.current });
      while (!result.done);
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === 'conflict' || code === 'people_placed' || code === 'people_attached') {
        return load(true);
      }
      return setView(refused(error, (one) => ({ at: 'failed', error: one, state })));
    }
    // Closed first, so that the focus goes back to the page before it is moved there.
    setView({ at: 'gone' });
    closing.current = true;
    dialog.current?.close();
    void reload();
    onGone(`${entry.name} was deleted.`);
  }

  function open() {
    closing.current = false;
    dialog.current?.showModal();
    heading.current?.focus();
    void load();
  }

  function close() {
    turn.current += 1;
    dialog.current?.close();
    if (view.at === 'gone') onGone('');
    else opener.current?.focus();
    // The list may be out of date after anything but a look at the numbers.
    if (view.at !== 'loading' && view.at !== 'numbers') void reload();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (view.at === 'numbers' && confirmed) void run(view.material.state);
  }

  const running = view.at === 'running';
  const confirmed = typed.trim().toLowerCase() === 'delete';
  const button = (words: string, onClick: () => void) => (
    <button type="button" onClick={onClick}>
      {words}
    </button>
  );

  function shown(): ReactNode {
    switch (view.at) {
      case 'loading':
        return <div className="applicant-actions">{button('Cancel', close)}</div>;
      case 'running':
        return null;
      case 'not-loaded':
        return (
          <>
            <p role="alert">The numbers could not be loaded. Try again.{referenceOf(view.error)}</p>
            <div className="applicant-actions">
              {button('Try again', () => void load())}
              {button('Close', close)}
            </div>
          </>
        );
      case 'failed':
        return (
          <>
            <p role="alert">The delete is not finished. Try again.{referenceOf(view.error)}</p>
            <div className="applicant-actions">
              {button('Try again', () => void run(view.state))}
              {button('Close', close)}
            </div>
          </>
        );
      case 'in-use':
        return (
          <>
            <p role="alert">A class uses this. It cannot be deleted.</p>
            <div className="applicant-actions">{button('Close', close)}</div>
          </>
        );
      case 'not-retired':
      case 'gone':
        return (
          <>
            <p role="alert">
              {view.at === 'gone'
                ? 'This was already deleted.'
                : kind === 'offering'
                  ? 'This is no longer closed. Nothing was deleted.'
                  : 'This is no longer retired. Nothing was deleted.'}
            </p>
            <div className="applicant-actions">{button('Close', close)}</div>
          </>
        );
      case 'numbers': {
        const { material, changed } = view;
        if (material.people > 0) {
          return (
            <>
              <p>{peopleWords(kind, material.people)}</p>
              <div className="applicant-actions">{button('Close', close)}</div>
            </>
          );
        }
        return (
          <form onSubmit={submit}>
            {changed && <p role="alert">This changed after you opened it. Nothing was deleted.</p>}
            <p>{lossOf(kind, material)}</p>
            <p>This cannot be undone.</p>
            <label>
              Type delete to confirm
              <input
                autoComplete="off"
                autoCapitalize="none"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            <div className="applicant-actions">
              <button type="submit" disabled={!confirmed}>
                Delete for good
              </button>
              {button('Cancel', close)}
            </div>
          </form>
        );
      }
    }
  }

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
          // Escape. While it runs, the page must stay to repeat the request.
          event.preventDefault();
          if (!running) close();
        }}
        onClose={() => {
          // Some browsers let a second Escape close any dialog.
          if (running && !closing.current) dialog.current?.showModal();
        }}
      >
        <h2 ref={heading} id={titleId} tabIndex={-1}>
          Delete &quot;{entry.name}&quot;?
        </h2>
        <p role="status">
          {view.at === 'loading' && 'Loading…'}
          {running && 'Deleting… This takes at least 10 seconds. Keep this page open.'}
        </p>
        {shown()}
      </dialog>
    </>
  );
}
