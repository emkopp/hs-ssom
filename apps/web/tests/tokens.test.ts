// The design tokens (named colors and sizes that every style refers to) and the contrast of
// the color pairs the site puts together (docs/specs/008-bright-flame-branding FR-001, FR-013).
import { describe, expect, it } from 'vitest';

// "?raw" asks Vite for a file's text instead of loading it as a style or a module.
const sources = import.meta.glob<string>('../src/**/*.{css,ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const tokensFile = sources['../src/styles/tokens.css'] ?? '';
const colors = new Map(
  [...tokensFile.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(
    (match) => [match[1] as string, (match[2] as string).toLowerCase()] as const,
  ),
);

function color(name: string) {
  const value = colors.get(name);
  if (!value) throw new Error(`tokens.css has no --color-${name}`);
  return value;
}

/** How bright a color looks, from 0 (black) to 1 (white), as WCAG defines it. */
function luminance(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe('design tokens', () => {
  it.each([
    ['flame', '#ff7f00'],
    ['deep-flame', '#b33a06'],
    ['deep-flame-dark', '#8a2c04'],
    ['peach', '#fff1e3'],
    ['flame-light', '#ff9a3c'],
    ['ink', '#1f1a17'],
    ['stone', '#5c534d'],
    ['field-line', '#8a817a'],
    ['line', '#e6e1dc'],
    ['ink-line', '#4b423c'],
    ['white', '#ffffff'],
    ['alert', '#b3261e'],
    ['green', '#1e7b34'],
  ])('defines %s as in the brand style', (name, value) => {
    expect(color(name)).toBe(value);
  });

  const textPairs = ['ink', 'stone', 'deep-flame', 'deep-flame-dark', 'alert'].flatMap((text) => [
    [text, 'white'],
    [text, 'peach'],
  ]) as [string, string][];

  it.each([
    ...textPairs,
    ['white', 'deep-flame'],
    ['white', 'deep-flame-dark'],
    ['white', 'ink'],
    ['flame-light', 'ink'],
  ] as [string, string][])('%s text on %s meets WCAG AA', (text, background) => {
    expect(contrast(color(text), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['white', 'peach'])('field borders and the focus outline stand out on %s', (back) => {
    expect(contrast(color('field-line'), color(back))).toBeGreaterThanOrEqual(3);
    expect(contrast(color('ink'), color(back))).toBeGreaterThanOrEqual(3);
  });

  it.each(['deep-flame', 'ink'])('uses a white focus outline, which stands out on %s', (back) => {
    expect(sources['../src/styles/base.css']).toMatch(
      /\.on-dark :focus-visible \{\s*outline-color: var\(--color-white\);/,
    );
    expect(contrast(color('white'), color(back))).toBeGreaterThanOrEqual(3);
  });

  // The check on the mark, and its ring against the green (spec 020 FR-021).
  it('has a white check that stands out on the green', () => {
    expect(contrast(color('white'), color('green'))).toBeGreaterThanOrEqual(3);
  });

  it('never uses Flame, the logo orange, as a text color', () => {
    // "color:" alone is the text color; "background-color:" and "border-color:" are not.
    const flameText = /(?<![-\w])color:\s*(var\(--color-flame\)|#ff7f00)/i;
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    const offenders = Object.entries(sources)
      .filter(([, text]) => flameText.test(text))
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });
});
