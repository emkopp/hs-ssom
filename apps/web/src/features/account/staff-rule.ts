// On production, staff are not offered to stay signed in, and a sign-in of theirs that is kept
// stops being kept (docs/specs/015-open-sign-up, FR-016; plan D3; ADR 0031, 15). This is a rule
// of the pages only: the sign-in service's 7 days are one setting for everyone.
import { isStaff, type Me } from '@hs-ssom/shared';
import { useEffect, useSyncExternalStore } from 'react';
import type { Auth } from '../../auth/auth.ts';
import { useEnvironment } from '../../auth/use-auth.ts';

/**
 * Whether this account may not keep its sign-in here. A support view counts as staff: the
 * account then shows the viewed person's roles, and only support staff can have a view.
 */
export function useKeepingRefused(account: Me | undefined): boolean {
  const environment = useEnvironment();
  if (environment !== 'prod' || !account) return false;
  return account.session !== undefined || isStaff(account.roles);
}

/**
 * For each place that reads the account: ends a kept sign-in of someone who may not have one.
 * The tab stays signed in until it closes.
 */
export function useStaffRule(auth: Auth, account: Me | undefined): void {
  const refused = useKeepingRefused(account);
  const kept = useSyncExternalStore(auth.subscribe, auth.kept);
  useEffect(() => {
    if (refused && kept) auth.setKept(false);
  }, [auth, refused, kept]);
}
