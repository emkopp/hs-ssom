// /support: starting a role view or impersonation. For those who may.
import { SupportPage } from '../features/support/support-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

export function SupportRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage navigate={navigate} title={pageTitle('Support')} heading={<h1>Support</h1>}>
      {(auth, account) =>
        account.abilities.includes('support.impersonate') ? (
          <SupportPage auth={auth} />
        ) : (
          <>
            <h1>Support</h1>
            <p>You do not have access to this page.</p>
          </>
        )
      }
    </SignedInPage>
  );
}
