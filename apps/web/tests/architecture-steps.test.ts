// The steps and the date that the site reads from the architecture guide
// (docs/specs/016-fast-tracks FR-017, FR-019).
import { describe, expect, it } from 'vitest';
import guide from '../../../docs/architecture/README.md?raw';
import { readGuide } from '../src/features/architecture/steps.ts';

describe('the architecture guide', () => {
  const read = readGuide(guide);

  it('gives a date', () => {
    expect(read.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('gives three groups', () => {
    expect(read.groups.map((group) => group.title)).toEqual([
      'Using the site',
      'Monitoring',
      'Release',
    ]);
  });

  it('gives every numbered step, in order, with its title and words', () => {
    const steps = read.groups.flatMap((group) => group.steps);
    const section = guide.split(/^## Steps$/m)[1]!.split(/^## /m)[0]!;
    const numbered = [...section.matchAll(/^(\d+)\. /gm)].map((found) => Number(found[1]));
    expect(numbered.length).toBeGreaterThan(10);
    expect(steps.map((step) => step.number)).toEqual(numbered);
    expect(steps.map((step) => step.number)).toEqual(numbered.map((_, index) => index + 1));
    for (const step of steps) {
      expect(step.title).toMatch(/\.$/);
      expect(step.text.length).toBeGreaterThan(20);
      expect(step.text).not.toContain('**');
      expect(step.text).not.toContain('](');
    }
  });

  it('joins a step that runs over several lines, and keeps what is code', () => {
    const made = readGuide(
      'This shows dev, as defined in code on 2026-01-02.\n\n## Steps\n\nText.\n\n' +
        '### One\n\n1. **Do it.** Call `/api/*`, as [the guide](a.md)\n   says.\n\n## Not drawn\n',
    );
    expect(made).toEqual({
      date: '2026-01-02',
      groups: [
        {
          title: 'One',
          steps: [{ number: 1, title: 'Do it.', text: 'Call `/api/*`, as the guide says.' }],
        },
      ],
    });
  });

  it.each([
    ['no date', '## Steps\n\n### One\n\n1. **Do it.** Now.\n'],
    ['no steps', 'as defined in code on 2026-01-02\n'],
    ['a step without a title', 'as defined in code on 2026-01-02\n## Steps\n### One\n1. Now.\n'],
  ])('is refused with %s', (_, text) => {
    expect(() => readGuide(text)).toThrow();
  });
});
