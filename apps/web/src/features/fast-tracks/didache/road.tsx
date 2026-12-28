// The illustrated road: sixteen numbered stops, one for each chapter, with chapter 5, the way
// of death, on a dark side road. Every color is in the style file.
import { StopMarks } from '../progress/pieces.tsx';
import { CHAPTER_NAMES } from './study.ts';

/** Where each stop stands, chapters 1 to 16, in the drawing's 1200 by 600 units. */
export const STOPS: readonly (readonly [x: number, y: number])[] = [
  [96, 540],
  [191, 503],
  [288, 475],
  [389, 465],
  [585, 532],
  [489, 449],
  [588, 425],
  [676, 382],
  [605, 324],
  [526, 283],
  [623, 255],
  [724, 262],
  [825, 274],
  [919, 247],
  [955, 186],
  [1053, 163],
];

const DEAD_END = 5;

interface Props {
  /** The stop being read, or none in "Read it all". */
  current: number | null;
  /** Whether a chapter is marked as read. */
  isRead: (chapter: number) => boolean;
  onChoose: (chapter: number) => void;
}

export function Road({ current, isRead, onChoose }: Props) {
  return (
    <div className="map">
      <svg
        viewBox="0 0 1200 600"
        role="group"
        aria-label="A road with sixteen stops, one for each chapter. A side road at chapter 5 leads down into a dark ravine."
      >
        <defs>
          <linearGradient id="didache-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="sky-top" />
            <stop offset="1" className="sky-bottom" />
          </linearGradient>
          <linearGradient id="didache-pit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="pit-top" />
            <stop offset="1" className="pit-bottom" />
          </linearGradient>
        </defs>
        <rect x="-1000" width="3200" height="600" fill="url(#didache-sky)" />
        <circle cx="1085" cy="118" r="120" className="sun-glow" />
        <circle cx="1085" cy="118" r="62" className="sun" />
        <path
          className="hill-far"
          d="M-1000 260H0C140 190 260 250 380 215S640 130 800 175 1060 110 1200 160H2200V600H-1000Z"
        />
        <path
          className="hill-middle"
          d="M-1000 330H0C200 270 330 330 520 290S860 210 1200 250H2200V600H-1000Z"
        />
        <path
          className="hill-near"
          d="M-1000 420H0C240 360 420 420 640 370S980 300 1200 330H2200V600H-1000Z"
        />
        <path
          className="hill-front"
          d="M-1000 520H0C260 470 470 520 700 500S1000 440 1200 460H2200V600H-1000Z"
        />
        <path d="M430 600C450 540 520 500 610 498S800 520 860 600Z" fill="url(#didache-pit)" />
        <path className="side-road" d="M352 470C430 470 500 490 560 520S640 570 650 600" />
        <path className="road" d="M-1000 560H-20" />
        <path
          className="road"
          d="M-20 560C120 560 180 480 330 470S520 440 610 420 700 350 610 325 480 290 580 262 830 300 900 262 860 200 940 188 1050 175 1085 140"
        />
        {STOPS.map(([x, y], index) => {
          const chapter = index + 1;
          const title = CHAPTER_NAMES[index];
          const here = chapter === current;
          return (
            <g
              key={chapter}
              className={chapter === DEAD_END ? 'stop dead' : 'stop'}
              role="button"
              tabIndex={0}
              aria-label={`Chapter ${chapter}: ${title}${isRead(chapter) ? ', read' : ''}`}
              aria-current={here ? 'step' : undefined}
              onClick={() => onChoose(chapter)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onChoose(chapter);
              }}
            >
              <title>{`${chapter}. ${title}`}</title>
              <circle cx={x} cy={y} r={here ? 25 : 21} />
              <text x={x} y={y + 6}>
                {chapter}
              </text>
            </g>
          );
        })}
        {/* After every stop, and not inside one: a stop's own rules would recolor its mark. */}
        <StopMarks
          at={STOPS.filter((_, index) => isRead(index + 1)).map(
            ([x, y]) => [x + 18, y - 17] as const,
          )}
        />
      </svg>
    </div>
  );
}
