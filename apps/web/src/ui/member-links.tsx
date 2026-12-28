// The pages a member may open, as links. The header and the home page's quick-links bar both
// use this, so they cannot differ. It only chooses what to show: the API decides access.
import type { Ability } from '@hs-ssom/shared';
import { Link } from '@tanstack/react-router';

export function MemberLinks({ abilities }: { abilities: readonly Ability[] }) {
  return (
    <>
      {abilities.includes('fasttracks.view') && <Link to="/fast-tracks">Fast Tracks</Link>}
      {abilities.includes('notes.own') && <Link to="/notes">Notes</Link>}
      {abilities.includes('courses.view') && <Link to="/courses">Courses</Link>}
      {abilities.includes('courses.teach') && <Link to="/teach">Teach</Link>}
      <Link to="/account">Account</Link>
      {abilities.includes('admin.view') && <Link to="/admin">Admin</Link>}
      {/* Offered to anyone who can use at least one thing there. */}
      {(abilities.includes('support.impersonate') || abilities.includes('architecture.view')) && (
        <Link to="/support">Support</Link>
      )}
    </>
  );
}
