// What a page that needs sign-in shows until sign-in is ready.
import type { AuthState } from '../auth/use-auth.ts';

export function AuthStatus({ status }: { status: Exclude<AuthState['status'], 'ready'> }) {
  if (status === 'loading') return <p className="muted">Loading…</p>;
  if (status === 'failed') return <p role="alert">Sign-in could not start. Reload the page.</p>;
  // The page layout already says that sign-in is not available.
  return null;
}
