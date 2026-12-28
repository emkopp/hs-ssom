// The Didache fast track: a road of sixteen stops, a chapter bar, the text with Riddle's notes,
// search, and topic notes. Its words are those of the owner's chosen design; the text is not reworded.
import { useCallback, useEffect, useRef, useState } from 'react';
import { About } from './about.tsx';
import { readBibleSite, saveBibleSite, type BibleSite } from './bible.ts';
import { BibleSiteContext } from './bible-link.tsx';
import { ChapterBar } from './chapter-bar.tsx';
import { Chapter } from './chapter.tsx';
import { Intro } from './intro.tsx';
import { NoteBox, type NotePlace, type OpenNote } from './notes.tsx';
import { Road } from './road.tsx';
import { SearchBox } from './search-box.tsx';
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

  const go = (c: number, v?: number) => {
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

  return (
    <BibleSiteContext.Provider value={site}>
      <div className={note ? 'didache with-note' : 'didache'}>
        {/* For screen readers only: "Start here" stands above the first visible title. */}
        <h1 className="sr">The Didache: The Teaching of the Twelve Apostles</h1>
        <Intro onBegin={beginWalk} />

        <section className="scene" aria-labelledby="dd-walk">
          <div className="scene-title">
            <h2 id="dd-walk" tabIndex={-1}>
              There are two ways
            </h2>
            <p>Walk the Didache in sixteen stops. Choose a number on the road.</p>
          </div>
          <Road current={all ? null : current} onChoose={go} />
        </section>

        <nav className="partbar on-dark" aria-label="Parts of the Didache">
          {PARTS.map((part) => (
            <button
              key={part.name}
              type="button"
              aria-pressed={!all && current >= part.from && current <= part.to}
              onClick={() => go(part.from)}
            >
              {part.name}
              <small>
                {part.from === part.to
                  ? `Chapter ${part.from}`
                  : `Chapters ${part.from} to ${part.to}`}
              </small>
            </button>
          ))}
        </nav>

        {!all && <ChapterBar place={place} onChoose={go} />}

        <div className="didache-width">
          <SearchBox
            query={query}
            onQuery={setQuery}
            all={all}
            onMode={() => {
              setAll(!all);
              setMove(null);
            }}
            onResult={({ c, v }) => go(c, v)}
          />

          {all ? (
            <div className="whole">
              {CHAPTERS.map((chapter) => (
                <Chapter key={chapter.n} c={chapter.n} query={query} onNote={openNote} />
              ))}
            </div>
          ) : (
            <div className="two">
              <div>
                <div className={current === 5 ? 'dark' : undefined}>
                  {/* Keyed, so that nothing of one chapter is reused for the next. */}
                  <Chapter key={current} c={current} query={query} onNote={openNote} />
                </div>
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
