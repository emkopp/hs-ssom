// The program and year placements of a student or teacher.
import type { ListEntry, Placement } from '@hs-ssom/shared';
import { useRef, useState, type FormEvent } from 'react';
import type { NotesAuth } from '../../notes/api.ts';
import { useEntries } from '../use-entries.ts';

/** Retired ones are offered only where they are already chosen. */
function Choice(props: {
  label: string;
  value: string;
  entries: ListEntry[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="entry-row">
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">Choose…</option>
        {props.entries
          .filter((one) => !one.retired || one.id === props.value)
          .map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
      </select>
    </label>
  );
}

export function PlacementForm(props: {
  auth: NotesAuth;
  held: Placement[];
  limit: number;
  busy: boolean;
  onSave: (placements: Placement[]) => void;
}) {
  const classes = useEntries(props.auth, 'class');
  const years = useEntries(props.auth, 'year');
  const nextRow = useRef(props.held.length);
  const [rows, setRows] = useState(() => props.held.map((one, row) => ({ ...one, row })));
  const [problem, setProblem] = useState<string>();

  const set = (row: number, value: Partial<Placement>) =>
    setRows(rows.map((one) => (one.row === row ? { ...one, ...value } : one)));

  function save(event: FormEvent) {
    event.preventDefault();
    if (rows.some((one) => !one.classId || !one.yearId)) {
      return setProblem('Choose a program and a year level.');
    }
    if (new Set(rows.map((one) => `${one.classId} ${one.yearId}`)).size !== rows.length) {
      return setProblem('Each placement can be given once.');
    }
    setProblem(undefined);
    props.onSave(rows.map(({ classId, yearId }) => ({ classId, yearId })));
  }

  return (
    <section aria-labelledby="placement-heading">
      <h2 id="placement-heading">Program and year</h2>
      {classes.data && years.data ? (
        <form onSubmit={save}>
          {rows.map((one) => (
            <div key={one.row} className="entry-row">
              <Choice
                label="Program"
                value={one.classId}
                entries={classes.data}
                onChange={(classId) => set(one.row, { classId })}
              />
              <Choice
                label="Year level"
                value={one.yearId}
                entries={years.data}
                onChange={(yearId) => set(one.row, { yearId })}
              />
              <button type="button" onClick={() => setRows(rows.filter((r) => r !== one))}>
                Remove
              </button>
            </div>
          ))}
          {problem && <p role="alert">{problem}</p>}
          <div className="entry-row">
            {rows.length < props.limit && (
              <button
                type="button"
                onClick={() =>
                  setRows([...rows, { classId: '', yearId: '', row: nextRow.current++ }])
                }
              >
                Add a placement
              </button>
            )}
            <button type="submit" disabled={props.busy}>
              Save placement
            </button>
          </div>
        </form>
      ) : classes.error || years.error ? (
        <p role="alert">The lists could not be loaded.</p>
      ) : (
        <p className="muted">Loading…</p>
      )}
    </section>
  );
}
