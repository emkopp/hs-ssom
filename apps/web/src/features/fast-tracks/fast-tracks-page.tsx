// /fast-tracks: every fast track, newest first. The words are the owner's:
// docs/specs/016-fast-tracks/spec.md "Wording".
import { Link } from '@tanstack/react-router';
import { FAST_TRACKS } from './list.ts';
import './fast-tracks.css';

export function FastTracksPage() {
  return (
    <>
      <h1>Fast Tracks</h1>
      <p>
        Short learning sites to explore at your own pace. They are separate from courses, and there
        is nothing to hand in.
      </p>
      <ul className="fast-list">
        {FAST_TRACKS.map(({ id, title, description }) => (
          <li key={id} className="card">
            <h2>
              <Link to="/fast-tracks/$trackId" params={{ trackId: id }}>
                {title}
              </Link>
            </h2>
            <p>{description}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
