// Choosing a person to add to a class as a teacher or a student: approved people with that
// role by name, or one found by exact email address.
import type { AttachAs, MemberList } from '@hs-ssom/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { getMembers } from '../account/api.ts';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';

type Found = MemberList['people'][number];

export function AddMember(props: {
  auth: NotesAuth;
  as: AttachAs;
  /** Who is in the class already, as either. */
  inClass: ReadonlySet<string>;
  busy: boolean;
  onAdd: (person: Found) => void;
}) {
  const { auth, as, inClass, busy, onAdd } = props;
  const [typed, setTyped] = useState('');
  const [email, setEmail] = useState('');
  const filter = { status: 'approved', role: as } as const;
  const list = useInfiniteQuery({
    queryKey: ['admin', 'people', filter],
    queryFn: ({ pageParam }) => getMembers(auth, filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !email,
  });
  const search = useQuery({
    queryKey: ['admin', 'people', { email }],
    queryFn: () => getMembers(auth, { email }, null),
    enabled: email !== '',
  });

  function find(event: FormEvent) {
    event.preventDefault();
    setEmail(typed.trim());
  }

  const error = email ? search.error : list.error;
  const all = email ? search.data?.people : list.data?.pages.flatMap((page) => page.people);
  const people = all?.filter((one) => !inClass.has(one.userId));
  const may = (one: Found) => one.status === 'approved' && one.roles.includes(as);

  return (
    <div className="add-member">
      <form className="admin-filters" onSubmit={find}>
        <label htmlFor={`find-${as}`}>Email address</label>
        <input
          id={`find-${as}`}
          type="text"
          inputMode="email"
          autoComplete="off"
          maxLength={254}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            // Emptying the box brings the list back.
            if (e.target.value.trim() === '') setEmail('');
          }}
        />
        <button type="submit">Find</button>
      </form>
      {error ? (
        <p role="alert">The people could not be loaded.{referenceOf(error)}</p>
      ) : !people ? (
        <p className="muted">Loading people…</p>
      ) : (
        <>
          {people.length === 0 && (email || !list.hasNextPage) && (
            <p className="muted">
              {email && all?.length ? 'This person is already in the class.' : 'No one to add.'}
            </p>
          )}
          <ul className="applicant-list">
            {people.map((person) => (
              <li key={person.userId} className="card">
                <p className="applicant-name">{person.name ?? person.email}</p>
                <p className="applicant-detail">{person.email}</p>
                {may(person) ? (
                  <button type="button" disabled={busy} onClick={() => onAdd(person)}>
                    Add {person.name ?? person.email}
                  </button>
                ) : (
                  <p className="applicant-detail">Not an approved {as}.</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {!email && list.hasNextPage && (
        <button
          type="button"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Load more
        </button>
      )}
    </div>
  );
}
