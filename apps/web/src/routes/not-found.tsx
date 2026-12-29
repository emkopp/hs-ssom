import { Link } from '@tanstack/react-router';
import { useAuth } from '../auth/use-auth.ts';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';
import { usePublicHeader } from './public-header.tsx';

export function NotFoundPage({ navigate }: { navigate: (url: string) => void }) {
  // Reads a sign-in kept in this tab, for the header and a support session's banner. The page
  // is shown without waiting for it.
  const { action } = usePublicHeader(useAuth(navigate));
  return (
    <PageFrame title={pageTitle('Page not found')} action={action}>
      <h1>Page not found</h1>
      <Link to="/" className="button button-primary">
        Go to the home page
      </Link>
    </PageFrame>
  );
}
