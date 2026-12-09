import { Link } from '@tanstack/react-router';
import { useAuth } from '../auth/use-auth.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';

export function NotFoundPage({ navigate }: { navigate: (url: string) => void }) {
  // Reads a sign-in kept in this tab, so that a support session's banner shows here too.
  useAuth(navigate);
  return (
    <PageFrame title={pageTitle('Page not found')}>
      <h1>Page not found</h1>
      <Link to="/" className="button button-primary">
        Go to the home page
      </Link>
    </PageFrame>
  );
}
