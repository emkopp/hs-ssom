// Sign-in with the Cognito sign-in pages (contracts/web-and-auth.md "Sign-in").
//
// The oidc-client-ts library does the protocol work: "authorization code with PKCE", in
// which a one-time secret kept in this tab makes a stolen sign-in code useless.
//
// Tokens and that secret are kept in sessionStorage, which belongs to one tab, survives a
// reload, and is emptied when the tab closes. Only for someone who ticked "Keep me signed in
// on this device" is the refresh token also kept for other tabs (ADR 0031; kept.ts), and a
// new tab asks Cognito about it before it shows who is signed in.
//
// The library's error for a refused request holds the form that was sent, with the refresh
// token in it. It is looked at here and dropped: never passed on, logged, or cached.
import type { RuntimeConfig } from '@hs-ssom/shared';
import type { QueryClient } from '@tanstack/react-query';
import {
  ErrorResponse,
  InMemoryWebStorage,
  User,
  UserManager,
  WebStorageStateStore,
  type INavigator,
  type UserProfile,
} from 'oidc-client-ts';
import {
  isKeptChange,
  isMarked,
  keepToken,
  keptToken,
  mark,
  removeKeptToken,
  unmark,
} from './kept.ts';

export const CALLBACK_PATH = '/auth/callback';

/** Cached data that is not private, so signing out keeps it. */
const PUBLIC_QUERIES: ReadonlySet<unknown> = new Set(['runtime-config', 'auth']);

const REQUEST_TIMEOUT_SECONDS = 10;

const SCOPE = 'openid email';

/** How long Cognito lets a refresh token work: "refresh_token_validity" in infra/modules/auth. */
export const KEPT_DAYS = 7;

/** Where the tab keeps the token that connects an Amazon sign-in to a password account. */
const LINK_TOKEN_KEY = 'hs-ssom.link-token';

/**
 * Where this tab stands:
 * - "none": not signed in, and nothing kept
 * - "checking": asking Cognito about a kept sign-in
 * - "signed-in": this tab has tokens
 * - "unreachable": the check got neither tokens nor a refusal, so the entry stays
 * - "expired": Cognito refused a kept sign-in
 * - "elsewhere": the kept sign-in that this tab used was removed or replaced in another tab
 */
export type SignInState =
  'none' | 'checking' | 'signed-in' | 'unreachable' | 'expired' | 'elsewhere';

/** A kept sign-in could not be renewed, and has not ended. It carries nothing. */
export class SignInUnreachableError extends Error {
  override name = 'SignInUnreachableError';
}

export interface Auth {
  /** Restores a sign-in kept from an earlier page load. It does not wait for Cognito. */
  load(): Promise<void>;
  /** Where the tab stands. With "subscribe", pages follow it. */
  state(): SignInState;
  /** Calls back when the state changes, or another tab changes what the browser keeps. */
  subscribe(listener: () => void): () => void;
  /** Asks again about a kept sign-in that could not be checked. */
  retry(): void;
  /** The current access token, or null when signed out. It may have expired. */
  accessToken(): string | null;
  /**
   * The lasting ID of the account signed in (the token's "sub"), or null whenever
   * accessToken() is. It is the person signed in, also in a support view.
   */
  accountId(): string | null;
  /**
   * Tries once to get a new token. False when there is none to get. For a kept sign-in it
   * throws SignInUnreachableError when Cognito neither gives tokens nor refuses.
   */
  refresh(): Promise<boolean>;
  /**
   * Leaves for the sign-in page. A button that a person presses says so. Without that, as
   * when a request was refused, it stays where the page says why, so that the message is seen
   * (plan D13).
   */
  signIn(from?: 'button'): void;
  /** Leaves for the sign-up page. A new user comes back signed in. */
  signUp(): void;
  /** Whether this tab's sign-in is the one the browser keeps. */
  kept(): boolean;
  /** When a sign-in ends if it is kept, or null when that cannot be read. */
  keptUntil(): Date | null;
  /** Keeps this tab's sign-in, or stops keeping it. False if the browser cannot keep it. */
  setKept(keep: boolean): boolean;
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
  /**
   * The page is the one Cognito returned to. Nothing kept is checked there, unless finishing
   * the sign-in fails.
   */
  returning?: boolean;
}

/** Cognito's refusal of a token. Everything else is a failure to reach it (ADR 0031, 7). */
const isRefusal = (error: unknown) =>
  error instanceof ErrorResponse && error.error === 'invalid_grant';

/** Whether the sign-in that started this one was kept: only connecting Amazon says so. */
const askedToKeep = (state: unknown) => (state as { keep?: unknown } | undefined)?.keep === true;

/** The time of the sign-in, from the ID token, which the library leaves out of the profile. */
function signedInAt(idToken: string | undefined): number | null {
  try {
    const claims = atob((idToken ?? '').split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/'));
    const { auth_time: at } = JSON.parse(claims) as { auth_time?: unknown };
    return typeof at === 'number' ? at : null;
  } catch {
    return null;
  }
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
  const managerFor = (startAt: '/oauth2/authorize' | '/signup', userStore = store) =>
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
        scope: SCOPE,
        userStore,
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
  /** Why there is no user. */
  let without: 'none' | 'checking' | 'unreachable' | 'expired' | 'elsewhere' = 'none';
  /** Counts the changes of who is signed in, so that a late answer is dropped. */
  let generation = 0;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());

  /**
   * False when this tab uses the kept sign-in and the browser now keeps another, or none.
   * With no rotation the refresh token stays the same for as long as the sign-in lasts
   * (ADR 0031, 10); with it, tabs would end each other's sign-in here.
   */
  const belongs = (tokens: User) => !isMarked() || keptToken() === tokens.refresh_token;

  /**
   * Drops what was read for whoever was signed in, so that it is not shown to the next one. A
   * read that is still running is cancelled with it, and its answer goes nowhere.
   */
  const dropRead = () =>
    queryClient.removeQueries({ predicate: (query) => !PUBLIC_QUERIES.has(query.queryKey[0]) });

  /** Forgets the sign-in in this tab, and everything read with it. */
  async function clearTab(): Promise<void> {
    user = null;
    completion = undefined;
    unmark();
    await manager.removeUser();
    window.sessionStorage.removeItem(LINK_TOKEN_KEY);
    dropRead();
    queryClient.getMutationCache().clear();
  }

  /** The kept sign-in ended. Nothing is revoked: whoever ended it has done that. */
  function end(why: 'expired' | 'elsewhere'): void {
    generation += 1;
    without = why;
    void clearTab();
    changed();
  }

  /** Ends a tab that no longer belongs, after React has finished drawing. */
  let dropping = false;
  function dropSoon(): void {
    if (dropping) return;
    dropping = true;
    queueMicrotask(() => {
      dropping = false;
      compare();
    });
  }

  function compare(): void {
    if (user && !signingOut && !belongs(user)) end('elsewhere');
    // The box on Your account shows how things are.
    else changed();
  }

  /** Stops a token from working. Signing in and out here must not depend on it. */
  async function revoke(refreshToken: string): Promise<void> {
    try {
      const other = managerFor(
        '/oauth2/authorize',
        new WebStorageStateStore({ store: new InMemoryWebStorage() }),
      );
      await other.storeUser(userOf(refreshToken));
      await other.revokeTokens(['refresh_token']);
    } catch {
      // Cognito could not be reached. The token stops working when its 7 days end.
    }
  }

  /** What the library needs to renew a kept sign-in. The scope makes it check the ID token. */
  const userOf = (refreshToken: string) =>
    new User({
      access_token: '',
      token_type: 'Bearer',
      refresh_token: refreshToken,
      scope: SCOPE,
      profile: {} as UserProfile,
    });

  /**
   * Asks Cognito about the kept sign-in. Its tokens reach the tab only once they are here and
   * the browser still keeps the same token.
   */
  async function check(token: string): Promise<void> {
    const asked = generation;
    let tokens: User | null = null;
    let refused = false;
    try {
      const checker = managerFor(
        '/oauth2/authorize',
        new WebStorageStateStore({ store: new InMemoryWebStorage() }),
      );
      await checker.storeUser(userOf(token));
      tokens = await checker.signinSilent();
    } catch (error) {
      refused = isRefusal(error);
    }
    if (asked !== generation || signingOut) return;
    // Another tab changed what is kept while Cognito was answering.
    if (keptToken() !== token) return look();
    if (refused) {
      removeKeptToken();
      without = 'expired';
    } else if (tokens?.access_token && mark()) {
      await manager.storeUser(tokens);
      user = tokens;
      without = 'none';
    } else {
      without = 'unreachable';
    }
    changed();
  }

  /** Starts a check of what the browser keeps, if there is something. */
  function look(): void {
    const token = user ? null : keptToken();
    without = token === null ? 'none' : 'checking';
    changed();
    if (token !== null) {
      void check(token).catch(() => {
        // The tab could not keep the tokens.
        without = 'unreachable';
        changed();
      });
    }
  }

  async function refreshOnce(): Promise<boolean> {
    const asked = generation;
    const kept = isMarked();
    const token = user?.refresh_token;
    try {
      const refreshed = await manager.signinSilent();
      if (asked !== generation) {
        // The library has already stored the late answer: put back what the tab has now, which
        // may be another person's sign-in.
        await (user ? manager.storeUser(user) : manager.removeUser());
        return false;
      }
      if (refreshed && !belongs(refreshed)) {
        end('elsewhere');
        return false;
      }
      if (refreshed && (!kept || refreshed.access_token)) {
        user = refreshed;
        changed();
        return true;
      }
    } catch (error) {
      if (!kept) return false;
      if (asked !== generation || signingOut) return false;
      if (isRefusal(error)) {
        // Refused because another tab signed out is not the same as having ended.
        const stillKept = keptToken() === token;
        if (stillKept) removeKeptToken();
        end(stillKept ? 'expired' : 'elsewhere');
        return false;
      }
    }
    if (!kept) return false;
    throw new SignInUnreachableError();
  }

  function refresh(): Promise<boolean> {
    // Without a refresh token, the library would try a hidden frame instead.
    if (signingOut || !user?.refresh_token) return Promise.resolve(false);
    if (!belongs(user)) {
      end('elsewhere');
      return Promise.resolve(false);
    }
    // Requests refused at the same moment share one refresh.
    refreshing ??= refreshOnce().finally(() => {
      refreshing = undefined;
    });
    return refreshing;
  }

  /** The tokens to use: none once signing out, or once the tab stopped belonging. */
  function current(): User | null {
    if (signingOut || !user) return null;
    if (belongs(user)) return user;
    dropSoon();
    return null;
  }

  function state(): SignInState {
    if (signingOut) return 'none';
    if (current()) return 'signed-in';
    return user ? 'elsewhere' : without;
  }

  const onStorage = (event: StorageEvent) => {
    if (isKeptChange(event.key)) compare();
  };
  const onShown = () => {
    if (document.visibilityState === 'visible') compare();
  };

  function subscribe(listener: () => void): () => void {
    if (listeners.size === 0) {
      window.addEventListener('storage', onStorage);
      window.addEventListener('pageshow', onShown);
      document.addEventListener('visibilitychange', onShown);
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onShown);
      document.removeEventListener('visibilitychange', onShown);
    };
  }

  /**
   * A finished sign-in replaces what the browser kept (ADR 0031, 6). Gives the replaced token,
   * to be revoked once the tab has changed over: waiting for that in between would leave the
   * new mark beside the old tokens, and the tab would take itself for replaced.
   */
  function replaceKept(signedIn: User): string | null {
    const old = keptToken();
    unmark();
    if (old !== null) removeKeptToken();
    const token = signedIn.refresh_token;
    if (askedToKeep(signedIn.state) && token && !(keepToken(token) && mark())) removeKeptToken();
    return old !== token ? old : null;
  }

  return {
    async load() {
      user = await manager.getUser();
      // Removes what is left of sign-ins that were started and never finished.
      await manager.clearStaleState();
      // In the same step, so that no page is drawn as a visitor's first.
      if (options.returning) return;
      if (!user) look();
      else if (!belongs(user)) end('elsewhere');
    },

    state,
    subscribe,
    retry() {
      if (without === 'unreachable') look();
    },

    accessToken: () => current()?.access_token ?? null,

    accountId: () => current()?.profile.sub ?? null,

    refresh,

    signIn(from) {
      if (from !== 'button') {
        const now = state();
        if (now !== 'none' && now !== 'signed-in') return;
        // Another tab may have kept a sign-in since this one was opened.
        if (now === 'none' && !signingOut && keptToken() !== null) return look();
      }
      signingOut = false;
      void manager.signinRedirect();
    },

    signUp() {
      signingOut = false;
      void signUpManager.signinRedirect();
    },

    kept: () => {
      const tokens = current();
      return tokens !== null && isMarked();
    },

    keptUntil() {
      const at = signedInAt(current()?.id_token);
      return at === null ? null : new Date((at + KEPT_DAYS * 24 * 60 * 60) * 1000);
    },

    setKept(keep) {
      const token = current()?.refresh_token;
      if (!token) return false;
      if (keep) {
        const old = keptToken();
        if (!keepToken(token)) return false;
        if (!mark()) {
          removeKeptToken();
          return false;
        }
        if (old !== null && old !== token) void revoke(old);
      } else if (isMarked()) {
        // The mark first, so that this tab does not find itself ended.
        unmark();
        removeKeptToken();
      }
      changed();
      return true;
    },

    signInWithPassword() {
      signingOut = false;
      // Connecting Amazon signs in again: a kept sign-in stays kept.
      const keep = current() !== null && isMarked();
      void manager.signinRedirect({
        // Passed to Cognito's page and back in the tab, and never in the address.
        ...(keep ? { state: { keep: true } } : {}),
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
        const done = manager.signinRedirectCallback(callbackUrl).then(
          async (signedIn) => {
            generation += 1;
            without = 'none';
            signingOut = false;
            // Before the tab's new tokens are used, so that it is not compared with the old.
            const replaced = replaceKept(signedIn);
            user = signedIn;
            // A renewal for an earlier sign-in may have written over what the library stored.
            await manager.storeUser(signedIn);
            // Another person may have been signed in in this tab, and pages already read theirs.
            dropRead();
            changed();
            if (replaced !== null) await revoke(replaced);
          },
          (error: unknown) => {
            // The next page is then right about what the browser keeps.
            if (!user) look();
            throw error;
          },
        );
        completion = { url: callbackUrl, done };
      }
      return completion.done;
    },

    async signOut() {
      signingOut = true;
      // What is kept goes first, also when this tab does not use it: nobody is to be signed in
      // on the next page.
      const kept = keptToken();
      removeKeptToken();
      unmark();
      // Otherwise a late answer could put the tokens back after they are removed.
      await refreshing?.catch(() => {});
      const own = (await manager.getUser().catch(() => null))?.refresh_token;

      try {
        // Stops the refresh token from working, even if someone has copied it. The
        // logout page does not do this.
        await manager.revokeTokens(['refresh_token']);
      } catch {
        // Signing out here must work even when Cognito cannot be reached.
      }
      if (kept !== null && kept !== own) await revoke(kept);
      generation += 1;
      without = 'none';
      await clearTab();

      // Ends the session on Cognito's pages too, so the next sign-in asks for a password.
      const logout = new URLSearchParams({
        client_id: config.clientId,
        logout_uri: `${siteOrigin}/`,
      });
      navigate(`${authDomain}/logout?${logout}`);
    },
  };
}
