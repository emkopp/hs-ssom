// Where a signed-in person sees their status, and where a new one gives their name. The
// status sentences are fixed by docs/specs/004-roles-and-admin/contracts/pages-and-text.md.
// Setting up or connecting an Amazon sign-in is in connect.tsx.
import { personNameSchema, type Me } from '@hs-ssom/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState, type FormEvent } from 'react';
import type { Auth } from '../../auth/auth.ts';
import { SignInRequiredError, type NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { setName } from './api.ts';
import { ConnectQuestion, ConnectSteps } from './connect.tsx';
import { InstallNote } from './install-note.tsx';
import { useKeepingRefused } from './staff-rule.ts';
import { StayingSignedIn } from './staying-signed-in.tsx';
import { ME_KEY } from './use-me.ts';
import './account.css';

const TEXT: Record<Me['status'], string> = {
  new: 'Tell us your name to send your request to the school.',
  waiting: 'Your request is waiting for the school to review it.',
  approved: 'Your account is approved.',
  declined: 'Your request was not approved.',
  suspended: 'Your access is paused. Contact the school.',
  none: 'Your account is not set up. Contact the school.',
};

function NameForm({ auth }: { auth: NotesAuth }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string>();
  // One key for each name sent, reused when the same name is tried again.
  const submission = useRef<{ name: string; key: string }>(undefined);
  const send = useMutation({
    mutationFn: (sent: { name: string; key: string }) => setName(auth, sent.name, sent.key),
    onSuccess: (account) => queryClient.setQueryData(ME_KEY, account),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (send.isPending) return;
    const parsed = personNameSchema.safeParse(draft);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message);
      return;
    }
    setProblem(undefined);
    if (submission.current?.name !== parsed.data) {
      submission.current = { name: parsed.data, key: crypto.randomUUID() };
    }
    send.mutate(submission.current, {
      onError(error) {
        if (error instanceof SignInRequiredError) return auth.signIn();
        setProblem(`Your request was not sent. Try again.${referenceOf(error)}`);
      },
    });
  }

  return (
    <form className="name-form card" onSubmit={submit}>
      <label htmlFor="your-name">Your name</label>
      <input
        id="your-name"
        autoComplete="name"
        value={draft}
        readOnly={send.isPending}
        aria-describedby={problem ? 'your-name-problem' : undefined}
        onChange={(event) => setDraft(event.target.value)}
      />
      {problem && (
        <p role="alert" id="your-name-problem">
          {problem}
        </p>
      )}
      <button type="submit" className="button-primary" disabled={send.isPending}>
        {send.isPending ? 'Sending…' : 'Send request'}
      </button>
    </form>
  );
}

export function AccountPage({ auth, account }: { auth: Auth; account: Me }) {
  const known = account.status !== 'none';
  const keepingRefused = useKeepingRefused(account);
  return (
    <>
      <h1>Your account</h1>
      {known ? (
        <>
          <p>{TEXT[account.status]}</p>
          <ConnectQuestion auth={auth} />
        </>
      ) : (
        <ConnectSteps auth={auth} otherwise={TEXT.none} />
      )}
      {account.status === 'new' && <NameForm auth={auth} />}
      {account.status === 'approved' && account.placements.length > 0 && (
        <>
          <h2>Class and year</h2>
          {account.placements.map((one) => (
            <p key={`${one.classId} ${one.yearId}`}>
              {one.className} · {one.yearName}
            </p>
          ))}
        </>
      )}
      {account.abilities.includes('notes.own') && (
        <p>
          <Link to="/notes">Go to your notes</Link>
        </p>
      )}
      {/* A support view looks at someone else's account: the box is about this device. Staff
          have none on production. */}
      {!account.session && !keepingRefused && <StayingSignedIn auth={auth} />}
      <InstallNote />
    </>
  );
}
