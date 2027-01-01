// "Your classes" on Your account, which takes the place of "Program and year" once people are no
// longer placed (docs/specs/024-class-builder/contracts/screens.md).
import { classLine, type ClassNames, type Me } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { Auth } from '../../auth/auth.ts';
import { getClasses } from '../courses/api.ts';
import { courseLink } from '../courses/place.ts';
import { referenceOf } from '../notes/reference.ts';
import { getPersonClasses } from './api.ts';
import { ME_KEY } from './use-me.ts';

type Shown = ClassNames & { id: string; title?: string | undefined };

export function YourClasses({ auth, account }: { auth: Auth; account: Me }) {
  // The list of courses gives administrators and support every class, so their own are read
  // from their record. In a view of a member it gives the member's, and a role view has none.
  const staff = !account.session && account.abilities.includes('admin.view');
  const ownId = staff ? auth.accountId() : null;
  const roleView = Boolean(account.session?.role);
  const shown =
    account.status === 'approved' &&
    account.placements.length === 0 &&
    !roleView &&
    (staff ? ownId !== null : account.abilities.includes('courses.view'));
  const query = useQuery<Shown[]>({
    // Under the account's key, so that it goes and is read again with the account.
    queryKey: [...ME_KEY, 'classes', ownId],
    queryFn: () => (ownId ? getPersonClasses(auth, ownId) : getClasses(auth)),
    enabled: shown,
  });

  if (!shown) return null;
  if (query.error) {
    return <p role="alert">Your classes could not be loaded.{referenceOf(query.error)}</p>;
  }
  if (!query.data?.length) return null;
  return (
    <>
      <h2>Your classes</h2>
      {query.data.map((one) => {
        const name = one.title ?? classLine(one);
        return (
          <p key={one.id}>
            {account.abilities.includes('courses.view') ? (
              <Link {...courseLink({ offeringId: one.id })}>{name}</Link>
            ) : (
              name
            )}
            {one.title && ` · ${classLine(one)}`}
          </p>
        );
      })}
    </>
  );
}
