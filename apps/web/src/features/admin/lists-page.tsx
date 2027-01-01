// The lists that a class is built from: programs, year levels, terms, and groups. Entries are
// added, renamed, ordered, and retired. A retired one that no class uses can also be deleted
// for good (docs/specs/013-class-cleanup and docs/specs/024-class-builder).
import { LIST_KINDS, type ListEntry, type ListKind } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { saveEntry } from '../account/api.ts';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { DeleteEntry } from './delete-entry.tsx';
import { DeleteOption } from './delete-option.tsx';
import { useEntries } from './use-entries.ts';
import './admin.css';

const WORDS: Record<ListKind, { heading: string; add: string; name: string }> = {
  class: { heading: 'Programs', add: 'New program', name: 'Program name' },
  year: { heading: 'Year levels', add: 'New year level', name: 'Year level name' },
  term: { heading: 'Terms', add: 'New term', name: 'Term name' },
  group: { heading: 'Groups', add: 'New group', name: 'Group name' },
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
  /** Moves it one place up or down. Left out where there is nowhere to go. */
  up?: (() => void) | undefined;
  down?: (() => void) | undefined;
  /** Whether the list has an order to change at all. */
  ordered: boolean;
  moving: boolean;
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
        {props.ordered && !entry.deleting && (
          <>
            <button
              type="button"
              aria-label={`Move ${entry.name} up`}
              disabled={!props.up || props.moving}
              onClick={props.up}
            >
              Up
            </button>
            <button
              type="button"
              aria-label={`Move ${entry.name} down`}
              disabled={!props.down || props.moving}
              onClick={props.down}
            >
              Down
            </button>
          </>
        )}
        {entry.retired &&
          (props.kind === 'class' || props.kind === 'year' ? (
            <DeleteEntry
              auth={props.auth}
              kind={props.kind}
              entry={entry}
              listKey={['admin', 'list', props.kind]}
              onGone={props.onGone}
            />
          ) : (
            <DeleteOption auth={props.auth} kind={props.kind} entry={entry} onGone={props.onGone} />
          ))}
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
  const queryClient = useQueryClient();
  // One save for each entry whose place changes, one after another.
  const reorder = useMutation({
    mutationFn: async (entries: ListEntry[]) => {
      for (const [at, entry] of entries.entries()) {
        if (entry.order === at + 1) continue;
        await saveEntry(auth, kind, { ...entry, order: at + 1 }, crypto.randomUUID());
      }
    },
    // Loaded again also after a failure, which may have saved some of them.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin', 'list', kind] }),
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });

  /** The change that swaps an entry with its neighbour, if it has one there. */
  function moveOf(all: ListEntry[], from: number, by: 1 | -1) {
    const other = all[from + by];
    // One that is being deleted cannot be saved.
    if (!other || all.some((one) => one.deleting)) return undefined;
    const next = [...all];
    next[from + by] = all[from]!;
    next[from] = other;
    return () => reorder.mutate(next);
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !list.data || save.isPending) return;
    id.current ??= crypto.randomUUID();
    // A new entry goes after the ones there are. A program is given a place only once the
    // programs have places, because pages loaded before refuse one (research D7).
    const order = Math.max(0, ...list.data.map((one) => one.order ?? 0)) + 1;
    const placed = kind !== 'class' || list.data.some((one) => one.order !== undefined);
    save.mutate(
      {
        id: id.current,
        name: name.trim(),
        retired: false,
        ...(placed ? { order } : {}),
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
          {list.data.map((entry, at, all) =>
            props.mayChange ? (
              // Starts again from what is saved after each change.
              <Entry
                key={`${entry.id} ${entry.name}`}
                auth={auth}
                kind={kind}
                entry={entry}
                ordered={all.length > 1}
                up={moveOf(all, at, -1)}
                down={moveOf(all, at, 1)}
                moving={reorder.isPending}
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
      <Failure error={reorder.error} />
    </section>
  );
}

export function ListsPage({ auth, mayChange }: { auth: NotesAuth; mayChange: boolean }) {
  return (
    <>
      <h1>Lists</h1>
      {LIST_KINDS.map((kind) => (
        <EntryList key={kind} auth={auth} kind={kind} mayChange={mayChange} />
      ))}
    </>
  );
}
