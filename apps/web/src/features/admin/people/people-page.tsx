// The member list: by name, narrowed by status and role, or one exact address.
import { ROLES, STATUSES, type Role, type Status } from '@hs-ssom/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { getMembers, type MemberFilter } from '../../account/api.ts';
import type { NotesAuth } from '../../notes/api.ts';
import { referenceOf } from '../../notes/reference.ts';
import { ROLE_NAMES, STATUS_NAMES } from '../names.ts';
import '../admin.css';

export function PeoplePage({ auth }: { auth: NotesAuth }) {
  const [status, setStatus] = useState<Status>('approved');
  const [role, setRole] = useState<Role | ''>('');
  const [typed, setTyped] = useState('');
  const [email, setEmail] = useState('');
  const filter: MemberFilter = email ? { email } : { status, ...(role ? { role } : {}) };

  const list = useInfiniteQuery({
    queryKey: ['admin', 'people', filter],
    queryFn: ({ pageParam }) => getMembers(auth, filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const people = list.data?.pages.flatMap((page) => page.people);

  function find(event: FormEvent) {
    event.preventDefault();
    setEmail(typed.trim());
  }

  return (
    <>
      <h1>People</h1>
      <form className="admin-filters" onSubmit={find}>
        <label htmlFor="find-email">Email address</label>
        <input
          id="find-email"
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
      <div className="admin-filters">
        <label htmlFor="filter-status">Status</label>
        <select
          id="filter-status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as Status);
            setEmail('');
          }}
        >
          {STATUSES.map((one) => (
            <option key={one} value={one}>
              {STATUS_NAMES[one]}
            </option>
          ))}
        </select>
        <label htmlFor="filter-role">Role</label>
        <select
          id="filter-role"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as Role | '');
            setEmail('');
          }}
        >
          <option value="">All roles</option>
          {ROLES.map((one) => (
            <option key={one} value={one}>
              {ROLE_NAMES[one]}
            </option>
          ))}
        </select>
      </div>
      {list.isPending && <p className="muted">Loading people…</p>}
      {list.error && (
        <div>
          <p role="alert">The list could not be loaded.{referenceOf(list.error)}</p>
          <button type="button" onClick={() => void list.refetch()}>
            Retry
          </button>
        </div>
      )}
      {people?.length === 0 && !list.hasNextPage && <p className="muted">No one matches.</p>}
      {people && people.length > 0 && (
        <ul className="applicant-list">
          {people.map((person) => (
            <li key={person.userId} className="card">
              <p className="applicant-name">
                <Link to="/admin/people/$userId" params={{ userId: person.userId }}>
                  {person.name ?? person.email}
                </Link>
              </p>
              <p className="applicant-detail">{person.email}</p>
              <p className="applicant-detail">
                {[STATUS_NAMES[person.status], ...person.roles.map((one) => ROLE_NAMES[one])].join(
                  ' · ',
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <button
          type="button"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Load more
        </button>
      )}
    </>
  );
}
