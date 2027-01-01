// "Copy people from another class": who would be added, who is here already, and who is left
// out. Nothing changes until "Add these people".
import {
  MAX_CLASSES_PER_PERSON,
  type ClassPerson,
  type LeftOutReason,
  type Offering,
} from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { copyPeople, previewCopy } from '../account/api.ts';
import { ME_KEY } from '../account/use-me.ts';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { ROLE_NAMES } from './names.ts';
import { inOrder, lineOf, type Lists } from './use-offerings.ts';

const REASONS: Record<LeftOutReason, string> = {
  not_approved: 'Not approved now',
  role_lost: 'No longer has that role',
  too_many_classes: `Already in ${MAX_CLASSES_PER_PERSON} classes`,
  class_full: 'This class is full',
};

function People(props: { title: string; people: (ClassPerson & { reason?: LeftOutReason })[] }) {
  if (props.people.length === 0) return null;
  return (
    <>
      <h3>{props.title}</h3>
      <ul className="applicant-list">
        {props.people.map((person) => (
          <li key={person.userId} className="card">
            <p className="applicant-name">{person.name ?? person.email}</p>
            <p className="applicant-detail">
              {[ROLE_NAMES[person.as], person.reason && REASONS[person.reason]]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

export function CopyPeople(props: {
  auth: NotesAuth;
  offeringId: string;
  lists: Lists;
  others: Offering[];
}) {
  const { auth, offeringId, lists, others } = props;
  const queryClient = useQueryClient();
  const [from, setFrom] = useState('');
  // One key for each request, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  const preview = useQuery({
    queryKey: ['admin', 'copy', offeringId, from],
    queryFn: () => previewCopy(auth, offeringId, from),
    enabled: from !== '',
  });
  const copy = useMutation({
    mutationFn: (body: { from: string; userIds: string[] }) => {
      const sent = JSON.stringify(body);
      const key = keys.current.get(sent) ?? crypto.randomUUID();
      keys.current.set(sent, key);
      return copyPeople(auth, offeringId, body, key);
    },
    // After a failure too: some people may have been added.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
      ]),
    onSuccess: () => keys.current.clear(),
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });
  const added = copy.data?.added.length;

  return (
    <section className="entry-list" aria-labelledby="copy-heading">
      <h2 id="copy-heading">Copy people from another class</h2>
      <div className="class-form">
        <label>
          Class to copy from
          <select
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              copy.reset();
            }}
          >
            <option value="">Choose…</option>
            {inOrder(lists, others).map((one) => (
              <option key={one.id} value={one.id}>
                {one.title ? `${one.title} (${lineOf(lists, one)})` : lineOf(lists, one)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p role="status">
        {added === undefined ? '' : `${added} ${added === 1 ? 'person was' : 'people were'} added.`}
      </p>
      {copy.error && !(copy.error instanceof SignInRequiredError) && (
        <p role="alert">
          Some people may have been added. Press again to add the rest.{referenceOf(copy.error)}
        </p>
      )}
      {preview.error && (
        <p role="alert">The people could not be loaded.{referenceOf(preview.error)}</p>
      )}
      {from && !preview.data && !preview.error && <p className="muted">Loading…</p>}
      {preview.data && (
        <>
          <People title="To add" people={preview.data.add} />
          <People title="Already here" people={preview.data.already} />
          <People title="Left out" people={preview.data.leftOut} />
          {preview.data.add.length === 0 ? (
            <p className="muted">There is nobody to add.</p>
          ) : (
            <button
              type="button"
              disabled={copy.isPending}
              onClick={() =>
                copy.mutate({ from, userIds: preview.data.add.map((one) => one.userId) })
              }
            >
              Add these people
            </button>
          )}
        </>
      )}
    </section>
  );
}
