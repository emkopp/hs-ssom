// The illustrated scene: five mountains, one for each book, with nine numbered stops. Every
// color is in the style file.
import { useEffect, useRef } from 'react';
import { StopMarks } from '../progress/pieces.tsx';
import { LESS_MOTION, matches } from './media.ts';
import type { Place } from './places.ts';
import { STOPS, topicOf } from './study.ts';

interface Props {
  /** The stop being read, counted from 0, or none in "Read it all". */
  current: number | null;
  /** Whether a chapter is marked as read. */
  isRead: (place: Place) => boolean;
  onChoose: (stop: number) => void;
}

export function Peaks({ current, isRead, onChoose }: Props) {
  const map = useRef<HTMLDivElement>(null);

  // On a narrow screen the picture scrolls inside itself. A new stop is brought into its
  // middle if it is not wholly in view; the page and the focus stay where they are.
  useEffect(() => {
    const box = map.current;
    if (current === null || !box) return;
    const place = box.querySelectorAll('.ir-place')[current]!.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    if (place.left >= view.left && place.right <= view.right) return;
    const middle = place.left + place.width / 2 - (view.left + view.width / 2);
    // Not there in the test's browser.
    box.scrollTo?.({
      left: box.scrollLeft + middle,
      behavior: matches(LESS_MOTION) ? 'auto' : 'smooth',
    });
  }, [current]);

  const read = STOPS.map(({ at: [b, c] }) => isRead({ b, c }));

  return (
    <div className="ir-map" ref={map}>
      <svg viewBox="0 0 1200 600" role="group" aria-label="Five books, five peaks: 9 stops">
        <defs>
          <linearGradient id="ir-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="ir-sky-top" />
            <stop offset="1" className="ir-sky-bottom" />
          </linearGradient>
        </defs>
        <rect x="-1000" width="3200" height="600" fill="url(#ir-sky)" />
        <circle cx="1090" cy="100" r="91" className="ir-sun-glow" />
        <circle cx="1090" cy="100" r="48" className="ir-sun" />
        <path
          className="ir-far"
          d="M-1000 470H0L120 330 240 420 380 260 520 400 660 190 800 340 920 160 1040 320 1120 250 1200 340H2200V600H-1000Z"
        />
        <path
          className="ir-near"
          d="M-1000 540H0L150 360 290 540 420 300 590 540 700 240 860 540 960 200 1100 540 1110 500 1200 540H2200V600H-1000Z"
        />
        <path
          className="ir-snow"
          d="M150 360l-34 42 24-8 14 14 12-16 20 10zM420 300l-30 48 22-10 12 16 14-18 18 8zM700 240l-30 52 22-10 12 18 12-20 20 8zM960 200l-30 58 22-12 12 20 12-22 20 8z"
        />
        <path className="ir-ground" d="M-1000 545H2200V600H-1000Z" />
        <path
          className="ir-road"
          d="M60 555C150 540 100 470 150 385S260 520 330 505 390 390 420 325 520 500 590 505 660 340 700 265 800 500 860 505 920 320 960 225"
        />
        {STOPS.map(({ topic, x, y, above }, index) => {
          const { name, short } = topicOf(topic);
          const here = index === current;
          return (
            <g key={topic} className="ir-place">
              <g
                id={`ir-stop-${index + 1}`}
                className="ir-stop"
                role="button"
                tabIndex={0}
                aria-label={`Stop ${index + 1}: ${name}${read[index] ? ', read' : ''}`}
                aria-current={here ? 'step' : undefined}
                onClick={() => onChoose(index)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  onChoose(index);
                }}
              >
                <title>{`${index + 1}. ${name}`}</title>
                <circle cx={x} cy={y} r={here ? 25 : 21} />
                <text className="ir-number" x={x} y={y + 6}>
                  {index + 1}
                </text>
              </g>
              {/* Beside the button, so that its name is the stop's own; a click still works. */}
              <text
                className="ir-tag"
                x={x}
                y={y + (above ? -32 : 46)}
                aria-hidden="true"
                onClick={() => onChoose(index)}
              >
                {short}
              </text>
            </g>
          );
        })}
        {/* After every stop, and not inside one: a stop's own rules would recolor its mark. */}
        <StopMarks
          at={STOPS.filter((_, index) => read[index]).map(
            // On the side of the stop away from its label.
            ({ x, y, above }) => [x + 18, above ? y + 17 : y - 17] as const,
          )}
        />
      </svg>
    </div>
  );
}
