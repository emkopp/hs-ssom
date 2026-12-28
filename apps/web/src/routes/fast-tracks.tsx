// /fast-tracks and /fast-tracks/$trackId: the short learning sites that are separate from
// courses. For those who may view them. Their content ships with the site, so this check only
// chooses what to show (docs/specs/016-fast-tracks/spec.md "Access, stated honestly").
import type { Me } from '@hs-ssom/shared';
import { FastTracksPage } from '../features/fast-tracks/fast-tracks-page.tsx';
import { FAST_TRACKS } from '../features/fast-tracks/list.ts';
import { ProgressProvider } from '../features/fast-tracks/progress/context.tsx';
import { pageTitle } from '../ui/school.ts';
import { NotFoundPage } from './not-found.tsx';
import { OnDemand } from './on-demand.tsx';
import { SignedInPage } from './signed-in.tsx';

interface RouteProps {
  navigate: (url: string) => void;
}

const mayView = (account: Me) => account.abilities.includes('fasttracks.view');

const refused = (heading: string) => (
  <>
    <h1>{heading}</h1>
    <p>You do not have access to this page.</p>
  </>
);

export function FastTracksRoute({ navigate }: RouteProps) {
  return (
    <SignedInPage
      navigate={navigate}
      title={pageTitle('Fast Tracks')}
      heading={<h1>Fast Tracks</h1>}
    >
      {(_auth, account) => (mayView(account) ? <FastTracksPage /> : refused('Fast Tracks'))}
    </SignedInPage>
  );
}

export function FastTrackRoute({ navigate, trackId }: RouteProps & { trackId: string }) {
  const track = FAST_TRACKS.find((one) => one.id === trackId);
  if (!track) return <NotFoundPage navigate={navigate} />;
  return (
    <SignedInPage
      key={track.id}
      navigate={navigate}
      title={pageTitle(track.title)}
      heading={<h1>{track.title}</h1>}
      bands
    >
      {(auth, account) =>
        mayView(account) ? (
          // Anew for another account, and when a support view starts or ends, so that neither
          // ever shows the other's reading progress.
          <ProgressProvider
            key={`${auth.accountId()} ${account.session?.expiresAt ?? ''}`}
            account={auth.accountId()}
            track={track.id}
            support={account.session !== undefined}
          >
            {/* Fetches the fast track's own code and text, only once it is opened. */}
            <OnDemand
              queryKey={['fast-track-page', track.id]}
              load={track.load}
              heading={track.title}
              className="page-column"
            />
          </ProgressProvider>
        ) : (
          <div className="page-column">{refused(track.title)}</div>
        )
      }
    </SignedInPage>
  );
}
