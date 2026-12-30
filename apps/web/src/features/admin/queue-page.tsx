// The approval queue: who is waiting, oldest first. Those who may change things approve
// with a role or decline; others only look.
import { ROLES, type Decision, type Queue, type Role } from '@hs-ssom/shared';
import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { decide, getQueue } from '../account/api.ts';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { ROLE_NAMES } from './names.ts';
import './admin.css';

const QUEUE_KEY = ['admin', 'queue'] as const;

/** One description of the list, for this page and for the count in the section's bar. */
export const queueOptions = (auth: NotesAuth) =>
  infiniteQueryOptions({
    queryKey: QUEUE_KEY,
    queryFn: ({ pageParam }) => getQueue(auth, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

type Person = Queue['people'][number];

function Applicant(props: {
  person: Person;
  auth: NotesAuth;
  mayDecide: boolean;
  onConflict: () => void;
}) {
  const { person, auth } = props;
  const queryClient = useQueryClient();
  const [role, setRole] = useState<Role>('guest');
  // One key for each choice, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  const send = useMutation({
    mutationFn: (choice: Decision) => {
      const id = JSON.stringify(choice);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return decide(auth, person.userId, choice, key);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUEUE_KEY }),
    onError(error) {
      if (error instanceof SignInRequiredError) return auth.signIn();
      if (error instanceof ApiError && error.status === 409) {
        props.onConflict();
        void queryClient.invalidateQueries({ queryKey: QUEUE_KEY });
      }
    },
  });
  const selectId = `role-${person.userId}`;
  const failed =
    send.error &&
    !(send.error instanceof ApiError && send.error.status === 409) &&
    !(send.error instanceof SignInRequiredError);

  return (
    <li className="applicant card">
      <p className="applicant-name">{person.name}</p>
      <p className="applicant-detail">{person.email}</p>
      <p className="applicant-detail">
        Asked{' '}
        <time dateTime={person.queuedAt}>
          {new Date(person.queuedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
        </time>
      </p>
      {props.mayDecide && (
        <div className="applicant-actions">
          <label htmlFor={selectId}>Role</label>
          <select id={selectId} value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((one) => (
              <option key={one} value={one}>
                {ROLE_NAMES[one]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={send.isPending}
            onClick={() => send.mutate({ version: person.version, decision: 'approve', role })}
          >
            Approve
          </button>
          <button
            type="button"
            disabled={send.isPending}
            onClick={() => send.mutate({ version: person.version, decision: 'decline' })}
          >
            Decline
          </button>
        </div>
      )}
      {failed && (
        <p role="alert">The decision was not saved. Try again.{referenceOf(send.error)}</p>
      )}
    </li>
  );
}

export function QueuePage({ auth, mayDecide }: { auth: NotesAuth; mayDecide: boolean }) {
  const [conflict, setConflict] = useState(false);
  const queue = useInfiniteQuery(queueOptions(auth));
  const people = queue.data?.pages.flatMap((page) => page.people);

  return (
    <>
      <h1>Approval requests</h1>
      {conflict && (
        <p role="alert">This request was changed by someone else. The list has been refreshed.</p>
      )}
      {queue.isPending && <p className="muted">Loading requests…</p>}
      {queue.error && (
        <div>
          <p role="alert">The requests could not be loaded.{referenceOf(queue.error)}</p>
          <button type="button" onClick={() => void queue.refetch()}>
            Retry
          </button>
        </div>
      )}
      {people?.length === 0 && !queue.hasNextPage && <p className="muted">No one is waiting.</p>}
      {people && people.length > 0 && (
        <ul className="applicant-list">
          {people.map((person) => (
            <Applicant
              key={person.userId}
              person={person}
              auth={auth}
              mayDecide={mayDecide}
              onConflict={() => setConflict(true)}
            />
          ))}
        </ul>
      )}
      {queue.hasNextPage && (
        <button
          type="button"
          disabled={queue.isFetchingNextPage}
          onClick={() => void queue.fetchNextPage()}
        >
          Load more
        </button>
      )}
    </>
  );
}
