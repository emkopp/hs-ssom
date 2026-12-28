// /fast-tracks and /fast-tracks/$trackId: the short learning sites that are separate from
// courses. For those who may view them. Their content ships with the site, so this check only
// chooses what to show (specs/016-fast-tracks/spec.md "Access, stated honestly").
import type { Me } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { FastTracksPage } from '../features/fast-tracks/fast-tracks-page.tsx';
import { FAST_TRACKS, type FastTrack } from '../features/fast-tracks/list.ts';
import { pageTitle } from '../ui/school.ts';
import { NotFoundPage } from './not-found.tsx';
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

/** Fetches the fast track's own code and text, only once it is opened. */
function TrackContent({ track }: { track: FastTrack }) {
  const page = useQuery({
    queryKey: ['fast-track-page', track.id],
    queryFn: track.load,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    // It is a file of this site, so a browser that says it is offline may still have it.
    networkMode: 'always',
  });
  if (page.data) {
    const Page = page.data.default;
    return <Page />;
  }
  return (
    <div className="page-column">
      <h1>{track.title}</h1>
      {page.isError ? (
        <p role="alert">The page could not be loaded. Load it again.</p>
      ) : (
        <p className="muted">Loading…</p>
      )}
    </div>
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
      {(_auth, account) =>
        mayView(account) ? (
          <TrackContent track={track} />
        ) : (
          <div className="page-column">{refused(track.title)}</div>
        )
      }
    </SignedInPage>
  );
}
