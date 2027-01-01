// "Completed" on one person's page: what was noted, and for those who may change things, the
// form that records another and a way to remove one
// (docs/specs/023-account-and-navigation/contracts/screens.md "One Person, in Admin").
import type { Completion, ListEntry, PersonDetail, Placement } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { CompletionCard, completionName } from '../../../ui/completion-card.tsx';
import { today } from '../../../ui/dates.ts';
import { addCompletion, removeCompletion, type NewCompletion } from '../../account/api.ts';
import { ME_KEY } from '../../account/use-me.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../../notes/api.ts';
import { referenceOf } from '../../notes/reference.ts';
import { useEntries } from '../use-entries.ts';
import { useOfferings } from '../use-offerings.ts';
import { usePersonClasses } from './person-classes.tsx';
import '../../../styles/account-part.css';

type Change = { add: NewCompletion } | { remove: string; version: number };

/** Retired ones stand last, because people completed them too. */
function Choice(props: {
  label: string;
  value: string;
  entries: ListEntry[];
  onChange: (value: string) => void;
}) {
  const sorted = [...props.entries].sort((a, b) => Number(a.retired) - Number(b.retired));
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">Choose…</option>
        {sorted.map((one) => (
          <option key={one.id} value={one.id}>
            {one.retired ? `${one.name} (retired)` : one.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * The program and year of the person's one place: their one placement, or once the old courses
 * have moved, their one class. "loading" until that is known.
 */
function useOwnPlace(auth: NotesAuth, person: PersonDetail) {
  const offerings = useOfferings(auth);
  const classes = usePersonClasses(auth, person.userId);
  if (offerings.isPending || classes.isPending) return 'loading';
  if (offerings.data?.move !== 'moved') {
    return person.placements.length === 1 ? person.placements[0] : undefined;
  }
  const only = classes.data?.length === 1 ? classes.data[0] : undefined;
  const found = only && offerings.data.offerings.find((one) => one.id === only.id);
  return found && { classId: found.programId, yearId: found.yearId };
}

function RecordForm(props: {
  auth: NotesAuth;
  busy: boolean;
  /** Their own program and year, if they have exactly one, so that most need one press. */
  own: Placement | undefined;
  onRecord: (completion: Omit<NewCompletion, 'version'>) => void;
  onProblem: () => void;
}) {
  const { auth, own, busy } = props;
  const classes = useEntries(auth, 'class');
  const years = useEntries(auth, 'year');
  const [classId, setClassId] = useState(own?.classId ?? '');
  const [yearId, setYearId] = useState(own?.yearId ?? '');
  const [date, setDate] = useState(today);
  const [semester, setSemester] = useState('');
  const [problem, setProblem] = useState<string>();

  function record(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const wrong =
      !classId || !yearId
        ? 'Choose a program and a year level.'
        : !/^\d{4}-\d{2}-\d{2}$/.test(date)
          ? 'Choose a date.'
          : date > today()
            ? 'The date cannot be after today.'
            : undefined;
    setProblem(wrong);
    if (wrong) return props.onProblem();
    const name = semester.trim();
    props.onRecord({ classId, yearId, date, ...(name ? { semester: name } : {}) });
  }

  if (!classes.data || !years.data) {
    return classes.error || years.error ? (
      <p role="alert">The lists could not be loaded.</p>
    ) : (
      <p className="muted">Loading…</p>
    );
  }
  return (
    // The page says what is wrong itself, in the same words in every browser.
    <form onSubmit={record} noValidate>
      <Choice label="Program" value={classId} entries={classes.data} onChange={setClassId} />
      <Choice label="Year level" value={yearId} entries={years.data} onChange={setYearId} />
      <label>
        Date completed
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Semester (optional)
        <input
          value={semester}
          maxLength={40}
          aria-describedby="semester-example"
          onChange={(e) => setSemester(e.target.value)}
        />
      </label>
      <p id="semester-example" className="applicant-detail">
        Such as Fall 2026
      </p>
      {problem && <p role="alert">{problem}</p>}
      {/* Not "disabled": that would take the focus from the button. */}
      <button type="submit" aria-disabled={busy}>
        Record completion
      </button>
    </form>
  );
}

export function Completions(props: { auth: NotesAuth; person: PersonDetail; mayChange: boolean }) {
  const { auth, person, mayChange } = props;
  const queryClient = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  const send = useMutation({
    mutationFn: (change: Change) => {
      const id = JSON.stringify(change);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return 'add' in change
        ? addCompletion(auth, person.userId, change.add, key)
        : removeCompletion(auth, person.userId, change.remove, change.version, key);
    },
    // The change may be to the caller's own account.
    onSuccess: async (_result, change) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
      ]);
      // What was pressed is gone with the completion.
      if ('remove' in change) heading.current?.focus();
    },
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
      if (error instanceof ApiError && error.code === 'conflict') {
        void queryClient.invalidateQueries({ queryKey: ['admin'] });
      }
    },
  });

  const { version } = person;
  const own = useOwnPlace(auth, person);
  const list: Completion[] = person.completions ?? [];
  const code = send.error instanceof ApiError ? send.error.code : undefined;
  const done = send.isSuccess
    ? 'add' in send.variables
      ? 'The completion is recorded.'
      : 'The completion was removed.'
    : '';

  return (
    <section className="account-part" aria-labelledby="completed-heading">
      <h2 id="completed-heading" ref={heading} tabIndex={-1}>
        Completed
      </h2>
      {list.length === 0 ? (
        <p className="muted">No completions yet.</p>
      ) : (
        <ul className="done-list">
          {list.map((one) => (
            <CompletionCard key={one.id} completion={one}>
              {mayChange && (
                <button
                  type="button"
                  aria-label={`Remove ${completionName(one)}`}
                  disabled={send.isPending}
                  onClick={() => send.mutate({ remove: one.id, version })}
                >
                  Remove
                </button>
              )}
            </CompletionCard>
          ))}
        </ul>
      )}
      {mayChange && person.status === 'approved' && own !== 'loading' && (
        <RecordForm
          auth={auth}
          own={own}
          busy={send.isPending}
          onRecord={(completion) => send.mutate({ add: { version, ...completion } })}
          onProblem={() => send.reset()}
        />
      )}
      {/* Always there, so that what is put in it is spoken. */}
      <p role="status">{done}</p>
      {code === 'already_recorded' ? (
        <p role="alert">This completion is already recorded.</p>
      ) : code === 'conflict' ? (
        <p role="alert">This person was changed by someone else. The page has been refreshed.</p>
      ) : send.error && !(send.error instanceof SignInRequiredError) ? (
        <p role="alert">The change was not saved. Try again.{referenceOf(send.error)}</p>
      ) : null}
    </section>
  );
}
