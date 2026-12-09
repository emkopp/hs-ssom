// /notes needs sign-in and the ability to keep notes. Nothing about notes is shown, or
// requested, without both; anyone else is sent to their account page. The API checks every
// request itself: this page only decides what to show.
import { Navigate } from '@tanstack/react-router';
import { NotesPage } from '../features/notes/notes-page.tsx';
import { NotesTitle } from '../features/notes/notes-title.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

export function NotesRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage navigate={navigate} title={pageTitle('Your notes')} heading={<NotesTitle />}>
      {(auth, account) =>
        account.session ? (
          // The API sends no note text during a session, so none is asked for.
          <>
            <NotesTitle />
            <p>Notes are hidden during a support view.</p>
          </>
        ) : account.abilities.includes('notes.own') ? (
          <NotesPage auth={auth} />
        ) : (
          <Navigate to="/account" replace />
        )
      }
    </SignedInPage>
  );
}
