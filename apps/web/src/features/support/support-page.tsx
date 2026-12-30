// The Support page: starting a support session (view as a role, or as one person found by their
// address), for those who may. Who may not, and may see the architecture, gets the way there;
// for the others the section's bar has it.
import { ROLES, supportTarget, type Ability, type Role, type SessionTarget } from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState, type FormEvent } from 'react';
import { getMembers } from '../account/api.ts';
import { ROLE_NAMES, STATUS_NAMES } from '../admin/names.ts';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { startSession } from './api.ts';
import { refreshView } from './refresh-view.ts';
import '../admin/admin.css';

export function SupportPage(props: { auth: NotesAuth; abilities: readonly Ability[] }) {
  const { auth, abilities } = props;
  if (abilities.includes('support.impersonate')) {
    return (
      <>
        <h1>View as someone</h1>
        <ViewTools auth={auth} />
      </>
    );
  }
  return (
    <>
      <h1>Support</h1>
      {abilities.includes('architecture.view') && (
        <>
          <h2>
            <Link to="/support/architecture">Architecture</Link>
          </h2>
          <p>See how this site is built, in diagrams you can explore.</p>
        </>
      )}
    </>
  );
}

function ViewTools({ auth }: { auth: NotesAuth }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState<Role>('guest');
  const [typed, setTyped] = useState('');
  const [email, setEmail] = useState('');
  // One key for each target, so that trying again cannot start twice.
  const keys = useRef(new Map<string, string>());
  const start = useMutation({
    mutationFn: (target: SessionTarget) => {
      const id = JSON.stringify(target);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return startSession(auth, target, key);
    },
    onSuccess: () => refreshView(queryClient),
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });
  const search = useQuery({
    queryKey: ['admin', 'people', { email }],
    queryFn: () => getMembers(auth, { email }, null),
    enabled: email !== '',
  });
  const person = search.data?.people[0];

  function find(event: FormEvent) {
    event.preventDefault();
    setEmail(typed.trim());
  }

  return (
    <>
      <h2>View as a role</h2>
      <div className="admin-filters">
        <label htmlFor="view-role">Role</label>
        <select id="view-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {ROLES.map((one) => (
            <option key={one} value={one}>
              {ROLE_NAMES[one]}
            </option>
          ))}
        </select>
        <button type="button" disabled={start.isPending} onClick={() => start.mutate({ role })}>
          View as this role
        </button>
      </div>
      <h2>View as a person</h2>
      <form className="admin-filters" onSubmit={find}>
        <label htmlFor="view-email">Email address</label>
        <input
          id="view-email"
          type="text"
          inputMode="email"
          autoComplete="off"
          maxLength={254}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button type="submit">Find</button>
      </form>
      {search.error && <p role="alert">The list could not be loaded.{referenceOf(search.error)}</p>}
      {search.data && !person && <p className="muted">No one matches.</p>}
      {person && (
        <div className="card">
          <p className="applicant-name">{person.name ?? person.email}</p>
          <p className="applicant-detail">{person.email}</p>
          <p className="applicant-detail">
            {[STATUS_NAMES[person.status], ...person.roles.map((one) => ROLE_NAMES[one])].join(
              ' · ',
            )}
          </p>
          {supportTarget(person) ? (
            <button
              type="button"
              disabled={start.isPending}
              onClick={() => start.mutate({ userId: person.userId })}
            >
              View as this person
            </button>
          ) : (
            <p className="muted">
              {person.roles.some((one) => one === 'administrator' || one === 'support')
                ? 'Administrators and support cannot be viewed.'
                : 'Only approved or suspended people can be viewed.'}
            </p>
          )}
        </div>
      )}
      {start.error && !(start.error instanceof SignInRequiredError) && (
        <p role="alert">The view was not started. Try again.{referenceOf(start.error)}</p>
      )}
    </>
  );
}
