// Gives pages the one sign-in object for this page load. It needs the runtime
// configuration, so it is not ready at once.
import type { SignUp } from '@hs-ssom/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { runtimeConfigQuery } from '../lib/config.ts';
import { createAuth, type Auth } from './auth.ts';

export type AuthState =
  | { status: 'loading' }
  /** The configuration is missing or invalid. The page layout says so. */
  | { status: 'unavailable' }
  /** The configuration loaded, but sign-in could not start. */
  | { status: 'failed' }
  | { status: 'ready'; auth: Auth };

/**
 * Whether sign-up is open, for what a page shows. Undefined until the settings have loaded,
 * and when they cannot: a page then says and offers nothing about signing up.
 */
export function useSignUp(): SignUp | undefined {
  return useQuery(runtimeConfigQuery).data?.signUp;
}

export function useAuth(navigate: (url: string) => void): AuthState {
  const queryClient = useQueryClient();
  const config = useQuery(runtimeConfigQuery);

  // TanStack Query is used here to create the object once and share it between pages.
  const auth = useQuery({
    queryKey: ['auth'],
    queryFn: async () => {
      const created = createAuth({
        config: await queryClient.ensureQueryData(runtimeConfigQuery),
        queryClient,
        siteOrigin: window.location.origin,
        navigate,
      });
      await created.load();
      return created;
    },
    enabled: config.data !== undefined,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });

  if (auth.data) return { status: 'ready', auth: auth.data };
  if (config.isError) return { status: 'unavailable' };
  return { status: auth.isError ? 'failed' : 'loading' };
}
