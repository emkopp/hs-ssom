// /support: starting a role view or impersonation, and the way to the Architecture page. For
// those who may use at least one of them.
import { SupportPage } from '../features/support/support-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';
import { SupportBar } from './support-bar.tsx';

export function SupportRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage
      navigate={navigate}
      title={pageTitle('Support')}
      heading={<h1>Support</h1>}
      section={(_auth, account) => <SupportBar abilities={account.abilities} />}
    >
      {(auth, account) =>
        account.abilities.includes('support.impersonate') ||
        account.abilities.includes('architecture.view') ? (
          <SupportPage auth={auth} abilities={account.abilities} />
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
