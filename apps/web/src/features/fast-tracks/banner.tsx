// The home page's banner for the newest fast track, for those who may view fast tracks. Its
// heading and text come from the list; the other words are the owner's
// (docs/specs/016-fast-tracks/spec.md "Wording").
import { Link } from '@tanstack/react-router';
import { FAST_TRACKS } from './list.ts';
import './fast-tracks.css';

export function FastTrackBanner() {
  const newest = FAST_TRACKS[0];
  if (!newest) return null;
  return (
    <section className="fast-banner" aria-labelledby="fast-banner-title">
      <div className="home-width">
        <p className="fast-banner-kind">Fast Track</p>
        <h2 id="fast-banner-title">{newest.title}</h2>
        <p>{newest.description}</p>
        <div className="fast-banner-links">
          <Link
            to="/fast-tracks/$trackId"
            params={{ trackId: newest.id }}
            className="button button-primary"
          >
            Open this fast track
          </Link>
          {FAST_TRACKS.length > 1 && <Link to="/fast-tracks">All fast tracks</Link>}
        </div>
      </div>
    </section>
  );
}
