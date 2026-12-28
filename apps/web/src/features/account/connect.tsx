// Setting up an account after signing in with Amazon, and connecting Amazon to an account
// that already exists. The words are fixed by
// docs/specs/006-amazon-sign-in/contracts/pages-and-text.md, and what differs while sign-up is
// closed by docs/specs/014-production/contracts/sign-up.md "The pages". The service decides
// everything; this only shows it.
import { signinCodeSchema, type Signin } from '@hs-ssom/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import type { Auth } from '../../auth/auth.ts';
import { useSignUp } from '../../auth/use-auth.ts';
import { ApiError, SignInRequiredError } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { confirmLink, confirmSigninCode, getSignin, sendSigninCode, startLink } from './api.ts';
import { ME_KEY } from './use-me.ts';

const WRONG_CODE = 'That code did not work. Check it, or send a new one.';
const TOO_MANY = 'Too many tries. Wait a while, then try again.';
const TOOK_TOO_LONG = 'That took too long. Choose Continue with Amazon again.';
const OTHER_ACCOUNT = 'That account uses a different email address, so Amazon was not connected.';
const LINKED = 'Amazon is connected.';
const FAILED = 'Something went wrong. Nothing was changed. Try again.';

const statusOf = (error: Error | null) => (error instanceof ApiError ? error.status : undefined);

/** The words for a failure, with the reference for the server's logs when unexpected. */
function messageFor(error: Error, known: Record<number, string>) {
  return known[statusOf(error) ?? 0] ?? `${FAILED}${referenceOf(error)}`;
}

function CodeSteps({ auth, email }: { auth: Auth; email: string }) {
  const queryClient = useQueryClient();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string>();

  const failed = (error: Error, known: Record<number, string>) => {
    if (error instanceof SignInRequiredError) return auth.signIn();
    setProblem(messageFor(error, known));
  };
  const send = useMutation({
    mutationFn: () => sendSigninCode(auth),
    onMutate: () => setProblem(undefined),
    onSuccess: () => setSent(true),
    onError: (error) => failed(error, { 429: TOO_MANY }),
  });
  const confirm = useMutation({
    mutationFn: (typed: string) => confirmSigninCode(auth, typed),
    onSuccess: (account) => queryClient.setQueryData(ME_KEY, account),
    onError: (error) => failed(error, { 400: WRONG_CODE, 429: TOO_MANY }),
  });
  const busy = send.isPending || confirm.isPending;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = signinCodeSchema.safeParse({ code: code.trim() });
    if (!parsed.success) return setProblem(WRONG_CODE);
    setProblem(undefined);
    confirm.mutate(parsed.data.code);
  }

  const alert = problem && (
    <p role="alert" id="code-problem">
      {problem}
    </p>
  );

  if (!sent) {
    return (
      <>
        <p>
          You signed in with Amazon as {email}. To check that this address is yours, we will email
          you a code.
        </p>
        {alert}
        <button
          type="button"
          className="button-primary"
          disabled={busy}
          onClick={() => send.mutate()}
        >
          Email me a code
        </button>
      </>
    );
  }
  return (
    <>
      <p>Enter the 6-digit code we sent to {email}.</p>
      <form className="name-form card" onSubmit={submit}>
        <label htmlFor="code">Code</label>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          readOnly={confirm.isPending}
          aria-describedby={problem ? 'code-problem' : undefined}
          onChange={(event) => setCode(event.target.value)}
        />
        {alert}
        <button type="submit" className="button-primary" disabled={busy}>
          Confirm
        </button>
      </form>
      <p>
        <button type="button" disabled={busy} onClick={() => send.mutate()}>
          Send a new code
        </button>
      </p>
    </>
  );
}

function PasswordStep({ auth, email }: { auth: Auth; email: string }) {
  const start = useMutation({
    mutationFn: () => startLink(auth),
    onSuccess: ({ linkToken }) => {
      // Kept in this tab only, and sent back after the password sign-in.
      auth.keepLinkToken(linkToken);
      auth.signInWithPassword();
    },
    onError: (error) => {
      if (error instanceof SignInRequiredError) auth.signIn();
    },
  });
  return (
    <>
      <p>
        An account for {email} already exists. Sign in with its password once, and Amazon will be
        connected to it.
      </p>
      {start.isError && <p role="alert">{messageFor(start.error, {})}</p>}
      <button
        type="button"
        className="button-primary"
        disabled={start.isPending || start.isSuccess}
        onClick={() => start.mutate()}
      >
        Sign in with password
      </button>
    </>
  );
}

function Step({ auth, signin }: { auth: Auth; signin: Signin }) {
  const signUp = useSignUp();
  const { next, email } = signin;
  if (next === 'code' && email) return <CodeSteps auth={auth} email={email} />;
  if (next === 'password' && email) return <PasswordStep auth={auth} email={email} />;
  return (
    <>
      <p>
        {next === 'taken'
          ? `An account for ${email} already exists. Sign in the way you did before, or contact the school.`
          : `Amazon did not share an email address, so we cannot set up your account.${
              signUp === 'open' ? ' You can sign up with your email address instead.' : ''
            }`}
      </p>
      <button type="button" className="button-primary" onClick={() => void auth.signOut()}>
        Sign out
      </button>
    </>
  );
}

/** For a sign-in with no account. "otherwise" is shown when there is nothing to set up. */
export function ConnectSteps({ auth, otherwise }: { auth: Auth; otherwise: string }) {
  const signin = useQuery({
    queryKey: ['signin'],
    queryFn: () => getSignin(auth),
    retry: false,
  });
  if (signin.data) return <Step auth={auth} signin={signin.data} />;
  if (statusOf(signin.error) === 404) return <p>{otherwise}</p>;
  if (signin.error) {
    return (
      <>
        <p role="alert">{messageFor(signin.error, {})}</p>
        <button type="button" onClick={() => void signin.refetch()}>
          Retry
        </button>
      </>
    );
  }
  return <p className="muted">Loading…</p>;
}

/** Asked after the password sign-in, in the tab that started the connection. */
export function ConnectQuestion({ auth }: { auth: Auth }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(() => auth.linkToken());
  const [outcome, setOutcome] = useState<string>();

  const done = () => {
    auth.forgetLinkToken();
    setToken(null);
  };
  const connect = useMutation({
    mutationFn: (linkToken: string) => confirmLink(auth, linkToken),
    onMutate: () => setOutcome(undefined),
    onSuccess: (account) => {
      queryClient.setQueryData(ME_KEY, account);
      setOutcome('linked');
      done();
    },
    onError: (error) => {
      if (error instanceof SignInRequiredError) return auth.signIn();
      const known: Record<number, string> = { 410: TOOK_TOO_LONG, 403: OTHER_ACCOUNT };
      setOutcome(messageFor(error, known));
      // Trying these again could not work.
      if (known[statusOf(error) ?? 0]) done();
    },
  });

  if (outcome === 'linked') return <p role="status">{LINKED}</p>;
  return (
    <>
      {outcome && <p role="alert">{outcome}</p>}
      {token && (
        <div className="card">
          <p>Connect Amazon to this account? You will then be able to sign in with either.</p>
          <div className="connect-actions">
            <button
              type="button"
              className="button-primary"
              disabled={connect.isPending}
              onClick={() => connect.mutate(token)}
            >
              Connect Amazon
            </button>
            <button type="button" disabled={connect.isPending} onClick={done}>
              Not now
            </button>
          </div>
        </div>
      )}
    </>
  );
}
