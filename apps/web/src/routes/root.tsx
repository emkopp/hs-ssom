// The layout around every page.
import { useQuery } from '@tanstack/react-query';
import { Link, Outlet } from '@tanstack/react-router';
import { runtimeConfigQuery } from '../lib/config.ts';

export function RootLayout() {
  const config = useQuery(runtimeConfigQuery);

  return (
    <>
      <header>
        <Link to="/">HS-SSOM Notes</Link>
      </header>
      <main>
        {/* Public pages still work without it; only sign-in needs the configuration. */}
        {config.isError && <p role="alert">Sign-in is not available right now.</p>}
        <Outlet />
      </main>
    </>
  );
}
