// Sign-in with the Cognito sign-in pages (contracts/web-and-auth.md "Sign-in").
//
// The oidc-client-ts library does the protocol work: "authorization code with PKCE", in
// which a one-time secret kept in this tab makes a stolen sign-in code useless.
//
// Tokens and that secret are kept in sessionStorage, which belongs to one tab, survives a
// reload, and is emptied when the tab closes.
import type { RuntimeConfig } from '@hs-ssom/shared';
import type { QueryClient } from '@tanstack/react-query';
import { UserManager, WebStorageStateStore, type INavigator, type User } from 'oidc-client-ts';

export const CALLBACK_PATH = '/auth/callback';

/** Cached data that is not private, so signing out keeps it. */
const PUBLIC_QUERIES: ReadonlySet<unknown> = new Set(['runtime-config', 'auth']);

const REQUEST_TIMEOUT_SECONDS = 10;

/** Where the tab keeps the token that connects an Amazon sign-in to a password account. */
const LINK_TOKEN_KEY = 'hs-ssom.link-token';

export interface Auth {
  /** Restores a sign-in kept from an earlier page load. */
  load(): Promise<void>;
  /** The current access token, or null when signed out. It may have expired. */
  accessToken(): string | null;
  /**
   * The lasting ID of the account signed in (the token's "sub"), or null whenever
   * accessToken() is. It is the person signed in, also in a support view.
   */
  accountId(): string | null;
  /** Tries once to get a new token. */
  refresh(): Promise<boolean>;
  /** Leaves for the sign-in page. */
  signIn(): void;
  /** Leaves for the sign-up page. A new user comes back signed in. */
  signUp(): void;
  /**
   * Leaves to sign in with a password, asking for it even if Cognito remembers a sign-in.
   * Used to prove an account is the person's before Amazon is connected to it.
   */
  signInWithPassword(): void;
  /** The token for a connection this tab started, or null. */
  linkToken(): string | null;
  keepLinkToken(token: string): void;
  forgetLinkToken(): void;
  /** Takes the full address Cognito returned to. */
  completeSignIn(callbackUrl: string): Promise<void>;
  signOut(): Promise<void>;
}

export interface AuthOptions {
  config: RuntimeConfig;
  queryClient: QueryClient;
  /** Such as https://example.com, without a final slash. */
  siteOrigin: string;
  /** Leaves the site for another address. */
  navigate(url: string): void;
}

export function createAuth(options: AuthOptions): Auth {
  const { config, queryClient, siteOrigin, navigate } = options;
  const authDomain = config.authDomain.replace(/\/+$/, '');
  const issuer = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
  const store = new WebStorageStateStore({ store: window.sessionStorage });

  // Lets the library build the sign-in address while "navigate" does the leaving.
  const redirect: INavigator = {
    prepare: async () => ({
      navigate: async ({ url }) => {
        navigate(url);
        return { url };
      },
      close: () => {},
    }),
    callback: async () => {},
  };

  /** "startAt" is the page of the sign-in service that a visitor is sent to first. */
  const managerFor = (startAt: '/oauth2/authorize' | '/signup') =>
    new UserManager(
      {
        authority: issuer,
        // Given here, so the library does not download them. The browser then talks only
        // to the sign-in address, which keeps the Content Security Policy short.
        metadata: {
          issuer,
          authorization_endpoint: `${authDomain}${startAt}`,
          token_endpoint: `${authDomain}/oauth2/token`,
          revocation_endpoint: `${authDomain}/oauth2/revoke`,
        },
        client_id: config.clientId,
        redirect_uri: `${siteOrigin}${CALLBACK_PATH}`,
        response_type: 'code',
        scope: 'openid email',
        userStore: store,
        // The library's default for the one-time secret is localStorage.
        stateStore: store,
        loadUserInfo: false,
        // Tokens are refreshed only when the API refuses one.
        automaticSilentRenew: false,
        monitorSession: false,
        requestTimeoutInSeconds: REQUEST_TIMEOUT_SECONDS,
        silentRequestTimeoutInSeconds: REQUEST_TIMEOUT_SECONDS,
      },
      redirect,
    );

  const manager = managerFor('/oauth2/authorize');
  // AWS's sign-up page takes the same settings as the sign-in address, and sends the new
  // user back the same way. Both share one store, so "manager" can finish either.
  const signUpManager = managerFor('/signup');

  let user: User | null = null;
  let refreshing: Promise<boolean> | undefined;
  let signingOut = false;
  let completion: { url: string; done: Promise<void> } | undefined;

  async function refreshOnce(): Promise<boolean> {
    try {
      const refreshed = await manager.signinSilent();
      if (!refreshed) return false;
      user = refreshed;
      return true;
    } catch {
      return false;
    }
  }

  function refresh(): Promise<boolean> {
    // Without a refresh token, the library would try a hidden frame instead.
    if (signingOut || !user?.refresh_token) return Promise.resolve(false);
    // Requests refused at the same moment share one refresh.
    refreshing ??= refreshOnce().finally(() => {
      refreshing = undefined;
    });
    return refreshing;
  }

  return {
    async load() {
      user = await manager.getUser();
      // Removes what is left of sign-ins that were started and never finished.
      await manager.clearStaleState();
    },

    accessToken: () => (signingOut ? null : (user?.access_token ?? null)),

    accountId: () => (signingOut ? null : (user?.profile.sub ?? null)),

    refresh,

    signIn() {
      signingOut = false;
      void manager.signinRedirect();
    },

    signUp() {
      signingOut = false;
      void signUpManager.signinRedirect();
    },

    signInWithPassword() {
      signingOut = false;
      void manager.signinRedirect({
        prompt: 'login',
        // "COGNITO" is the user pool's own passwords, not another provider.
        extraQueryParams: { identity_provider: 'COGNITO' },
      });
    },

    linkToken: () => window.sessionStorage.getItem(LINK_TOKEN_KEY),
    keepLinkToken: (token) => window.sessionStorage.setItem(LINK_TOKEN_KEY, token),
    forgetLinkToken: () => window.sessionStorage.removeItem(LINK_TOKEN_KEY),

    completeSignIn(callbackUrl) {
      // A code works only once, so handling the same address again shares the result.
      if (completion?.url !== callbackUrl) {
        const done = manager.signinRedirectCallback(callbackUrl).then((signedIn) => {
          user = signedIn;
          signingOut = false;
        });
        completion = { url: callbackUrl, done };
      }
      return completion.done;
    },

    async signOut() {
      signingOut = true;
      // Otherwise a late answer could put the tokens back after they are removed.
      await refreshing;

      try {
        // Stops the refresh token from working, even if someone has copied it. The
        // logout page does not do this.
        await manager.revokeTokens(['refresh_token']);
      } catch {
        // Signing out here must work even when Cognito cannot be reached.
      }
      await manager.removeUser();
      window.sessionStorage.removeItem(LINK_TOKEN_KEY);
      user = null;
      completion = undefined;
      queryClient.removeQueries({ predicate: (query) => !PUBLIC_QUERIES.has(query.queryKey[0]) });
      queryClient.getMutationCache().clear();

      // Ends the session on Cognito's pages too, so the next sign-in asks for a password.
      const logout = new URLSearchParams({
        client_id: config.clientId,
        logout_uri: `${siteOrigin}/`,
      });
      navigate(`${authDomain}/logout?${logout}`);
    },
  };
}
