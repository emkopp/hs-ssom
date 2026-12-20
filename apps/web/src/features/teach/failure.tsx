// What a page says when a change of a course or a text is refused or fails.
import { SignInRequiredError, ApiError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';

interface Props {
  error: Error | null;
  /** What was being changed: the weeks, a new text in one, or a text that is there already. */
  of: 'weeks' | 'new text' | 'text';
}

export function Failure({ error, of }: Props) {
  if (!error || error instanceof SignInRequiredError) return null;
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'conflict') {
    return (
      <p role="alert">
        {of === 'text'
          ? 'Someone else changed this text. Your writing is still here: copy it before reloading.'
          : 'Someone else changed this course. It has been refreshed.'}
      </p>
    );
  }
  if (code === 'too_large' || (code === 'payload_too_large' && of === 'weeks')) {
    return (
      <p role="alert">This class has too many long names to save. Shorten some and try again.</p>
    );
  }
  if (code === 'payload_too_large') return <p role="alert">This text is too long.</p>;
  return <p role="alert">The change was not saved. Try again.{referenceOf(error)}</p>;
}
