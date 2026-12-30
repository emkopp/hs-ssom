// The bar of the account's two pages, and what stands on the second one
// (docs/specs/023-account-and-navigation/contracts/screens.md "The Pages of the Account").
import type { Me } from '@hs-ssom/shared';
import { insideApp } from '../../lib/installed.ts';
import { SectionBar, type SectionPage } from '../../ui/section-bar.tsx';
import { useKeepingRefused } from './staff-rule.ts';

/**
 * What there is to set on this device. A support view looks at someone else's account, and the
 * box is about this device; staff have none on production. Inside the app, the note about the
 * phone is done with.
 */
export function useDeviceSettings(account: Me) {
  const refused = useKeepingRefused(account);
  const staying = !account.session && !refused;
  const phone = !insideApp();
  return { staying, phone, any: staying || phone };
}

export function AccountBar({ account }: { account: Me }) {
  const { any } = useDeviceSettings(account);
  const pages: SectionPage[] = [
    {
      to: '/account',
      title: 'Your account',
      line:
        account.status === 'approved'
          ? 'Your class, and what you completed'
          : 'Where your account stands',
      exact: true,
    },
  ];
  if (any) {
    pages.push({
      to: '/account/devices',
      title: 'Sign-in and devices',
      line: 'Stay signed in, and use your phone',
    });
  }
  return <SectionBar name="Account pages" pages={pages} />;
}
