import { Link } from '@tanstack/react-router';
import { PageFrame } from '../ui/page-frame.tsx';
import { pageTitle } from '../ui/school.ts';

export function NotFoundPage() {
  return (
    <PageFrame title={pageTitle('Page not found')}>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </PageFrame>
  );
}
