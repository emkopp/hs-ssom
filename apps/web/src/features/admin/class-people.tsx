// The people of one class: its teachers and students, adding and removing them, and copying the
// people of another class (docs/specs/024-class-builder/contracts/screens.md, part 2).
import type { AttachAs, ClassPeople, Offering } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { getClassPeople } from '../account/api.ts';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { AddMember } from './add-member.tsx';
import { CopyPeople } from './copy-people.tsx';
import { memberProblem, useMemberChange } from './use-member-change.ts';
import type { Lists } from './use-offerings.ts';

const GROUPS = [
  { as: 'teacher', title: 'Teachers', one: 'teacher', none: 'No teachers yet.' },
  { as: 'student', title: 'Students', one: 'student', none: 'No students yet.' },
] as const;

type Member = ClassPeople['people'][number];

export function ClassPeopleParts(props: {
  auth: NotesAuth;
  offering: Offering;
  lists: Lists;
  /** The other classes, to copy people from. */
  others: Offering[];
  mayChange: boolean;
}) {
  const { auth, offering, lists, others, mayChange } = props;
  const offeringId = offering.id;
  const query = useQuery({
    queryKey: ['admin', 'class-people', offeringId],
    queryFn: () => getClassPeople(auth, offeringId),
  });
  const change = useMemberChange(auth);
  /** Which of the two lists of people to choose from is open. */
  const [adding, setAdding] = useState<AttachAs>();
  const [done, setDone] = useState('');
  const people = query.data?.people;
  const inClass = new Set(people?.map((one) => one.userId));
  // Nobody can be added to a class that is being deleted.
  const open = mayChange && !offering.deleting;
  const problem = memberProblem(change.error);

  function apply(member: { userId: string; version: number }, as: AttachAs | undefined) {
    const { userId, version } = member;
    setDone('');
    change.mutate(
      { offeringId, userId, version, ...(as ? { as } : {}) },
      { onSuccess: () => setDone(as ? 'The person was added.' : 'The person was removed.') },
    );
  }

  const card = (person: Member) => {
    const name = person.name ?? person.email;
    return (
      <li key={person.userId} className="card">
        <p className="applicant-name">
          <Link to="/admin/people/$userId" params={{ userId: person.userId }}>
            {name}
          </Link>
        </p>
        <p className="applicant-detail">{person.email}</p>
        {person.status === 'suspended' && <p className="applicant-detail">Suspended</p>}
        {mayChange && (
          <button
            type="button"
            aria-label={`Remove ${name}`}
            disabled={change.isPending}
            onClick={() => apply(person, undefined)}
          >
            Remove
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      {query.error && (
        <p role="alert">The people of this class could not be loaded.{referenceOf(query.error)}</p>
      )}
      {/* Always there, so that what is put in it is spoken. */}
      <p role="status">{done}</p>
      {problem && <p role="alert">{problem}</p>}
      {GROUPS.map(({ as, title, one, none }) => {
        const held = people?.filter((person) => person.as === as);
        return (
          <section key={as} className="entry-list" aria-labelledby={`people-${as}`}>
            <h2 id={`people-${as}`}>{title}</h2>
            {!held ? (
              !query.error && <p className="muted">Loading…</p>
            ) : held.length === 0 ? (
              <p className="muted">{none}</p>
            ) : (
              <ul className="applicant-list">{held.map(card)}</ul>
            )}
            {open && held && (
              <button
                type="button"
                aria-expanded={adding === as}
                onClick={() => setAdding(adding === as ? undefined : as)}
              >
                Add a {one}
              </button>
            )}
            {open && held && adding === as && (
              <AddMember
                auth={auth}
                as={as}
                inClass={inClass}
                busy={change.isPending}
                onAdd={(person) => apply(person, as)}
              />
            )}
          </section>
        );
      })}
      {open && others.length > 0 && (
        <CopyPeople auth={auth} offeringId={offeringId} lists={lists} others={others} />
      )}
    </>
  );
}
