// /account: anyone signed in sees where they stand.
import { AccountPage } from '../features/account/account-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

export function AccountRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage
      navigate={navigate}
      title={pageTitle('Your account')}
      heading={<h1>Your account</h1>}
    >
      {(auth, account) => <AccountPage auth={auth} account={account} />}
    </SignedInPage>
  );
}
