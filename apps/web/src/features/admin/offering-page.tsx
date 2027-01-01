// One built class: its form, closing it, and deleting it
// (docs/specs/024-class-builder/contracts/screens.md).
import type { Offering } from '@hs-ssom/shared';
import { Link, useNavigate } from '@tanstack/react-router';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { ClassForm } from './class-form.tsx';
import { ClassPeopleParts } from './class-people.tsx';
import { DeleteEntry } from './delete-entry.tsx';
import {
  lineOf,
  OFFERINGS_KEY,
  useLists,
  useOfferings,
  useSaveOffering,
  type Lists,
} from './use-offerings.ts';
import './admin.css';

const wayBack = (
  <Link to="/admin/classes" className="way-back">
    ← Classes
  </Link>
);

function Details({ offering }: { offering: Offering }) {
  return (
    <>
      {offering.description && <p className="class-text">{offering.description}</p>}
      {offering.notes && (
        <>
          <h2>Notes</h2>
          <p className="class-text">{offering.notes}</p>
        </>
      )}
    </>
  );
}

function OneClass(props: {
  auth: NotesAuth;
  mayChange: boolean;
  lists: Lists;
  offering: Offering;
  others: Offering[];
}) {
  const { auth, mayChange, lists, offering, others } = props;
  const save = useSaveOffering(auth);
  const navigate = useNavigate();
  const line = lineOf(lists, offering);
  const name = offering.title ?? line;
  const { id, version, deleting, ...fields } = offering;
  const code = save.error instanceof ApiError ? save.error.code : undefined;

  return (
    <>
      <h1 className="person-name">{name}</h1>
      {offering.title && <p className="applicant-detail">{line}</p>}
      {offering.closed && <p>Closed</p>}
      {deleting && <p className="applicant-detail">The delete is not finished.</p>}
      {!mayChange ? (
        <Details offering={offering} />
      ) : (
        <>
          {!deleting && (
            <>
              <ClassForm
                // Starts again from what is saved after each change.
                key={version}
                lists={lists}
                held={offering}
                busy={save.isPending}
                onSave={(changed) =>
                  save.mutate({ ...changed, id, closed: offering.closed, version })
                }
              />
              <button
                type="button"
                disabled={save.isPending}
                // The saved values, not what is typed and not yet saved.
                onClick={() => save.mutate({ ...fields, id, closed: !offering.closed, version })}
              >
                {offering.closed ? 'Reopen' : 'Close'}
              </button>
            </>
          )}
          {offering.closed && (
            <DeleteEntry
              auth={auth}
              kind="offering"
              entry={{ id, name, deleting }}
              listKey={OFFERINGS_KEY}
              onGone={(message) => {
                if (message) void navigate({ to: '/admin/classes' });
              }}
            />
          )}
        </>
      )}
      <p role="status">{save.isSuccess ? 'The change was saved.' : ''}</p>
      {code === 'conflict' ? (
        <p role="alert">This class was changed by someone else. The page has been refreshed.</p>
      ) : save.error && !(save.error instanceof SignInRequiredError) ? (
        <p role="alert">The change was not saved. Try again.{referenceOf(save.error)}</p>
      ) : null}
      <ClassPeopleParts
        auth={auth}
        offering={offering}
        lists={lists}
        others={others}
        mayChange={mayChange}
      />
    </>
  );
}

export function OfferingPage(props: { auth: NotesAuth; offeringId: string; mayChange: boolean }) {
  const { auth, offeringId } = props;
  const lists = useLists(auth);
  const classes = useOfferings(auth);
  const error = lists.error ?? classes.error;
  const offering = classes.data?.offerings.find((one) => one.id === offeringId);

  return (
    <>
      {wayBack}
      {error ? (
        <>
          <h1>Class</h1>
          <p role="alert">This class could not be loaded.{referenceOf(error)}</p>
        </>
      ) : !lists.data || !classes.data ? (
        <>
          <h1>Class</h1>
          <p className="muted">Loading…</p>
        </>
      ) : !offering ? (
        <>
          <h1>Class</h1>
          <p>There is no such class.</p>
        </>
      ) : (
        <OneClass
          {...props}
          lists={lists.data}
          offering={offering}
          others={classes.data.offerings.filter((one) => one.id !== offeringId && !one.deleting)}
        />
      )}
    </>
  );
}
