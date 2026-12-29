// What the header holds on the pages anyone may read: the home page, Privacy, and Page not found
// (docs/design/header-and-footer.md "What the header holds"). A visitor is offered "Sign in" and
// "Sign up", and someone signed in their pages. Nothing here waits to be drawn, and nothing
// starts a sign-in by itself. It only chooses what to show: the API decides access.
import { useState, type ReactNode } from 'react';
import type { Auth } from '../auth/auth.ts';
import { hasKept } from '../auth/kept.ts';
import { useSignInState, useSignUp, type AuthState } from '../auth/use-auth.ts';
import { useStaffRule } from '../features/account/staff-rule.ts';
import { useMe } from '../features/account/use-me.ts';
import { SiteMenu } from '../ui/site-menu.tsx';

function MemberMenu({ auth, onSignOut }: { auth: Auth; onSignOut: () => void }) {
  const account = useMe(auth);
  useStaffRule(auth, account.data);
  return <SiteMenu abilities={account.data?.abilities ?? []} onSignOut={onSignOut} />;
}

export function usePublicHeader(state: AuthState) {
  const setting = useSignUp();
  const [signingOut, setSigningOut] = useState(false);
  const auth = state.status === 'ready' ? state.auth : null;
  const signInState = useSignInState(auth);
  const signedIn = !signingOut && signInState === 'signed-in';
  // A kept sign-in is being asked about, or will be as soon as sign-in is ready. Until the
  // answer, a visitor's buttons never show.
  const checking = signInState === 'checking' || (state.status === 'loading' && hasKept());
  const unreachable = signInState === 'unreachable';
  const visitor = !signedIn && !checking && !unreachable;
  // The buttons are off until sign-in is ready. "Sign up" is there only once the settings say
  // that sign-up is open.
  const signUp = setting === 'open' && (
    <button
      type="button"
      className="button-primary"
      disabled={!auth}
      onClick={() => auth?.signUp()}
    >
      Sign up
    </button>
  );
  const signIn = (
    <button type="button" disabled={!auth} onClick={() => auth?.signIn('button')}>
      Sign in
    </button>
  );

  let action: ReactNode;
  // While signing out, the header has the dove and name only.
  if (signingOut) action = undefined;
  else if (signedIn && auth) {
    action = (
      <MemberMenu
        auth={auth}
        onSignOut={() => {
          setSigningOut(true);
          void auth.signOut();
        }}
      />
    );
  } else if (visitor) {
    action = (
      <div className="header-visitor">
        {signIn}
        {signUp}
      </div>
    );
  }

  return { action, auth, setting, signedIn, checking, unreachable, visitor, signIn, signUp };
}
