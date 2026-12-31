// The right end of the header for someone signed in: their pages, and the round button of their
// account. Both kinds of page use it, so they cannot differ. It only chooses what to show: the
// API decides access.
import type { Auth } from '../auth/auth.ts';
import { useStaffRule } from '../features/account/staff-rule.ts';
import { useMe } from '../features/account/use-me.ts';
import { AccountButton } from '../ui/account-button.tsx';
import { SiteMenu } from '../ui/site-menu.tsx';

export function HeaderEnd({ auth, onSignOut }: { auth: Auth; onSignOut: () => void }) {
  const account = useMe(auth);
  useStaffRule(auth, account.data);
  return (
    <div className="header-end">
      <SiteMenu abilities={account.data?.abilities ?? []} />
      <AccountButton
        name={account.data?.name}
        session={account.data?.session}
        onSignOut={onSignOut}
        pictureUrl={account.data?.picture?.url}
        // A link works for a few minutes only.
        onRenewPicture={() => void account.refetch({ cancelRefetch: false })}
        mayChangePicture={account.data?.status === 'approved' && !account.data.session}
      />
    </div>
  );
}
