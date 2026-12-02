// Minimal home page. The landing page task (User Story 4) replaces its content.
import { Link } from '@tanstack/react-router';

export function HomePage() {
  return (
    <>
      <h1>HS-SSOM Notes</h1>
      <p>A small cloud practice project.</p>
      <p>
        <Link to="/notes">Your notes</Link> (sign-in needed)
      </p>
    </>
  );
}
