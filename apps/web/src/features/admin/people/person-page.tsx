// One person: their roles and status, and who changed what. Those who may change things
// can; others only look.
import {
  placementLimit,
  ROLES,
  type ChangeAction,
  type Placement,
  type PersonDetail,
  type Role,
} from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState, type FormEvent } from 'react';
import { changePerson, getPerson, type PersonChange } from '../../account/api.ts';
import { ME_KEY } from '../../account/use-me.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../../notes/api.ts';
import { referenceOf } from '../../notes/reference.ts';
import { ROLE_NAMES, STATUS_NAMES } from '../names.ts';
import { usePlacementNames } from '../use-entries.ts';
import { usePlacementsUsed } from '../use-offerings.ts';
import { PersonClassList } from './person-classes.tsx';
import { Completions } from './completions.tsx';
import { PlacementForm } from './placement-form.tsx';
import { PersonHead, PersonLinks } from './profile.tsx';
import '../admin.css';

const ACTION_NAMES: Record<ChangeAction, string> = {
  approve: 'Approved',
  decline: 'Declined',
  roles: 'Roles changed',
  suspend: 'Suspended',
  restore: 'Restored',
  placements: 'Placement changed',
  'make-administrator': 'Made administrator',
  'impersonate-start': 'Support view started',
  'impersonate-end': 'Support view stopped',
  'view-start': 'Role view started',
  'view-end': 'Role view stopped',
  'joined-with-provider': 'Joined with Amazon',
  'link-provider': 'Connected Amazon sign-in',
  'completion-add': 'Completion recorded',
  'completion-remove': 'Completion removed',
  'picture-remove': 'Picture removed',
  'link-remove': 'Link removed',
  'class-add': 'Added to a class',
  'class-remove': 'Removed from a class',
};

const roleList = (roles: Role[]) => roles.map((one) => ROLE_NAMES[one]).join(', ');

function RolesForm(props: {
  roles: Role[];
  busy: boolean;
  onSave: (roles: Role[]) => void;
  onNone: () => void;
}) {
  const [chosen, setChosen] = useState(props.roles);

  function save(event: FormEvent) {
    event.preventDefault();
    if (chosen.length === 0) return props.onNone();
    // In the usual order, whatever order the boxes were ticked in.
    props.onSave(ROLES.filter((one) => chosen.includes(one)));
  }

  return (
    <form className="role-form" onSubmit={save}>
      <fieldset>
        <legend>Roles</legend>
        {ROLES.map((role) => (
          <label key={role}>
            <input
              type="checkbox"
              checked={chosen.includes(role)}
              onChange={(e) =>
                setChosen(
                  e.target.checked ? [...chosen, role] : chosen.filter((one) => one !== role),
                )
              }
            />
            {ROLE_NAMES[role]}
          </label>
        ))}
      </fieldset>
      <button type="submit" disabled={props.busy}>
        Save roles
      </button>
    </form>
  );
}

/** Back to the list, in every state of the page. */
const wayBack = (
  <Link to="/admin/people" className="way-back">
    ← People
  </Link>
);

function Controls(props: { person: PersonDetail; auth: NotesAuth }) {
  const { person, auth } = props;
  const placementsUsed = usePlacementsUsed(auth);
  const queryClient = useQueryClient();
  const [role, setRole] = useState<Role>('guest');
  const [none, setNone] = useState(false);
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  const send = useMutation({
    mutationFn: (change: PersonChange) => {
      const id = JSON.stringify(change);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return changePerson(auth, person.userId, change, key);
    },
    // The change may be to the caller's own account.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
      ]),
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
      if (error instanceof ApiError && error.code === 'conflict') {
        void queryClient.invalidateQueries({ queryKey: ['admin'] });
      }
    },
  });

  const start = (change: PersonChange) => {
    setNone(false);
    send.mutate(change);
  };
  const { version, status } = person;
  const member = status === 'approved' || status === 'suspended';
  const code = send.error instanceof ApiError ? send.error.code : undefined;

  return (
    <>
      {member && (
        <>
          <RolesForm
            // Starts again from what is saved after each change.
            key={version}
            roles={person.roles}
            busy={send.isPending}
            onSave={(roles) => start({ to: 'roles', body: { version, roles } })}
            onNone={() => setNone(true)}
          />
          <button
            type="button"
            disabled={send.isPending}
            onClick={() =>
              start({
                to: 'status',
                body: { version, status: status === 'approved' ? 'suspended' : 'approved' },
              })
            }
          >
            {status === 'approved' ? 'Suspend' : 'Restore access'}
          </button>
        </>
      )}
      {member && placementsUsed && placementLimit(person.roles) > 0 && (
        <PlacementForm
          key={`placements-${version}`}
          auth={auth}
          held={person.placements}
          limit={placementLimit(person.roles)}
          busy={send.isPending}
          onSave={(placements) => start({ to: 'placements', body: { version, placements } })}
        />
      )}
      {(status === 'waiting' || status === 'declined') && (
        <div className="applicant-actions">
          <label htmlFor="approve-role">Role</label>
          <select id="approve-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((one) => (
              <option key={one} value={one}>
                {ROLE_NAMES[one]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={send.isPending}
            onClick={() => start({ to: 'decision', body: { version, decision: 'approve', role } })}
          >
            Approve
          </button>
          {status === 'waiting' && (
            <button
              type="button"
              disabled={send.isPending}
              onClick={() => start({ to: 'decision', body: { version, decision: 'decline' } })}
            >
              Decline
            </button>
          )}
        </div>
      )}
      {none ? (
        <p role="alert">Choose at least one role.</p>
      ) : code === 'last_administrator' ? (
        <p role="alert">The last administrator cannot be removed or suspended.</p>
      ) : code === 'courses_moving' ? (
        <p role="alert">Courses are being moved. Placements cannot be changed now.</p>
      ) : code === 'conflict' ? (
        <p role="alert">This person was changed by someone else. The page has been refreshed.</p>
      ) : send.error && !(send.error instanceof SignInRequiredError) ? (
        <p role="alert">The change was not saved. Try again.{referenceOf(send.error)}</p>
      ) : null}
    </>
  );
}

export function PersonPage(props: { auth: NotesAuth; userId: string; mayChange: boolean }) {
  const { auth, userId } = props;
  const query = useQuery({
    queryKey: ['admin', 'person', userId],
    queryFn: () => getPerson(auth, userId),
  });
  const person = query.data;
  const placed = Boolean(
    person?.placements.length || person?.changes.some((one) => one.action === 'placements'),
  );
  const nameOf = usePlacementNames(auth, placed);
  const placementList = (all: Placement[] = []) => all.map(nameOf).join('; ') || 'none';

  if (!person) {
    return (
      <>
        {wayBack}
        <h1>People</h1>
        {query.error ? (
          <div>
            <p role="alert">This person could not be loaded.{referenceOf(query.error)}</p>
            <button type="button" onClick={() => void query.refetch()}>
              Retry
            </button>
          </div>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </>
    );
  }

  return (
    <>
      {wayBack}
      <PersonHead
        // Another person's page begins anew.
        key={person.userId}
        auth={auth}
        person={person}
        mayChange={props.mayChange}
        onRenewPicture={() => void query.refetch({ cancelRefetch: false })}
      />
      <p>
        Status: {STATUS_NAMES[person.status]}
        {!props.mayChange && person.roles.length > 0 && ` · Roles: ${roleList(person.roles)}`}
      </p>
      {!props.mayChange && person.placements.length > 0 && (
        <p>Program and year: {placementList(person.placements)}</p>
      )}
      {props.mayChange && <Controls person={person} auth={auth} />}
      <PersonClassList
        key={`classes-${person.userId}`}
        auth={auth}
        person={person}
        mayChange={props.mayChange}
      />
      <Completions auth={auth} person={person} mayChange={props.mayChange} />
      <PersonLinks
        key={`links-${person.userId}`}
        auth={auth}
        person={person}
        mayChange={props.mayChange}
      />
      <h2>History</h2>
      {person.changes.length === 0 ? (
        <p className="muted">Nothing has been changed.</p>
      ) : (
        <ul className="applicant-list">
          {person.changes.map((change) => (
            <li key={change.at} className="card">
              <p>
                {ACTION_NAMES[change.action]} by {change.by ?? 'the owner'}
              </p>
              <p className="applicant-detail">
                <time dateTime={change.at}>
                  {new Date(change.at).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
                {change.action === 'placements'
                  ? ` · Program and year: ${placementList(change.after.placements)}`
                  : change.class
                    ? ` · Class: ${change.class.name} (${ROLE_NAMES[change.class.as]})`
                    : // A support view changes nothing about the person.
                      !/-(start|end)$/.test(change.action) &&
                      change.after.roles.length > 0 &&
                      ` · Roles: ${roleList(change.after.roles)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
