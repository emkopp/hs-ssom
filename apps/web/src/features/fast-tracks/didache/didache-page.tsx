// The Didache fast track: a road of sixteen stops, a chapter bar, the text with Riddle's notes,
// search, and topic notes. Its words are those of the owner's chosen design; the text is not reworded.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useProgress } from '../progress/context.tsx';
import { countWords } from '../progress/progress.ts';
import { CheckRow, ContinueOffer, Counts, PartCount, SpokenCount } from '../progress/pieces.tsx';
import { About } from './about.tsx';
import { readBibleSite, saveBibleSite, type BibleSite } from './bible.ts';
import { BibleSiteContext } from './bible-link.tsx';
import { ChapterBar } from './chapter-bar.tsx';
import { Chapter } from './chapter.tsx';
import { Intro } from './intro.tsx';
import { NoteBox, type NotePlace, type OpenNote } from './notes.tsx';
import { Road } from './road.tsx';
import { SearchBox } from './search-box.tsx';
import { sectionName, SECTIONS } from './sections.ts';
import { CHAPTER_NAMES, PARTS } from './study.ts';
import { CHAPTERS } from './text.ts';
import { TopicNotes } from './topics.tsx';
import './didache.css';

/** A move to a chapter, or to one of its verses. A new object each time. */
interface Move {
  c: number;
  v?: number;
}

/** Shows the chapter bar at the top and the heading below it, or the heading alone if the bar
 *  would push its first line off the screen. */
function showChapter(heading: HTMLElement) {
  const bar = document.getElementById('dd-chapters');
  // Not there in the test's browser.
  bar?.scrollIntoView?.({ block: 'start' });
  const line = (heading.firstElementChild ?? heading).getBoundingClientRect();
  if (!bar || line.top < 0 || line.bottom > window.innerHeight) {
    heading.scrollIntoView?.({ block: 'start' });
  }
}

export default function DidachePage() {
  /** The chapter being read: a new object each time, which closes the chapter bar's list. */
  const [place, setPlace] = useState({ c: 1 });
  const current = place.c;
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [move, setMove] = useState<Move | null>(null);
  const [note, setNote] = useState<NotePlace | null>(null);
  const [site, setSite] = useState<BibleSite>(readBibleSite);
  const opener = useRef<HTMLElement | null>(null);
  const progress = useProgress();
  /** Whether the reader has gone to a chapter since the page was opened. */
  const [chosen, setChosen] = useState(false);
  /** Where the last check or undo was made: the new count is spoken until the reader moves. */
  const [spokenAt, setSpokenAt] = useState<object | null>(null);

  const isRead = (c: number) => progress.read.has(sectionName(c));
  const readCount = SECTIONS.filter((name) => progress.read.has(name)).length;
  const count = countWords(readCount, SECTIONS.length, 'chapters');
  const last = CHAPTERS.find(({ n }) => sectionName(n) === progress.last)?.n;

  const go = (c: number, v?: number) => {
    progress.goneTo(sectionName(c));
    setChosen(true);
    setSpokenAt(null);
    setPlace({ c });
    setAll(false);
    setMove(v === undefined ? { c } : { c, v });
  };

  // After a move, the chapter or verse is brought into view and given the focus.
  useEffect(() => {
    if (!move) return;
    const { c, v } = move;
    const target = document.getElementById(v === undefined ? `ch-${c}-title` : `v-${c}-${v}`);
    if (!target) return;
    target.focus({ preventScroll: true });
    if (v === undefined) {
      showChapter(target);
      return;
    }
    // Not there in the test's browser.
    target.scrollIntoView?.({ block: 'center' });
    target.classList.remove('flash');
    // Reading the size makes the browser start the animation again.
    void target.offsetWidth;
    target.classList.add('flash');
  }, [move]);

  /** From "Start here" to the road. */
  const beginWalk = () => {
    const title = document.getElementById('dd-walk');
    title?.focus({ preventScroll: true });
    // Not there in the test's browser.
    title?.scrollIntoView?.({ block: 'start' });
  };

  const openNote: OpenNote = (place, button) => {
    opener.current = button;
    setNote(place);
  };

  const closeNote = useCallback(() => {
    setNote(null);
    const back = opener.current?.isConnected
      ? opener.current
      : document.querySelector<HTMLElement>('.didache .ch');
    back?.focus({ preventScroll: true });
    opener.current = null;
  }, []);

  const changeSite = (next: BibleSite) => {
    saveBibleSite(next);
    setSite(next);
  };

  const chapterAt = (c: number) => (
    <Chapter
      // Keyed, so that nothing of one chapter is reused for the next.
      key={c}
      c={c}
      query={query}
      onNote={openNote}
      read={isRead(c)}
      after={
        <CheckRow
          section={`chapter ${c}`}
          read={isRead(c)}
          onRead={(read) => {
            progress.mark(sectionName(c), read);
            setSpokenAt(place);
          }}
          count={all ? undefined : count}
        />
      }
    />
  );

  return (
    <BibleSiteContext.Provider value={site}>
      <div className={note ? 'didache with-note' : 'didache'}>
        {/* For screen readers only: "Start here" stands above the first visible title. */}
        <h1 className="sr">The Didache: The Teaching of the Twelve Apostles</h1>
        <Intro
          onBegin={beginWalk}
          offer={
            !chosen &&
            last !== undefined && (
              <ContinueOffer
                place={`chapter ${last}`}
                name={CHAPTER_NAMES[last - 1]!}
                count={count}
                onContinue={() => go(last)}
              />
            )
          }
        />

        <section className="scene" aria-labelledby="dd-walk">
          <div className="scene-title">
            <h2 id="dd-walk" tabIndex={-1}>
              There are two ways
            </h2>
            <p>Walk the Didache in sixteen stops. Choose a number on the road.</p>
          </div>
          <Road current={all ? null : current} isRead={isRead} onChoose={go} />
        </section>

        <Counts
          count={count}
          done={readCount === SECTIONS.length}
          started={readCount > 0}
          keeping={progress.keeping}
        />
        <SpokenCount words={spokenAt === place ? count : ''} />

        <nav className="partbar option-bar on-dark" aria-label="Parts of the Didache">
          {PARTS.map((part) => {
            const chapters = SECTIONS.slice(part.from - 1, part.to);
            const read = chapters.filter((name) => progress.read.has(name)).length;
            const span = (
              <small>
                {part.from === part.to
                  ? `Chapter ${part.from}`
                  : `Chapters ${part.from} to ${part.to}`}
              </small>
            );
            return (
              <button
                key={part.name}
                type="button"
                className="option"
                aria-pressed={!all && current >= part.from && current <= part.to}
                onClick={() => go(part.from)}
              >
                {part.name}
                {read === 0 ? (
                  span
                ) : (
                  <span className="ft-part-line">
                    {span} <PartCount read={read} total={chapters.length} />
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!all && <ChapterBar place={place} isRead={isRead} onChoose={go} />}

        <div className="didache-width">
          <SearchBox
            query={query}
            onQuery={setQuery}
            all={all}
            onMode={() => {
              setSpokenAt(null);
              setAll(!all);
              setMove(null);
            }}
            onResult={({ c, v }) => go(c, v)}
          />

          {all ? (
            <div className="whole">{CHAPTERS.map((chapter) => chapterAt(chapter.n))}</div>
          ) : (
            <div className="two">
              <div>
                <div className={current === 5 ? 'dark' : undefined}>{chapterAt(current)}</div>
                <div className="walk">
                  {current > 1 ? (
                    <button type="button" onClick={() => go(current - 1)}>
                      Back to {current - 1}
                    </button>
                  ) : (
                    <span />
                  )}
                  {current < CHAPTERS.length && (
                    <button
                      type="button"
                      className="button-primary"
                      onClick={() => go(current + 1)}
                    >
                      On to {current + 1}: {CHAPTER_NAMES[current]}
                    </button>
                  )}
                </div>
              </div>
              <TopicNotes c={current} />
            </div>
          )}

          <About site={site} onSite={changeSite} />
        </div>

        {note && <NoteBox place={note} onClose={closeNote} />}
      </div>
    </BibleSiteContext.Provider>
  );
}
