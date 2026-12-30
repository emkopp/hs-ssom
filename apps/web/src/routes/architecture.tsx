// /support/architecture: how the site is built. For those who may view it. Its content ships
// with the site, so this check only chooses what to show (docs/specs/016-fast-tracks/spec.md
// "Access, stated honestly").
import { pageTitle } from '../ui/school.ts';
import { OnDemand } from './on-demand.tsx';
import { SignedInPage } from './signed-in.tsx';
import { SupportBar } from './support-bar.tsx';

const load = () => import('../features/architecture/architecture-page.tsx');

export function ArchitectureRoute({ navigate }: { navigate: (url: string) => void }) {
  return (
    <SignedInPage
      navigate={navigate}
      title={pageTitle('Architecture')}
      heading={<h1>Architecture</h1>}
      wide
      section={(_auth, account) =>
        account.abilities.includes('architecture.view') && (
          <SupportBar abilities={account.abilities} />
        )
      }
    >
      {(_auth, account) =>
        account.abilities.includes('architecture.view') ? (
          <OnDemand queryKey={['architecture-page']} load={load} heading="Architecture" />
        ) : (
          <>
            <h1>Architecture</h1>
            <p>You do not have access to this page.</p>
          </>
        )
      }
    </SignedInPage>
  );
}
