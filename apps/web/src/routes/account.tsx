// /account: anyone signed in sees where they stand. /account/devices: what is about this device.
import { AccountBar } from '../features/account/account-bar.tsx';
import { AccountPage } from '../features/account/account-page.tsx';
import { DevicesPage } from '../features/account/devices-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

interface RouteProps {
  navigate: (url: string) => void;
}

export function AccountRoute({ navigate }: RouteProps) {
  return (
    <SignedInPage
      navigate={navigate}
      title={pageTitle('Your account')}
      heading={<h1>Your account</h1>}
      section={(_auth, account) => <AccountBar account={account} />}
    >
      {(auth, account) => <AccountPage auth={auth} account={account} />}
    </SignedInPage>
  );
}

export function DevicesRoute({ navigate }: RouteProps) {
  return (
    <SignedInPage
      navigate={navigate}
      title={pageTitle('Sign-in and devices')}
      heading={<h1>Sign-in and devices</h1>}
      section={(_auth, account) => <AccountBar account={account} />}
    >
      {(auth, account) => <DevicesPage auth={auth} account={account} />}
    </SignedInPage>
  );
}
