// The form that builds or changes a class (docs/specs/024-class-builder/contracts/screens.md).
import {
  CLASS_TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  type ListEntry,
  type Offering,
  type SaveOffering,
} from '@hs-ssom/shared';
import { useState, type FormEvent } from 'react';
import type { Lists } from './use-offerings.ts';

/** What the form sends, apart from whether the class is closed and its version. */
export type ClassFields = Omit<SaveOffering, 'closed' | 'version'>;

/** Retired values are offered only where the class has them already. */
const offered = (list: ListEntry[], held: string | undefined) =>
  list.filter((one) => (!one.retired && !one.deleting) || one.id === held);

function Choice(props: {
  label: string;
  value: string;
  entries: ListEntry[];
  /** What choosing nothing is called. */
  none: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">{props.none}</option>
        {props.entries.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ClassForm(props: {
  lists: Lists;
  /** Nothing for a new class. */
  held?: Offering | undefined;
  busy: boolean;
  onSave: (fields: ClassFields) => void;
}) {
  const { lists, held, busy } = props;
  const [programId, setProgramId] = useState(held?.programId ?? '');
  const [yearId, setYearId] = useState(held?.yearId ?? '');
  const [termId, setTermId] = useState(held?.termId ?? '');
  const [groupId, setGroupId] = useState(held?.groupId ?? '');
  const [title, setTitle] = useState(held?.title ?? '');
  const [description, setDescription] = useState(held?.description ?? '');
  const [notes, setNotes] = useState(held?.notes ?? '');
  const [problem, setProblem] = useState<string>();
  // No screen asks for a group while there is none to choose (FR-001).
  const groups = offered(lists.groups, held?.groupId);

  function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!programId || !yearId || !termId) {
      return setProblem('Choose a program, a year level, and a term.');
    }
    setProblem(undefined);
    props.onSave({
      programId,
      yearId,
      termId,
      ...(groupId ? { groupId } : {}),
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(description.trim() ? { description } : {}),
      ...(notes.trim() ? { notes } : {}),
    });
  }

  return (
    <form className="class-form" onSubmit={save} noValidate>
      <Choice
        label="Program"
        none="Choose…"
        value={programId}
        entries={offered(lists.programs, held?.programId)}
        onChange={setProgramId}
      />
      <Choice
        label="Year level"
        none="Choose…"
        value={yearId}
        entries={offered(lists.years, held?.yearId)}
        onChange={setYearId}
      />
      <Choice
        label="Term"
        none="Choose…"
        value={termId}
        entries={offered(lists.terms, held?.termId)}
        onChange={setTermId}
      />
      {groups.length > 0 && (
        <Choice
          label="Group (optional)"
          none="None"
          value={groupId}
          entries={groups}
          onChange={setGroupId}
        />
      )}
      <label>
        Title (optional)
        <input
          value={title}
          maxLength={TITLE_MAX_LENGTH}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Description (optional)
        <textarea
          rows={4}
          value={description}
          maxLength={CLASS_TEXT_MAX_LENGTH}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label>
        Notes (optional)
        <textarea
          rows={4}
          value={notes}
          maxLength={CLASS_TEXT_MAX_LENGTH}
          aria-describedby="notes-who"
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <p id="notes-who" className="applicant-detail">
        Only administrators and this class&apos;s teachers see notes.
      </p>
      {problem && <p role="alert">{problem}</p>}
      {/* Not "disabled": that would take the focus from the button. */}
      <button type="submit" aria-disabled={busy}>
        Save
      </button>
    </form>
  );
}
