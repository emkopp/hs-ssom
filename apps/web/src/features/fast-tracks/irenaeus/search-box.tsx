// The search over all five books, with its results. The books are fetched at the first search,
// and no result is shown until all five are here.
import { useEffect, useState } from 'react';
import { LoadAgain } from '../../../ui/load-again.tsx';
import { Parts } from './chapter.tsx';
import type { Book } from './books.ts';
import { boldRanges, citation, cut } from './passage.ts';
import { ranges, terms, type Found } from './search.ts';

/** How many results show at a time, and how long after the last key the search is made. */
const PAGE = 30;
const PAUSE = 200;

interface Props {
  /** What is searched for now. */
  query: string;
  onQuery: (query: string) => void;
  /** All five, or none until each has arrived. */
  books: readonly Book[] | undefined;
  /** What was found in them for the words searched for. */
  found: readonly Found[];
  /** The id of a result's button, so that the page can come back to it. */
  resultId: (found: Found) => string;
  failed: boolean;
  onRetry: () => void;
  /** One whole book is shown. */
  all: boolean;
  onMode: () => void;
  onResult: (found: Found) => void;
}

/** A piece of the passage, from shortly before the first word that was found. */
function Result({ book, found, query }: { book: Book; found: Found; query: string }) {
  const { b, c, passage } = found;
  const hits = ranges(passage.text, terms(query));
  const from = Math.max(0, Math.min(...hits.map(([at]) => at)) - 90);
  const parts = cut(passage.text, {
    bold: boldRanges(b, c, passage),
    hits,
    from,
    to: from + 240,
  });
  return (
    <>
      <b>{citation(b, c, passage.n)}</b>
      {from > 0 && '…'}
      <Parts parts={parts} book={book} />…
    </>
  );
}

export function SearchBox(props: Props) {
  const { query, onQuery, books, found, resultId, failed, onRetry, all, onMode, onResult } = props;
  const [typed, setTyped] = useState(query);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (typed === query) return;
    const timer = setTimeout(() => {
      setLimit(PAGE);
      onQuery(typed);
    }, PAUSE);
    return () => clearTimeout(timer);
  }, [typed, query, onQuery]);

  const asked = terms(query).length > 0;

  const status = () => {
    if (!asked) return null;
    if (!books) return failed ? null : 'Loading all five books to search them…';
    if (found.length === 0) return 'No passage has all of those words.';
    const count = found.length === 1 ? '1 passage found' : `${found.length} passages found`;
    return found.length > limit ? `${count}, showing ${limit}` : count;
  };

  return (
    <>
      <form className="ir-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label>
          Search all five books
          <input
            id="ir-q"
            type="search"
            value={typed}
            placeholder="Try recapitulation, Polycarp, or the Spirit"
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <button type="button" onClick={onMode}>
          {all ? 'Go chapter by chapter' : 'Read it all'}
        </button>
      </form>
      <p className="ir-count" role="status">
        {status()}
      </p>
      {asked && !books && failed && (
        <div className="ir-failed">
          <p role="alert">
            The search needs all five books, and not all of them could be loaded. If trying again
            does not help, load the page again.
          </p>
          <div className="ir-failed-actions">
            <button type="button" onClick={onRetry}>
              Try again
            </button>
            <LoadAgain />
          </div>
        </div>
      )}
      {books && found.length > 0 && (
        <>
          <ul className="ir-found">
            {found.slice(0, limit).map((one) => (
              <li key={citation(one.b, one.c, one.passage.n)}>
                <button type="button" id={resultId(one)} onClick={() => onResult(one)}>
                  <Result book={books[one.b - 1]!} found={one} query={query} />
                </button>
              </li>
            ))}
          </ul>
          {found.length > limit && (
            <button type="button" className="ir-more" onClick={() => setLimit(limit + PAGE)}>
              Show more
            </button>
          )}
        </>
      )}
    </>
  );
}
