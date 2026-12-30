// The Irenaeus fast track: "Start here", five mountains with nine stops, the whole text of
// "Against Heresies" with its notes, and search. Its words are those of the owner's chosen
// design; the text is not reworded (docs/specs/017-irenaeus). The page address names what is
// being read, so that the browser can come back to it (docs/specs/019-irenaeus-place/plan.md).
import { useQueries } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useProgress } from '../progress/context.tsx';
import { countWords } from '../progress/progress.ts';
import { CheckRow, ContinueOffer, Counts, PartCount, SpokenCount } from '../progress/pieces.tsx';
import { About } from './about.tsx';
import {
  addressOf,
  readAddress,
  SECTIONS,
  sectionsOf,
  STOP_SECTIONS,
  type Shown,
} from './address.ts';
import { BibleSiteContext } from './bible-link.tsx';
import { readBibleSite, saveBibleSite, type BibleSite } from './bible.ts';
import { BOOK_NUMBERS, bookQuery, type Book } from './books.ts';
import { ChapterBar } from './chapter-bar.tsx';
import { Chapter } from './chapter.tsx';
import { Intro } from './intro.tsx';
import { CHAPTER_ROW, matches, ONE_COLUMN, useMatches } from './media.ts';
import { NoteBox, type NotePlace, type OpenNote } from './notes.tsx';
import { ROMAN } from './passage.ts';
import { Peaks } from './peaks.tsx';
import {
  after,
  backWords,
  before,
  careAt,
  entriesIn,
  onWords,
  placeName,
  stopAt,
  topicAt,
  type Place,
} from './places.ts';
import { SearchBox } from './search-box.tsx';
import { search, terms, type Found } from './search.ts';
import { PARTS, STOPS } from './study.ts';
import { SUBTITLES } from './subtitles.ts';
import { CareNotes, TopicNotes } from './topic.tsx';
import './irenaeus.css';

/** Where the reader is taken: what gets the focus and comes into view. A new object each time. */
interface Move {
  id: string;
  /** Not a heading: a passage or a search result, shown in the middle (a passage is also lit up
   *  briefly), or a stop of the picture, shown below the picture's title. */
  as?: 'passage' | 'result' | 'picture';
}

const headingOf = (c: number): Move => ({ id: `ir-ch-${c}-title` });
const resultId = ({ b, c, passage }: Found) => `ir-res-${b}-${c}-${passage.n}`;

/** What stands below "Start here" at the plain address. */
const PLAIN: Place = { b: 1, c: 8 };

/** The chapter of a book's first stop, which its button opens. */
function firstStop(book: number): Place {
  const [b, c] = STOPS[PARTS.find((part) => part.book === book)!.from]!.at;
  return { b, c };
}

/** Shows the book buttons at the top where the chapter row shows, else the chapter bar, with
 *  the heading below. Each gives way to the next, ending at the heading alone, if it would push
 *  the heading's first line off the screen (docs/specs/018-irenaeus-chapters, "Moving"). */
function showChapter(heading: HTMLElement) {
  const bar = document.getElementById('ir-chapters');
  const parts = matches(CHAPTER_ROW) ? document.getElementById('ir-parts') : null;
  // None in "Read it all", where there is no chapter bar.
  const tops = bar ? [parts, bar, heading] : [heading];
  for (const top of tops) {
    if (!top) continue;
    // Not there in the test's browser.
    top.scrollIntoView?.({ block: 'start' });
    const line = (heading.firstElementChild ?? heading).getBoundingClientRect();
    if (line.top >= 0 && line.bottom <= window.innerHeight) return;
  }
}

export default function IrenaeusPage() {
  const { history } = useRouter();
  /** What the address named when the page was opened. */
  const [opened] = useState(() => readAddress(history.location.hash));
  /** The chapter last read: the stop, topic, Back, and On follow from it. */
  const [place, setPlace] = useState<Place>(() => {
    if (!opened) return PLAIN;
    return opened.c === null ? firstStop(opened.b) : { b: opened.b, c: opened.c };
  });
  const [all, setAll] = useState(opened?.c === null);
  /** The book shown in "Read it all". */
  const [whole, setWhole] = useState(opened?.b ?? 1);
  const [query, setQuery] = useState('');
  /** The search result opened last, of the words now searched for. */
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [move, setMove] = useState<Move | null>(() => (opened ? headingOf(opened.c ?? 0) : null));
  const [note, setNote] = useState<NotePlace | null>(null);
  const [site, setSite] = useState<BibleSite>(readBibleSite);
  const opener = useRef<HTMLElement | null>(null);
  const progress = useProgress();
  const { goneTo } = progress;
  /** The chapter checked or undone last: its count is spoken until the reader moves. */
  const [checked, setChecked] = useState<Place | null>(null);

  const isRead = (at: Place) => progress.read.has(addressOf(at));
  const readOf = (names: readonly string[]) =>
    names.filter((name) => progress.read.has(name)).length;
  const stopsRead = readOf(STOP_SECTIONS);
  const stopsCount = countWords(stopsRead, STOPS.length, 'stops');
  const sectionsRead = readOf(SECTIONS);
  /** The count that a chapter's check changes: the stops at a stop, else its book's. */
  const countAt = (at: Place) =>
    stopAt(at) >= 0
      ? stopsCount
      : `${readOf(sectionsOf(at.b))} of ${entriesIn(at.b)} read in Book ${ROMAN[at.b]}`;
  // The offer to continue is made at the plain address alone.
  const kept = progress.last === null ? undefined : readAddress(`#${progress.last}`);
  const offered =
    kept && kept.c !== null && !readAddress(history.location.hash)
      ? { b: kept.b, c: kept.c }
      : null;

  const { b, c } = place;
  const stop = stopAt(place);
  const topic = topicAt(place);
  const care = careAt(place);
  const previous = before(place);
  const next = after(place);
  const reading = all ? whole : b;
  const searching = terms(query).length > 0;
  // In one column the topic stands between the heading and the text, in the page's own order.
  const oneColumn = useMatches(ONE_COLUMN);
  // What stands beside the chapter: its topic, or a box of its own.
  const side = topic ? <TopicNotes topic={topic} /> : care && <CareNotes text={care} />;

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
  const found = useMemo(() => (books ? search(books, query) : []), [books, query]);

  // Opening the address of a chapter is a choice of it. What shows at any other address is not.
  useEffect(() => {
    if (opened && opened.c !== null) goneTo(addressOf(opened));
  }, [opened, goneTo]);

  // The page puts the reader where the address says, so the browser is not to put back its own
  // earlier scroll position afterwards (plan.md D7).
  useEffect(() => {
    const was = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = was;
    };
  }, []);

  // Follows the browser's Back and Forward, and an address typed over this one. What the page
  // itself writes is not answered (plan.md D4).
  useEffect(() => {
    const { pathname, hash } = history.location;
    // An address that names nothing gives way to the plain one, with no step.
    if (hash && !readAddress(hash)) history.replace(pathname);
    return history.subscribe(({ location, action }) => {
      const moved = action.type === 'BACK' || action.type === 'FORWARD' || action.type === 'GO';
      if (!moved || location.pathname !== pathname) return;
      const shown = readAddress(location.hash);
      setChecked(null);
      if (!shown) {
        if (location.hash) history.replace(pathname);
        setPlace({ ...PLAIN });
        setAll(false);
        setMove(null);
      } else if (shown.c === null) {
        setWhole(shown.b);
        setAll(true);
        setMove(headingOf(0));
      } else {
        goneTo(addressOf(shown));
        setPlace({ b: shown.b, c: shown.c });
        setAll(false);
        setMove(headingOf(shown.c));
      }
    });
  }, [history, goneTo]);

  useEffect(() => {
    if (!move) return;
    const target = document.getElementById(move.id);
    if (!target) return;
    target.focus({ preventScroll: true });
    // "scrollIntoView" is not there in the test's browser.
    if (!move.as) {
      if (target.classList.contains('ir-ch')) showChapter(target);
      else target.scrollIntoView?.({ block: 'start' });
      return;
    }
    if (move.as === 'picture') {
      document.getElementById('ir-walk')?.scrollIntoView?.({ block: 'start' });
      // Only if it is not in view, also inside the picture, which scrolls on a narrow screen.
      const stopAndLabel = target.closest('.ir-place');
      stopAndLabel?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      return;
    }
    target.scrollIntoView?.({ block: 'center' });
    if (move.as !== 'passage') return;
    target.classList.remove('ir-flash');
    // Reading the size makes the browser start the animation again.
    void target.offsetWidth;
    target.classList.add('ir-flash');
  }, [move]);

  // A whole book's preface cannot be put at the top before the book is there, because the page
  // is still too short. It is put there when the book arrives, unless the reader has scrolled.
  const arrived = shown.data !== undefined;
  const scrolledTo = useRef<number | null>(null);
  useEffect(() => {
    if (!all || !move || move.as) return;
    if (!arrived) {
      scrolledTo.current = window.scrollY;
      return;
    }
    const heading = document.getElementById(move.id);
    if (scrolledTo.current === window.scrollY && heading && document.activeElement === heading) {
      showChapter(heading);
    }
    scrolledTo.current = null;
  }, [all, move, arrived]);

  /** Writes the address of what is to be shown: one step, unless it is shown already. */
  const record = (to: Shown) => {
    const { pathname, hash } = history.location;
    const now = addressOf(all ? { b: whole, c: null } : place);
    const name = addressOf(to);
    // The plain address first gets the name of what is shown, so that Back leads to it
    // (plan.md D5, D6). Without "flush", the two writes would be joined into one.
    if (!hash) {
      history.replace(`${pathname}#${now}`);
      history.flush();
    }
    if (name !== now) history.push(`${pathname}#${name}`);
  };

  /** To a chapter: its heading takes the focus at once. */
  const go = (to: Place) => {
    record(to);
    goneTo(addressOf(to));
    setChecked(null);
    // A new object each time, which puts the chapter bar back around it.
    setPlace({ b: to.b, c: to.c });
    setAll(false);
    setMove(headingOf(to.c));
  };

  /** In "Read it all", to a whole book, at its preface. */
  const goWhole = (book: number) => {
    record({ b: book, c: null });
    setChecked(null);
    setWhole(book);
    setMove(headingOf(0));
  };

  /** Into "Read it all" with the book being read, or out of it to the chapter last read if it
   *  is in the book shown (plan.md D8). Nothing scrolls, and the focus stays. */
  const changeMode = () => {
    const to = place.b === whole ? place : firstStop(whole);
    record(all ? to : { b: place.b, c: null });
    setChecked(null);
    if (all) setPlace({ ...to });
    else setWhole(place.b);
    setAll(!all);
    setMove(null);
  };

  const goStop = (index: number) => {
    const [b, c] = STOPS[index]!.at;
    go({ b, c });
  };

  /** A search result: its passage, in its chapter. */
  const jump = (result: Found) => {
    const { b, c, passage } = result;
    record({ b, c });
    goneTo(addressOf({ b, c }));
    setChecked(null);
    setLastResult(resultId(result));
    setPlace({ b, c });
    setAll(false);
    setMove({ id: `v-${b}-${c}-${passage.n}`, as: 'passage' });
  };

  const changeQuery = useCallback((words: string) => {
    setQuery(words);
    setLastResult(null);
  }, []);

  const toResults = () => setMove({ id: lastResult ?? resultId(found[0]!), as: 'result' });
  const resultsLink = found.length > 0 && (
    <button type="button" className="ir-link" onClick={toResults}>
      Back to the results
    </button>
  );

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

  const checkRow = (at: Place) => (
    <CheckRow
      section={at.c ? `chapter ${at.c}` : 'the preface'}
      read={isRead(at)}
      onRead={(read) => {
        progress.mark(addressOf(at), read);
        setChecked(at);
      }}
      count={all ? undefined : countAt(at)}
    />
  );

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
      read={isRead({ b: reading, c: number })}
      after={checkRow({ b: reading, c: number })}
    />
  );

  return (
    <BibleSiteContext.Provider value={site}>
      <div className={note ? 'irenaeus ir-with-note' : 'irenaeus'}>
        {/* For screen readers only: "Start here" stands above the first visible title. */}
        <h1 className="ir-sr">Irenaeus: Against Heresies</h1>
        <Intro
          onBegin={() => setMove({ id: 'ir-walk' })}
          offer={
            offered && (
              <ContinueOffer
                place={offered.c ? placeName(offered) : `the Book ${ROMAN[offered.b]} preface`}
                name={SUBTITLES[offered.b - 1]![offered.c]!}
                count={stopsCount}
                onContinue={() => go(offered)}
              />
            )
          }
        />

        <section className="ir-scene" aria-labelledby="ir-walk">
          <div className="ir-scene-title">
            <h2 id="ir-walk" tabIndex={-1}>
              Five books, five peaks
            </h2>
            <p>See how the whole work is built, one climb at a time.</p>
          </div>
          <Peaks current={all || stop < 0 ? null : stop} isRead={isRead} onChoose={goStop} />
        </section>

        <Counts
          count={stopsCount}
          done={stopsRead === STOPS.length}
          started={sectionsRead > 0}
          more={countWords(sectionsRead, SECTIONS.length, 'chapters and prefaces')}
          keeping={progress.keeping}
        />
        <SpokenCount words={checked ? countAt(checked) : ''} />

        <nav id="ir-parts" className="ir-partbar option-bar on-dark" aria-label="Parts">
          {PARTS.map((part) => {
            const read = readOf(sectionsOf(part.book));
            const name = `Book ${ROMAN[part.book]}`;
            return (
              <button
                key={part.book}
                type="button"
                className="option"
                aria-pressed={part.book === reading}
                onClick={() => (all ? goWhole(part.book) : goStop(part.from))}
              >
                {read === 0 ? (
                  name
                ) : (
                  <span className="ft-part-line">
                    <span>{name}</span> <PartCount read={read} total={entriesIn(part.book)} />
                  </span>
                )}
                <small>{part.sub}</small>
              </button>
            );
          })}
        </nav>

        {!all && <ChapterBar place={place} isRead={isRead} onChoose={go} />}

        <div className="ir-width ir-reading">
          <SearchBox
            query={query}
            onQuery={changeQuery}
            books={books}
            found={found}
            resultId={resultId}
            failed={searchFailed}
            onRetry={retrySearch}
            all={all}
            onMode={changeMode}
            onResult={jump}
          />

          {all ? (
            <div className="ir-whole">
              {shown.data
                ? shown.data.chapters.map(({ n }) => chapter(n, n === 0))
                : chapter(0, true)}
            </div>
          ) : (
            // One layout with or without a topic, so that the heading stays the same element.
            <div className={side ? 'ir-two' : 'ir-alone'}>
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
                  back={resultsLink}
                  note={oneColumn && side}
                  read={isRead(place)}
                  after={checkRow(place)}
                />
                <div className="ir-walk">
                  {previous ? (
                    <button type="button" onClick={() => go(previous)}>
                      {backWords(place, previous)}
                    </button>
                  ) : (
                    <span />
                  )}
                  {resultsLink}
                  {next ? (
                    <button type="button" className="button-primary" onClick={() => go(next)}>
                      {onWords(place, next)}
                    </button>
                  ) : (
                    // Keeps the link between the two ends.
                    resultsLink && <span />
                  )}
                </div>
                {stop >= 0 && (
                  <p className="ir-onward">
                    <button
                      type="button"
                      className="ir-link"
                      onClick={() => setMove({ id: `ir-stop-${stop + 1}`, as: 'picture' })}
                    >
                      {stop < STOPS.length - 1
                        ? 'Choose the next stop in the picture'
                        : 'Back to the picture'}
                    </button>
                  </p>
                )}
              </div>
              {!oneColumn && side}
            </div>
          )}

          <About site={site} onSite={changeSite} />
        </div>

        {note && <NoteBox place={note} onClose={closeNote} />}
      </div>
    </BibleSiteContext.Provider>
  );
}
