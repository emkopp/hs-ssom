// The admin section: the approval queue at /admin, people under /admin/people, classes under
// /admin/classes, and the lists they are built from at /admin/lists. For those who may view
// it; whether they may change things is passed on.
import type { ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { AdminBar } from '../features/admin/admin-bar.tsx';
import { ClassesPage } from '../features/admin/classes-page.tsx';
import { ListsPage } from '../features/admin/lists-page.tsx';
import { OfferingPage } from '../features/admin/offering-page.tsx';
import { PeoplePage } from '../features/admin/people/people-page.tsx';
import { PersonPage } from '../features/admin/people/person-page.tsx';
import { QueuePage } from '../features/admin/queue-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

interface RouteProps {
  navigate: (url: string) => void;
}

function AdminSection(
  props: RouteProps & { children: (auth: Auth, mayChange: boolean) => ReactNode },
) {
  return (
    <SignedInPage
      navigate={props.navigate}
      title={pageTitle('Admin')}
      heading={<h1>Admin</h1>}
      section={(auth, account) =>
        account.abilities.includes('admin.view') && <AdminBar auth={auth} />
      }
    >
      {(auth, account) =>
        account.abilities.includes('admin.view') ? (
          props.children(auth, account.abilities.includes('admin.change'))
        ) : (
          <>
            <h1>Admin</h1>
            <p>You do not have access to this page.</p>
          </>
        )
      }
    </SignedInPage>
  );
}

export function AdminRoute({ navigate }: RouteProps) {
  return (
    <AdminSection navigate={navigate}>
      {(auth, mayChange) => <QueuePage auth={auth} mayDecide={mayChange} />}
    </AdminSection>
  );
}

export function PeopleRoute({ navigate }: RouteProps) {
  return <AdminSection navigate={navigate}>{(auth) => <PeoplePage auth={auth} />}</AdminSection>;
}

export function PersonRoute({ navigate, userId }: RouteProps & { userId: string }) {
  return (
    <AdminSection navigate={navigate}>
      {(auth, mayChange) => (
        // A new page for each person, so nothing typed for one carries to another.
        <PersonPage key={userId} auth={auth} userId={userId} mayChange={mayChange} />
      )}
    </AdminSection>
  );
}

export function ClassesRoute({ navigate }: RouteProps) {
  return (
    <AdminSection navigate={navigate}>
      {(auth, mayChange) => <ClassesPage auth={auth} mayChange={mayChange} />}
    </AdminSection>
  );
}

export function ListsRoute({ navigate }: RouteProps) {
  return (
    <AdminSection navigate={navigate}>
      {(auth, mayChange) => <ListsPage auth={auth} mayChange={mayChange} />}
    </AdminSection>
  );
}

export function OfferingRoute({ navigate, offeringId }: RouteProps & { offeringId: string }) {
  return (
    <AdminSection navigate={navigate}>
      {(auth, mayChange) => (
        // A new page for each class, so nothing typed for one carries to another.
        <OfferingPage key={offeringId} auth={auth} offeringId={offeringId} mayChange={mayChange} />
      )}
    </AdminSection>
  );
}
