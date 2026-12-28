// The Irenaeus fast track: "Start here", five mountains with nine stops, the whole text of
// "Against Heresies" with its notes, and search. Its words are those of the owner's chosen
// design; the text is not reworded (specs/017-irenaeus).
import { useQueries } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { About } from './about.tsx';
import { BibleSiteContext } from './bible-link.tsx';
import { readBibleSite, saveBibleSite, type BibleSite } from './bible.ts';
import { BOOK_NUMBERS, bookQuery, type Book } from './books.ts';
import { Chapter } from './chapter.tsx';
import { Intro } from './intro.tsx';
import { NoteBox, type NotePlace, type OpenNote } from './notes.tsx';
import { ROMAN } from './passage.ts';
import { Peaks } from './peaks.tsx';
import { SearchBox } from './search-box.tsx';
import { terms, type Found } from './search.ts';
import { PARTS, STOPS, topicOf } from './study.ts';
import { TopicNotes } from './topic.tsx';
import './irenaeus.css';

/** Where the reader is taken: what gets the focus and comes into view. A new object each time. */
interface Move {
  id: string;
  /** A passage, which is shown in the middle and lit up briefly. */
  passage?: boolean;
}

const headingOf = (c: number): Move => ({ id: `ir-ch-${c}-title` });

export default function IrenaeusPage() {
  /** The stop being read, counted from 0. */
  const [current, setCurrent] = useState(0);
  const [all, setAll] = useState(false);
  /** The book shown in "Read it all". */
  const [whole, setWhole] = useState(1);
  /** A chapter that has no stop, shown by itself. */
  const [alone, setAlone] = useState<{ b: number; c: number } | null>(null);
  const [query, setQuery] = useState('');
  const [move, setMove] = useState<Move | null>(null);
  const [note, setNote] = useState<NotePlace | null>(null);
  const [site, setSite] = useState<BibleSite>(readBibleSite);
  const opener = useRef<HTMLElement | null>(null);

  const stop = STOPS[current]!;
  const [b, c] = alone ? [alone.b, alone.c] : [stop.at[0], stop.at[1]];
  const reading = all ? whole : b;
  const searching = terms(query).length > 0;

  // Only the book being read is asked for, and all five once someone searches.
  const queries = useQueries({
    queries: BOOK_NUMBERS.map((n) => ({ ...bookQuery(n), enabled: searching || n === reading })),
  });
  const shown = queries[reading - 1]!;
  const failed = shown.isError && !shown.isFetching;

  const data = queries.map((one) => one.data);
  const books = useMemo(
    () => (data.every((book) => book !== undefined) ? (data as Book[]) : undefined),
    // Each book is one object for as long as the page is open.
    data,
  );
  const searchFailed = queries.some((one) => one.isError) && !queries.some((one) => one.isFetching);

  useEffect(() => {
    if (!move) return;
    const target = document.getElementById(move.id);
    if (!target) return;
    target.focus({ preventScroll: true });
    // Not there in the test's browser.
    target.scrollIntoView?.({ block: move.passage ? 'center' : 'start' });
    if (!move.passage) return;
    target.classList.remove('ir-flash');
    // Reading the size makes the browser start the animation again.
    void target.offsetWidth;
    target.classList.add('ir-flash');
  }, [move]);

  const go = (index: number) => {
    setCurrent(index);
    setAll(false);
    setAlone(null);
    setMove(headingOf(STOPS[index]!.at[1]));
  };

  /** A search result: at its chapter's stop, or in the chapter by itself. */
  const jump = ({ b, c, passage }: Found) => {
    const index = STOPS.findIndex(({ at }) => at[0] === b && at[1] === c);
    setAll(false);
    if (index >= 0) setCurrent(index);
    setAlone(index >= 0 ? null : { b, c });
    setMove({ id: `v-${b}-${c}-${passage.n}`, passage: true });
  };

  const openNote: OpenNote = (place, button) => {
    opener.current = button;
    setNote(place);
  };

  const closeNote = useCallback(() => {
    setNote(null);
    const back = opener.current?.isConnected
      ? opener.current
      : document.querySelector<HTMLElement>('.irenaeus .ir-ch');
    back?.focus({ preventScroll: true });
    opener.current = null;
  }, []);

  const changeSite = (next: BibleSite) => {
    saveBibleSite(next);
    setSite(next);
  };

  const retry = (chapter: number) => {
    void shown.refetch();
    setMove(headingOf(chapter));
  };

  const retrySearch = () => {
    for (const one of queries) if (one.isError) void one.refetch();
    setMove({ id: 'ir-q' });
  };

  const chapter = (number: number, reports: boolean) => (
    // Keyed by its number alone, so that the heading that has the focus stays.
    <Chapter
      key={number}
      b={reading}
      c={number}
      book={shown.data}
      failed={failed}
      reports={reports}
      onRetry={() => retry(number)}
      query={query}
      onNote={openNote}
    />
  );

  return (
    <BibleSiteContext.Provider value={site}>
      <div className={note ? 'irenaeus ir-with-note' : 'irenaeus'}>
        {/* For screen readers only: "Start here" stands above the first visible title. */}
        <h1 className="ir-sr">Irenaeus: Against Heresies</h1>
        <Intro onBegin={() => setMove({ id: 'ir-walk' })} />

        <section className="ir-scene" aria-labelledby="ir-walk">
          <div className="ir-scene-title">
            <h2 id="ir-walk" tabIndex={-1}>
              Five books, five peaks
            </h2>
            <p>See how the whole work is built, one climb at a time.</p>
          </div>
          <Peaks current={all ? null : current} onChoose={go} />
        </section>

        <nav className="ir-partbar on-dark" aria-label="Parts">
          {PARTS.map((part, index) => (
            <button
              key={part.book}
              type="button"
              aria-pressed={
                !all && current >= part.from && current < (PARTS[index + 1]?.from ?? STOPS.length)
              }
              onClick={() => go(part.from)}
            >
              Book {ROMAN[part.book]}
              <small>{part.sub}</small>
            </button>
          ))}
        </nav>

        <div className="ir-width ir-reading">
          <SearchBox
            query={query}
            onQuery={setQuery}
            books={books}
            failed={searchFailed}
            onRetry={retrySearch}
            all={all}
            onMode={() => {
              setAll(!all);
              setAlone(null);
              setMove(null);
            }}
            onResult={jump}
          />

          {all ? (
            <>
              <div className="ir-shelf" role="group" aria-label="Choose a book">
                {BOOK_NUMBERS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={n === whole}
                    onClick={() => {
                      setWhole(n);
                      setMove(headingOf(0));
                    }}
                  >
                    Book {ROMAN[n]}
                  </button>
                ))}
              </div>
              <div className="ir-whole">
                {shown.data
                  ? shown.data.chapters.map(({ n }) => chapter(n, n === 0))
                  : chapter(0, true)}
              </div>
            </>
          ) : alone ? (
            <div className="ir-alone">
              {chapter(c, true)}
              <button type="button" onClick={() => go(current)}>
                Back to stop {current + 1}
              </button>
            </div>
          ) : (
            <div className="ir-two">
              <div>
                <Chapter
                  b={b}
                  c={c}
                  book={shown.data}
                  failed={failed}
                  reports
                  onRetry={() => retry(c)}
                  query={query}
                  onNote={openNote}
                />
                <div className="ir-walk">
                  {current > 0 ? (
                    <button type="button" onClick={() => go(current - 1)}>
                      Back to {current}
                    </button>
                  ) : (
                    <span />
                  )}
                  {current < STOPS.length - 1 && (
                    <button
                      type="button"
                      className="button-primary"
                      onClick={() => go(current + 1)}
                    >
                      On to {current + 2}: {topicOf(STOPS[current + 1]!.topic).short}
                    </button>
                  )}
                </div>
              </div>
              <TopicNotes topic={topicOf(stop.topic)} />
            </div>
          )}

          <About site={site} onSite={changeSite} />
        </div>

        {note && <NoteBox place={note} onClose={closeNote} />}
      </div>
    </BibleSiteContext.Provider>
  );
}
