import { Link } from '@tanstack/react-router';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';

export function NotFoundPage() {
  return (
    <PageFrame title={pageTitle('Page not found')}>
      <h1>Page not found</h1>
      <Link to="/" className="button button-primary">
        Go to the home page
      </Link>
    </PageFrame>
  );
}
