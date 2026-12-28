// The Irenaeus fast track: "Start here", five mountains with nine stops, the whole text of
// "Against Heresies" with its notes, and search. Its words are those of the owner's chosen
// design; the text is not reworded (specs/017-irenaeus).
import { useQueries } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { About } from './about.tsx';
import { BibleSiteContext } from './bible-link.tsx';
import { readBibleSite, saveBibleSite, type BibleSite } from './bible.ts';
import { BOOK_NUMBERS, bookQuery, type Book } from './books.ts';
import { ChapterBar } from './chapter-bar.tsx';
import { Chapter } from './chapter.tsx';
import { Intro } from './intro.tsx';
import { NoteBox, type NotePlace, type OpenNote } from './notes.tsx';
import { ROMAN } from './passage.ts';
import { Peaks } from './peaks.tsx';
import { after, backWords, before, onWords, stopAt, topicAt, type Place } from './places.ts';
import { SearchBox } from './search-box.tsx';
import { terms, type Found } from './search.ts';
import { PARTS, STOPS } from './study.ts';
import { TopicNotes } from './topic.tsx';
import './irenaeus.css';

/** Where the reader is taken: what gets the focus and comes into view. A new object each time. */
interface Move {
  id: string;
  /** A passage, which is shown in the middle and lit up briefly. */
  passage?: boolean;
}

const headingOf = (c: number): Move => ({ id: `ir-ch-${c}-title` });

/** Shows the chapter bar at the top and the heading below it, or the heading alone if the bar
 *  would push its first line off the screen (specs/018-irenaeus-chapters/plan.md D7). */
function showChapter(heading: HTMLElement) {
  const bar = document.getElementById('ir-chapters');
  // Not there in the test's browser.
  bar?.scrollIntoView?.({ block: 'start' });
  const line = (heading.firstElementChild ?? heading).getBoundingClientRect();
  if (!bar || line.top < 0 || line.bottom > window.innerHeight) {
    heading.scrollIntoView?.({ block: 'start' });
  }
}

export default function IrenaeusPage() {
  /** The chapter being read: the stop, topic, book button, Back, and On follow from it. */
  const [place, setPlace] = useState<Place>({ b: 1, c: 8 });
  const [all, setAll] = useState(false);
  /** The book shown in "Read it all". */
  const [whole, setWhole] = useState(1);
  const [query, setQuery] = useState('');
  const [move, setMove] = useState<Move | null>(null);
  const [note, setNote] = useState<NotePlace | null>(null);
  const [site, setSite] = useState<BibleSite>(readBibleSite);
  const opener = useRef<HTMLElement | null>(null);

  const { b, c } = place;
  const stop = stopAt(place);
  const topic = topicAt(place);
  const previous = before(place);
  const next = after(place);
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
    if (!move.passage) {
      if (target.classList.contains('ir-ch')) showChapter(target);
      // Not there in the test's browser.
      else target.scrollIntoView?.({ block: 'start' });
      return;
    }
    target.scrollIntoView?.({ block: 'center' });
    target.classList.remove('ir-flash');
    // Reading the size makes the browser start the animation again.
    void target.offsetWidth;
    target.classList.add('ir-flash');
  }, [move]);

  /** To a chapter: its heading takes the focus at once. */
  const go = (to: Place) => {
    // A new object each time, which puts the chapter bar back around it.
    setPlace({ b: to.b, c: to.c });
    setAll(false);
    setMove(headingOf(to.c));
  };

  const goStop = (index: number) => {
    const [b, c] = STOPS[index]!.at;
    go({ b, c });
  };

  /** A search result: its passage, in its chapter. */
  const jump = ({ b, c, passage }: Found) => {
    setPlace({ b, c });
    setAll(false);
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
          <Peaks current={all || stop < 0 ? null : stop} onChoose={goStop} />
        </section>

        <nav className="ir-partbar on-dark" aria-label="Parts">
          {PARTS.map((part) => (
            <button
              key={part.book}
              type="button"
              aria-pressed={!all && part.book === b}
              onClick={() => goStop(part.from)}
            >
              Book {ROMAN[part.book]}
              <small>{part.sub}</small>
            </button>
          ))}
        </nav>

        {!all && <ChapterBar place={place} onChoose={go} />}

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
          ) : (
            // One layout with or without a topic, so that the heading stays the same element.
            <div className={topic ? 'ir-two' : 'ir-alone'}>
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
                  {previous ? (
                    <button type="button" onClick={() => go(previous)}>
                      {backWords(place, previous)}
                    </button>
                  ) : (
                    <span />
                  )}
                  {next && (
                    <button type="button" className="button-primary" onClick={() => go(next)}>
                      {onWords(place, next)}
                    </button>
                  )}
                </div>
              </div>
              {topic && <TopicNotes topic={topic} />}
            </div>
          )}

          <About site={site} onSite={changeSite} />
        </div>

        {note && <NoteBox place={note} onClose={closeNote} />}
      </div>
    </BibleSiteContext.Provider>
  );
}
