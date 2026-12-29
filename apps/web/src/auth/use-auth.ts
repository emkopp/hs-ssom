// Gives pages the one sign-in object for this page load. It needs the runtime
// configuration, so it is not ready at once.
import type { Environment, SignUp } from '@hs-ssom/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { runtimeConfigQuery } from '../lib/config.ts';
import { createAuth, type Auth, type SignInState } from './auth.ts';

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

/**
 * Which copy of the site this is. Undefined until the settings have loaded, and when they
 * cannot: a page then says nothing that is true of only one.
 */
export function useEnvironment(): Environment | undefined {
  return useQuery(runtimeConfigQuery).data?.environment;
}

/** Where the tab stands, following it. Null while there is no sign-in object. */
export function useSignInState(auth: Auth | null | undefined): SignInState | null {
  const subscribe = useCallback(
    (listener: () => void) => auth?.subscribe(listener) ?? (() => {}),
    [auth],
  );
  return useSyncExternalStore(subscribe, () => auth?.state() ?? null);
}

export function useAuth(
  navigate: (url: string) => void,
  /** "returning" is for the page Cognito returns to: nothing kept is checked there. */
  options: { returning?: boolean } = {},
): AuthState {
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
        returning: options.returning ?? false,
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
