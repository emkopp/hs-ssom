// The lists of classes and year levels. Entries are renamed or retired. A retired one with no
// people can also be deleted for good (docs/specs/013-class-cleanup).
import type { ListEntry, ListKind } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { saveEntry } from '../account/api.ts';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { DeleteEntry } from './delete-entry.tsx';
import { useEntries } from './use-entries.ts';
import './admin.css';

const WORDS = {
  class: { heading: 'Classes', add: 'New class', name: 'Class name' },
  year: { heading: 'Year levels', add: 'New year level', name: 'Year level name' },
};

function useSave(auth: NotesAuth, kind: ListKind) {
  const queryClient = useQueryClient();
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  return useMutation({
    mutationFn: (entry: ListEntry) => {
      const id = JSON.stringify(entry);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return saveEntry(auth, kind, entry, key);
    },
    onSuccess: () => {
      // A later change back to an earlier value is a new change, with a new key.
      keys.current.clear();
      return queryClient.invalidateQueries({ queryKey: ['admin', 'list', kind] });
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });
}

const Failure = ({ error }: { error: Error | null }) =>
  error && !(error instanceof SignInRequiredError) ? (
    <p role="alert">The change was not saved. Try again.{referenceOf(error)}</p>
  ) : null;

function Entry(props: {
  auth: NotesAuth;
  kind: ListKind;
  entry: ListEntry;
  onGone: (message: string) => void;
}) {
  const { entry } = props;
  const save = useSave(props.auth, props.kind);
  const [name, setName] = useState(entry.name);

  function rename(event: FormEvent) {
    event.preventDefault();
    if (name.trim()) save.mutate({ ...entry, name: name.trim() });
  }

  return (
    <li className="card">
      <div className="entry-row">
        {entry.deleting ? (
          <p className="entry-name">{entry.name}</p>
        ) : (
          <form className="entry-row entry-form" onSubmit={rename}>
            <input
              aria-label={WORDS[props.kind].name}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" disabled={save.isPending}>
              Rename
            </button>
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => save.mutate({ ...entry, retired: !entry.retired })}
            >
              {entry.retired ? 'Restore' : 'Retire'}
            </button>
          </form>
        )}
        {entry.retired && <DeleteEntry {...props} />}
      </div>
      {entry.retired && (
        <p className="applicant-detail">
          {entry.deleting ? 'The delete is not finished.' : 'Retired'}
        </p>
      )}
      <Failure error={save.error} />
    </li>
  );
}

function EntryList(props: { auth: NotesAuth; kind: ListKind; mayChange: boolean }) {
  const { auth, kind } = props;
  const words = WORDS[kind];
  const list = useEntries(auth, kind);
  const save = useSave(auth, kind);
  const [name, setName] = useState('');
  // Kept until the entry is saved, so a second try cannot add it twice.
  const id = useRef<string>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const [gone, setGone] = useState('');

  function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !list.data || save.isPending) return;
    id.current ??= crypto.randomUUID();
    // A new year level goes after the ones there are.
    const order = Math.max(0, ...list.data.map((one) => one.order ?? 0)) + 1;
    save.mutate(
      {
        id: id.current,
        name: name.trim(),
        retired: false,
        ...(kind === 'year' ? { order } : {}),
      },
      {
        onSuccess: () => {
          id.current = undefined;
          setName('');
        },
      },
    );
  }

  return (
    <section className="entry-list" aria-labelledby={`${kind}-heading`}>
      <h2 ref={heading} id={`${kind}-heading`} tabIndex={-1}>
        {words.heading}
      </h2>
      <p role="status">{gone}</p>
      {list.isPending && <p className="muted">Loading…</p>}
      {list.error && <p role="alert">The lists could not be loaded.{referenceOf(list.error)}</p>}
      {list.data?.length === 0 && <p className="muted">None yet.</p>}
      {list.data && list.data.length > 0 && (
        <ul className="applicant-list">
          {list.data.map((entry) =>
            props.mayChange ? (
              // Starts again from what is saved after each change.
              <Entry
                key={`${entry.id} ${entry.name}`}
                auth={auth}
                kind={kind}
                entry={entry}
                onGone={(message) => {
                  setGone(message);
                  // The button that opened the dialog leaves with its entry.
                  heading.current?.focus();
                }}
              />
            ) : (
              <li key={entry.id} className="card">
                <p>{entry.name}</p>
                {entry.retired && <p className="applicant-detail">Retired</p>}
              </li>
            ),
          )}
        </ul>
      )}
      {props.mayChange && (
        <form className="entry-row" onSubmit={add}>
          <input
            aria-label={words.add}
            placeholder={words.add}
            maxLength={100}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              id.current = undefined;
            }}
          />
          <button type="submit" disabled={save.isPending || !list.data}>
            Add
          </button>
        </form>
      )}
      <Failure error={save.error} />
    </section>
  );
}

export function ClassesPage({ auth, mayChange }: { auth: NotesAuth; mayChange: boolean }) {
  return (
    <>
      <h1>Classes and year levels</h1>
      <EntryList auth={auth} kind="class" mayChange={mayChange} />
      <EntryList auth={auth} kind="year" mayChange={mayChange} />
    </>
  );
}
