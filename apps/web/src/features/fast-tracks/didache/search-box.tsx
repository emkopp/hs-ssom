// The search over the whole text, with its results.
import { VerseText } from './chapter.tsx';
import { search, type VersePlace } from './search.ts';

interface Props {
  query: string;
  onQuery: (query: string) => void;
  /** All chapters are on one page. */
  all: boolean;
  onMode: () => void;
  onResult: (place: VersePlace) => void;
}

export function SearchBox({ query, onQuery, all, onMode, onResult }: Props) {
  const asked = query.trim() !== '';
  const found = asked ? search(query) : [];
  return (
    <>
      <form className="search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label>
          Search the whole text
          <input
            type="search"
            value={query}
            placeholder="Try fasting, dogs, or trumpet"
            autoComplete="off"
            onChange={(event) => onQuery(event.target.value)}
          />
        </label>
        <button type="button" onClick={onMode}>
          {all ? 'Go stop by stop' : 'Read it all'}
        </button>
      </form>
      <p className={asked && found.length === 0 ? 'count muted' : 'count'} role="status">
        {asked &&
          (found.length > 0 ? `${found.length} verses found` : 'No verse has all of those words.')}
      </p>
      {found.length > 0 && (
        <ul className="found">
          {found.map(({ c, v }) => (
            <li key={`${c}.${v}`}>
              <button type="button" onClick={() => onResult({ c, v })}>
                <b>
                  {c}.{v}
                </b>{' '}
                <VerseText c={c} v={v} query={query} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
