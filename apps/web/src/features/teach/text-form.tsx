// Writing a text: the title (for a new one) and the editor, with Save text and Cancel. The
// editor is loaded only now. What it holds is kept as it would be stored.
import { TITLE_MAX_LENGTH, type TextBody } from '@hs-ssom/shared';
import { Suspense, lazy, useRef, useState, type FormEvent } from 'react';
import { Failure } from './failure.tsx';
import { EMPTY_TEXT, tooLong } from './text.ts';
import './teach.css';

const TextEditor = lazy(() => import('./text-editor.tsx'));

interface Props {
  /** Shown for a new text only. A text is retitled with the course's outline. */
  withTitle: boolean;
  initial?: TextBody | undefined;
  saving: boolean;
  error: Error | null;
  onSave: (title: string, body: TextBody) => void;
  onCancel: () => void;
}

export function TextForm({
  withTitle,
  initial = EMPTY_TEXT,
  saving,
  error,
  onSave,
  onCancel,
}: Props) {
  const [title, setTitle] = useState('');
  const [long, setLong] = useState(false);
  const body = useRef<TextBody>(initial);

  function save(event: FormEvent) {
    event.preventDefault();
    if (saving || (withTitle && !title.trim())) return;
    setLong(tooLong(body.current));
    if (!tooLong(body.current)) onSave(title.trim(), body.current);
  }

  return (
    <form className="text-form" onSubmit={save}>
      {withTitle && (
        <label className="text-title">
          Title
          <input
            autoFocus
            maxLength={TITLE_MAX_LENGTH}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
      )}
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <TextEditor
          initial={initial}
          focused={!withTitle}
          onChange={(next) => (body.current = next)}
        />
      </Suspense>
      {long && <p role="alert">This text is too long.</p>}
      <Failure error={error} of={withTitle ? 'new text' : 'text'} />
      <div className="course-actions">
        <button type="submit" className="button-primary" disabled={saving}>
          Save text
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
