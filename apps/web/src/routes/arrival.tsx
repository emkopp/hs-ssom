// Where signing in leads, and the page that takes an old link to the notes there while notes
// are hidden (docs/specs/011-hide-notes/contracts/pages-and-access.md "Arriving").
import type { Me } from '@hs-ssom/shared';
import { Navigate } from '@tanstack/react-router';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

/** Courses for those who may see them. Everyone else is told on /account where they stand. */
export const arrivalFor = (account: Pick<Me, 'abilities'>) =>
  account.abilities.includes('courses.view') ? '/courses' : '/account';

export function ArrivalRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage navigate={navigate} title={pageTitle('Signing in')} heading={<h1>Signing in</h1>}>
      {(_auth, account) => <Navigate to={arrivalFor(account)} replace />}
    </SignedInPage>
  );
}
