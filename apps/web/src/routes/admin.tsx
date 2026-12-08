// /admin: the approval queue, for those who may view the admin section.
import { QueuePage } from '../features/admin/queue-page.tsx';
import { pageTitle } from '../ui/school.ts';
import { SignedInPage } from './signed-in.tsx';

export function AdminRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage navigate={navigate} title={pageTitle('Admin')} heading={<h1>Admin</h1>}>
      {(auth, account) =>
        account.abilities.includes('admin.view') ? (
          <QueuePage auth={auth} mayDecide={account.abilities.includes('admin.change')} />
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
