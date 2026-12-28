// How wide words are in a diagram. A canvas can say, and the Content Security Policy does not
// limit it. Where there is none, as in the tests, an estimate does.
import { useEffect, useMemo, useState } from 'react';
import type { Measure, TextKind } from './layout.ts';

/** The weight and size of each kind of text, as architecture.css sets them. */
const FONTS: Record<TextKind, [weight: number, size: number]> = {
  'zone-title': [600, 13],
  'node-title': [600, 14],
  'node-sub': [400, 12],
  'edge-label': [400, 11],
  'controls-title': [600, 14],
  'controls-text': [400, 12.5],
  'legend-text': [400, 12],
  'tag-text': [700, 9.5],
};

const FAMILY = "'Source Sans 3 Variable', 'Segoe UI', sans-serif";
const estimate: Measure = (text, kind) => text.length * FONTS[kind][1] * 0.52;

function canvasMeasure(): Measure {
  // jsdom has no canvas, and says so loudly if asked for one.
  if (typeof CanvasRenderingContext2D === 'undefined') return estimate;
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return estimate;
  return (text, kind) => {
    const [weight, size] = FONTS[kind];
    context.font = `${weight} ${size}px ${FAMILY}`;
    return context.measureText(text).width;
  };
}

/** A new measure once the site's font has arrived, so that the diagram is laid out again. */
export function useMeasure(): Measure {
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let gone = false;
    void Promise.all(
      [400, 600, 700].map((weight) => document.fonts?.load(`${weight} 14px ${FAMILY}`)),
    ).then(() => {
      if (!gone) setFontReady(true);
    });
    return () => {
      gone = true;
    };
  }, []);
  return useMemo(() => {
    const measure = canvasMeasure();
    // Read here, so that the font's arrival gives a new function.
    return fontReady ? (text, kind) => measure(text, kind) : measure;
  }, [fontReady]);
}
