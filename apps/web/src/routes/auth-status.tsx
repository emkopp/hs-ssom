// What a page that needs sign-in shows until sign-in is ready.
import type { AuthState } from '../auth/use-auth.ts';
import { LoadAgain } from '../ui/load-again.tsx';

export function AuthStatus({ status }: { status: Exclude<AuthState['status'], 'ready'> }) {
  if (status === 'loading') return <p className="muted">Loading…</p>;
  if (status === 'failed') {
    return (
      <div className="with-load-again">
        <p role="alert">Sign-in could not start. Reload the page.</p>
        <LoadAgain />
      </div>
    );
  }
  // The page layout already says that sign-in is not available.
  return null;
}
