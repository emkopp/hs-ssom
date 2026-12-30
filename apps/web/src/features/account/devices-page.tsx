// Sign-in and devices: whether this sign-in is kept, and the site on a phone
// (docs/specs/023-account-and-navigation/contracts/screens.md "The Pages of the Account").
import type { Me } from '@hs-ssom/shared';
import type { Auth } from '../../auth/auth.ts';
import { useDeviceSettings } from './account-bar.tsx';
import { InstallNote } from './install-note.tsx';
import { StayingSignedIn } from './staying-signed-in.tsx';
import './account.css';

export function DevicesPage({ auth, account }: { auth: Auth; account: Me }) {
  const { staying, phone, any } = useDeviceSettings(account);
  return (
    <>
      <h1>Sign-in and devices</h1>
      {staying && <StayingSignedIn auth={auth} />}
      {phone && <InstallNote />}
      {!any && <p>There is nothing to set here on this device.</p>}
    </>
  );
}
