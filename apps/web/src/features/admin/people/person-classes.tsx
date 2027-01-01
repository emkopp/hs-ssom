// "Classes" on one person's page: the built classes the person is in, and for those who may
// change things, removing one and adding one (docs/specs/024-class-builder).
import { ATTACH_AS, classLine, type AttachAs, type PersonDetail } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { getPersonClasses } from '../../account/api.ts';
import type { NotesAuth } from '../../notes/api.ts';
import { referenceOf } from '../../notes/reference.ts';
import { ROLE_NAMES } from '../names.ts';
import { memberProblem, useMemberChange } from '../use-member-change.ts';
import { inOrder, lineOf, useLists, useOfferings } from '../use-offerings.ts';

export const usePersonClasses = (auth: NotesAuth, userId: string) =>
  useQuery({
    queryKey: ['admin', 'person-classes', userId],
    queryFn: () => getPersonClasses(auth, userId),
  });

function AddToClass(props: {
  auth: NotesAuth;
  roles: AttachAs[];
  /** Each class with how the person is in it, if at all. */
  held: ReadonlyMap<string, AttachAs>;
  busy: boolean;
  onAdd: (offeringId: string, as: AttachAs) => void;
}) {
  const { auth, roles, held, busy } = props;
  const lists = useLists(auth);
  const classes = useOfferings(auth);
  const [offeringId, setOfferingId] = useState('');
  const [chosen, setChosen] = useState<AttachAs>(roles[0]!);
  const [problem, setProblem] = useState<string>();
  const as = roles.includes(chosen) ? chosen : roles[0]!;

  if (!lists.data || !classes.data) {
    return lists.error || classes.error ? (
      <p role="alert">The classes could not be loaded.</p>
    ) : (
      <p className="muted">Loading…</p>
    );
  }
  const known = lists.data;
  const offered = inOrder(known, classes.data.offerings).filter(
    (one) => !one.deleting && held.get(one.id) !== as,
  );

  function add(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!offered.some((one) => one.id === offeringId)) return setProblem('Choose a class.');
    setProblem(undefined);
    props.onAdd(offeringId, as);
    setOfferingId('');
  }

  return (
    <form className="class-form" onSubmit={add} noValidate aria-label="Add to a class">
      <label>
        Class
        <select value={offeringId} onChange={(e) => setOfferingId(e.target.value)}>
          <option value="">Choose…</option>
          {offered.map((one) => (
            <option key={one.id} value={one.id}>
              {one.title ? `${one.title} (${lineOf(known, one)})` : lineOf(known, one)}
            </option>
          ))}
        </select>
      </label>
      <label>
        As
        <select value={as} onChange={(e) => setChosen(e.target.value as AttachAs)}>
          {roles.map((one) => (
            <option key={one} value={one}>
              {ROLE_NAMES[one]}
            </option>
          ))}
        </select>
      </label>
      {problem && <p role="alert">{problem}</p>}
      {/* Not "disabled": that would take the focus from the button. */}
      <button type="submit" aria-disabled={busy}>
        Add to class
      </button>
    </form>
  );
}

export function PersonClassList(props: {
  auth: NotesAuth;
  person: PersonDetail;
  mayChange: boolean;
}) {
  const { auth, person, mayChange } = props;
  const query = usePersonClasses(auth, person.userId);
  const change = useMemberChange(auth);
  const classes = query.data;
  const roles =
    person.status === 'approved' ? ATTACH_AS.filter((one) => person.roles.includes(one)) : [];
  const { userId, version } = person;
  const problem = memberProblem(change.error);
  const done = change.isSuccess
    ? change.variables.as
      ? 'The person was added to the class.'
      : 'The person was removed from the class.'
    : '';

  return (
    <section className="entry-list" aria-labelledby="classes-heading">
      <h2 id="classes-heading">Classes</h2>
      {query.error ? (
        <p role="alert">The classes could not be loaded.{referenceOf(query.error)}</p>
      ) : !classes ? (
        <p className="muted">Loading…</p>
      ) : classes.length === 0 ? (
        <p className="muted">Not in any class.</p>
      ) : (
        <ul className="applicant-list">
          {classes.map((one) => {
            const name = one.title ?? classLine(one);
            return (
              <li key={one.id} className="card">
                <p className="applicant-name">
                  <Link to="/admin/classes/$offeringId" params={{ offeringId: one.id }}>
                    {name}
                  </Link>
                </p>
                {one.title && <p className="applicant-detail">{classLine(one)}</p>}
                <p className="applicant-detail">
                  {[ROLE_NAMES[one.as], one.closed && 'Closed'].filter(Boolean).join(' · ')}
                </p>
                {mayChange && (
                  <button
                    type="button"
                    aria-label={`Remove from ${name}`}
                    disabled={change.isPending}
                    onClick={() => change.mutate({ offeringId: one.id, userId, version })}
                  >
                    Remove
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mayChange && classes && roles.length > 0 && (
        <AddToClass
          auth={auth}
          roles={roles}
          held={new Map(classes.map((one) => [one.id, one.as]))}
          busy={change.isPending}
          onAdd={(offeringId, as) => change.mutate({ offeringId, userId, version, as })}
        />
      )}
      {/* Always there, so that what is put in it is spoken. */}
      <p role="status">{done}</p>
      {problem && <p role="alert">{problem}</p>}
    </section>
  );
}
