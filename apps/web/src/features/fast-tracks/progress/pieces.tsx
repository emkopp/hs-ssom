// What the fast tracks show of the reader's progress: the green mark, the check control, the
// counts, the offer to continue, and "Your progress". The words are the owner's.
import { partWords } from './progress.ts';
import type { Keeping } from './store.ts';
import './progress.css';

/** The green check circle. It says nothing to a screen reader: the words beside it do. */
export function Mark({ className }: { className?: 'ft-mark-entry' | 'ft-mark-part' }) {
  return (
    <svg
      className={className ? `ft-mark ${className}` : 'ft-mark'}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path d="M5.4 10.4l3.1 3.1 6.2-6.6" />
    </svg>
  );
}

/** The marks on a picture's stops, at these places in the drawing's own units. */
export function StopMarks({ at }: { at: readonly (readonly [x: number, y: number])[] }) {
  return (
    <g className="ft-stop-marks" aria-hidden="true">
      {at.map(([x, y]) => (
        <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
          <circle r="11" />
          <path d="M-5 .4l3.6 3.6 6.6-7.2" />
        </g>
      ))}
    </g>
  );
}

/** For screen readers, after the words of a heading, entry, or box that is read. */
export const ReadWords = ({ words = ', read' }: { words?: string }) => (
  <span className="ft-sr">{words}</span>
);

/** The check control of one section, with the count that it changes beside it, if any. */
export function CheckRow(props: {
  /** Such as "chapter 8" or "the preface". */
  section: string;
  read: boolean;
  onRead: (read: boolean) => void;
  count?: string | undefined;
}) {
  return (
    <div className="ft-row">
      <label className="ft-check">
        <span className="ft-circle">
          <input
            type="checkbox"
            checked={props.read}
            onChange={(event) => props.onRead(event.target.checked)}
          />
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5.4 10.4l3.1 3.1 6.2-6.6" />
          </svg>
        </span>
        I have read {props.section}
      </label>
      {props.count && <p className="ft-row-count">{props.count}</p>}
    </div>
  );
}

/** Says a new count to a screen reader. Always there, so that a change is heard. */
export const SpokenCount = ({ words }: { words: string }) => (
  <p className="ft-sr" aria-live="polite">
    {words}
  </p>
);

/** The count on a part's button. Nothing while none of the part is read. */
export function PartCount({ read, total }: { read: number; total: number }) {
  return (
    <span className="ft-part-count">
      {read === total && <Mark className="ft-mark-part" />}
      {partWords(read, total)}
    </span>
  );
}

const KEPT: Record<Keeping, string> = {
  browser: 'Your progress is kept only in this browser. The school does not see it.',
  nowhere:
    'This browser is not keeping your progress. Your checks will be gone when you close this ' +
    'page or load it again.',
  support: 'You are viewing the site as someone else. Checks you make here are not kept.',
};

/** The line under the picture. */
export function Counts(props: {
  count: string;
  /** Everything is read. */
  done: boolean;
  /** Something has been read. Until then, how to begin stands beside the count. */
  started: boolean;
  /** Beside the count once something is read, if the fast track has a second count. */
  more?: string | undefined;
  keeping: Keeping;
}) {
  return (
    <div className="ft-counts">
      <div className="ft-counts-width">
        <p className="ft-main">
          {props.done && <Mark />}
          {props.count}
        </p>
        {!props.started && <p className="ft-more">Check off each chapter when you have read it.</p>}
        {props.started && props.more && <p className="ft-more">{props.more}</p>}
        <p className="ft-kept">{KEPT[props.keeping]}</p>
      </div>
    </div>
  );
}

/** The offer to go on where the reader was, under "Start here". */
export function ContinueOffer(props: {
  /** Such as "chapter 9" or "Book III, chapter 11". */
  place: string;
  /** The chapter's subtitle or name. */
  name: string;
  /** The main count. */
  count: string;
  onContinue: () => void;
}) {
  const stop = /[.?!]$/.test(props.name) ? '' : '.';
  return (
    <div className="ft-offer">
      <button type="button" className="button-primary" onClick={props.onContinue}>
        Continue at {props.place}
      </button>
      <p>{`${props.name}${stop} ${props.count}.`}</p>
    </div>
  );
}

/** Beside "About this text" and "About the links". */
export function AboutProgress() {
  return (
    <section>
      <h2>Your progress</h2>
      <p>
        The green checks show the chapters you said you have read. They are kept in this browser, on
        this device only, so they do not show on your other devices. Each person who signs in here
        sees only their own. Clearing this browser’s data removes them, and some browsers remove
        them if you do not visit for a while. On an iPhone, the app on your home screen and Safari
        each keep their own.
      </p>
    </section>
  );
}
