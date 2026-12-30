// "Completed" on Your account: what the school noted that the person completed
// (docs/specs/023-account-and-navigation/contracts/screens.md "Part 3: Completions"). For an
// approved person, and for anyone with completions from before.
import type { Me } from '@hs-ssom/shared';
import { useQuery } from '@tanstack/react-query';
import { CompletionCard } from '../../ui/completion-card.tsx';
import type { NotesAuth } from '../notes/api.ts';
import { referenceOf } from '../notes/reference.ts';
import { getCompletions } from './api.ts';
import { ME_KEY } from './use-me.ts';
import '../../styles/account-part.css';

export function Completed({ auth, account }: { auth: NotesAuth; account: Me }) {
  // Under the account's key, so that it goes and is read again with the account.
  const query = useQuery({
    queryKey: [...ME_KEY, 'completions'],
    queryFn: () => getCompletions(auth),
  });
  const list = query.data?.completions;
  if (account.status !== 'approved' && !list?.length) return null;

  return (
    <section className="account-part" aria-labelledby="completed-heading">
      <h2 id="completed-heading">Completed</h2>
      {list ? (
        <>
          {list.length === 0 ? (
            <p className="muted">No completions yet.</p>
          ) : (
            <ul className="done-list">
              {list.map((one) => (
                <CompletionCard key={one.id} completion={one} />
              ))}
            </ul>
          )}
          <p>
            The school's own records are the official ones. If something here is missing or wrong,
            tell the school.
          </p>
        </>
      ) : query.error ? (
        <>
          <p role="alert">Your completions could not be loaded.{referenceOf(query.error)}</p>
          <button type="button" onClick={() => void query.refetch()}>
            Retry
          </button>
        </>
      ) : (
        <p className="muted">Loading…</p>
      )}
    </section>
  );
}
