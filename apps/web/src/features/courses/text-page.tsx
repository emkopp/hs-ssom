// One text: shown to everyone who may read it, with an editor for those who may change it.
import type { TextBody } from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { ApiError, SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getCourse, getText, saveText } from './api.ts';
import { TextForm } from './text-form.tsx';
import { hasTable } from './text.ts';
import { TextReader } from './text-reader.tsx';
import './courses.css';

const TABLE_WARNING =
  'This text has a table, which the editor cannot keep. If you save, the table is removed and its words stay. Edit anyway?';

interface Props {
  auth: NotesAuth;
  classId: string;
  yearId: string;
  itemId: string;
}

export function TextPage({ auth, classId, yearId, itemId }: Props) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const queryKey = ['text', classId, yearId, itemId];
  const query = useQuery({ queryKey, queryFn: () => getText(auth, classId, yearId, itemId) });
  // Shared with the course page, which usually has it already.
  const course = useQuery({
    queryKey: ['course', classId, yearId],
    queryFn: () => getCourse(auth, classId, yearId),
  });
  // One key for each change, so that trying it again cannot apply it twice.
  const keys = useRef(new Map<string, string>());
  const save = useMutation({
    mutationFn: (change: { version: number; body: TextBody }) => {
      const id = JSON.stringify(change);
      const key = keys.current.get(id) ?? crypto.randomUUID();
      keys.current.set(id, key);
      return saveText(auth, classId, yearId, itemId, change, key);
    },
    onSuccess: async () => {
      keys.current.clear();
      await queryClient.invalidateQueries({ queryKey });
      setEditing(false);
    },
    onError(error) {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });

  const text = query.data;
  if (!text) {
    return (
      <>
        <h1>Courses</h1>
        {query.error ? (
          query.error instanceof ApiError && query.error.code === 'forbidden' ? (
            <p>You do not have access to this page.</p>
          ) : (
            <p role="alert">The text could not be loaded.{referenceOf(query.error)}</p>
          )
        ) : (
          <p className="muted">Loading…</p>
        )}
      </>
    );
  }
  return (
    <>
      {course.data && (
        <p>
          <Link to="/courses/$classId/$yearId" params={{ classId, yearId }}>
            {course.data.className} · {course.data.yearName}
          </Link>
        </p>
      )}
      <h1 className="course-title">{text.title}</h1>
      {editing ? (
        <TextForm
          withTitle={false}
          initial={text.body}
          saving={save.isPending}
          error={save.error}
          onSave={(_, body) => save.mutate({ version: text.version, body })}
          onCancel={() => {
            save.reset();
            setEditing(false);
          }}
        />
      ) : (
        <>
          <TextReader body={text.body} />
          {text.mayEdit && (
            <div className="course-actions">
              <button
                type="button"
                onClick={() => {
                  if (!hasTable(text.body) || window.confirm(TABLE_WARNING)) setEditing(true);
                }}
              >
                Edit
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
