// The built classes, by term, and the form for a new one (docs/specs/024-class-builder).
import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { ClassForm } from './class-form.tsx';
import { inOrder, lineOf, useLists, useOfferings, useSaveOffering } from './use-offerings.ts';
import './admin.css';

export function ClassesPage({ auth, mayChange }: { auth: NotesAuth; mayChange: boolean }) {
  const lists = useLists(auth);
  const classes = useOfferings(auth);
  const save = useSaveOffering(auth);
  // Kept until the class is saved, so a second try cannot make it twice.
  const id = useRef<string>(undefined);
  /** Raised after a save, so that the form starts empty again. */
  const [saved, setSaved] = useState(0);
  const error = lists.error ?? classes.error;

  const known = lists.data;
  const sorted = known && classes.data && inOrder(known, classes.data.offerings);
  const terms = known?.terms.filter((term) => sorted?.some((one) => one.termId === term.id));

  return (
    <>
      <h1>Classes</h1>
      <p role="status">{save.isSuccess ? 'The class was saved.' : ''}</p>
      {error ? (
        <p role="alert">The classes could not be loaded.{referenceOf(error)}</p>
      ) : !sorted || !known ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          {sorted.length === 0 && <p className="muted">No classes yet.</p>}
          {terms?.map((term) => (
            <section key={term.id} className="entry-list" aria-labelledby={`term-${term.id}`}>
              <h2 id={`term-${term.id}`}>{term.name}</h2>
              <ul className="applicant-list">
                {sorted
                  .filter((one) => one.termId === term.id)
                  .map((one) => (
                    <li key={one.id} className="card">
                      <p className="applicant-name">
                        <Link to="/admin/classes/$offeringId" params={{ offeringId: one.id }}>
                          {one.title ?? lineOf(known, one)}
                        </Link>
                      </p>
                      {one.title && <p className="applicant-detail">{lineOf(known, one)}</p>}
                      {one.closed && <p className="applicant-detail">Closed</p>}
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          {mayChange && (
            <section className="entry-list" aria-labelledby="new-class-heading">
              <h2 id="new-class-heading">New class</h2>
              <ClassForm
                key={saved}
                lists={known}
                busy={save.isPending}
                onSave={(fields) => {
                  id.current ??= crypto.randomUUID();
                  save.mutate(
                    { ...fields, id: id.current, closed: false, version: 0 },
                    {
                      onSuccess: () => {
                        id.current = undefined;
                        setSaved((count) => count + 1);
                      },
                    },
                  );
                }}
              />
              {save.error && !(save.error instanceof SignInRequiredError) && (
                <p role="alert">The class was not saved. Try again.{referenceOf(save.error)}</p>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
