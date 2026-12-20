// Writing a text: the title (for a new one) and the editor, with Save and Cancel. The editor
// is loaded only now. What it holds is kept as it would be stored.
import { EMPTY_TEXT, TITLE_MAX_LENGTH, type PictureLinks, type TextBody } from '@hs-ssom/shared';
import { useBlocker } from '@tanstack/react-router';
import { Suspense, lazy, useRef, useState, type FormEvent } from 'react';
import type { CoursePlace } from '../courses/api.ts';
import { SignInRequiredError } from '../notes/api.ts';
import { addPicture } from './api.ts';
import { Failure } from './failure.tsx';
import { tooLong } from './text.ts';
import './teach.css';

const TextEditor = lazy(() => import('./text-editor.tsx'));

const LEAVE = 'You have writing that is not saved. Leave without saving?';

const NO_LINKS: PictureLinks = {};

interface Props {
  /** The class that its pictures are sent to. */
  place: CoursePlace;
  /** Links to the pictures it holds, and how to get new ones when those have run out. */
  pictures?: PictureLinks;
  askAgain?: () => void;
  /** What is written, as the editor and the save button name it. */
  name?: 'Text' | 'Syllabus';
  /** Shown for a new text only. A text is retitled with the course's outline. */
  withTitle: boolean;
  initial?: TextBody | undefined;
  saving: boolean;
  error: Error | null;
  onSave: (title: string, body: TextBody) => void;
  onCancel: () => void;
}

export function TextForm({
  place,
  pictures = NO_LINKS,
  askAgain,
  name = 'Text',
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
  /** The text as the editor first gave it back, which may be written otherwise than stored. */
  const first = useRef<string>(undefined);
  const hasChanges = () =>
    title.trim() !== '' ||
    (first.current !== undefined && first.current !== JSON.stringify(body.current));

  // Links in the site, Back, and closing the tab (research.md R12 of spec 010). The browser has
  // its own words for the last one.
  useBlocker({
    shouldBlockFn: ({ current, next }) =>
      current.pathname !== next.pathname && hasChanges() && !confirm(LEAVE),
    enableBeforeUnload: hasChanges,
  });

  async function sendPicture(file: Blob) {
    try {
      return await addPicture(place, file);
    } catch (error) {
      if (error instanceof SignInRequiredError) place.auth.signIn();
      throw error;
    }
  }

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
          name={name}
          initial={initial}
          pictures={pictures}
          askAgain={askAgain}
          sendPicture={sendPicture}
          focused={!withTitle}
          onChange={(next) => {
            body.current = next;
            first.current ??= JSON.stringify(next);
          }}
        />
      </Suspense>
      {long && <p role="alert">This text is too long.</p>}
      <Failure error={error} of={withTitle ? 'new text' : 'text'} />
      <div className="course-actions">
        <button type="submit" className="button-primary" disabled={saving}>
          Save {name.toLowerCase()}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
