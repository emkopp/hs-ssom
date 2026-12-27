// The owner command that loads a class (docs/operations.md "Loading a class"). These tests use
// made-up files and reach neither AWS nor a database.
import { describe, expect, it, vi } from 'vitest';
import { parseCommand, runCourse, type Deps } from '../course.ts';
import { readCourse, toBody } from '../course-file.ts';

const bytes = (text: string) => new TextEncoder().encode(text);

const COURSE = `---
class: Test class
year: Year one
start: 2026-08-24
every: 2 weeks
this week: 2
syllabus open: yes
---
<!-- A note to the owner. -->
# Syllabus

## When

From {{start}}.

schedule:

# Week 1: Beginnings

open: yes

## Text: This week

video: one

## Document: Homework

file: files/one.pdf

# Week 2: Together

date: 2026-09-11
open: yes

# Week 3
`;

const files: Record<string, string> = {
  'course.md': COURSE,
  'videos.json': '{"videos":{"one":{"url":"https://youtu.be/abcdefghijk","title":"Lecture"}}}',
  'files/one.pdf': '%PDF-1.7 pages',
};
const reading =
  (over: Record<string, string> = {}) =>
  (path: string) => {
    const found = { ...files, ...over }[path];
    return found === undefined ? undefined : bytes(found);
  };
const changed = (from: string, to: string) =>
  readCourse(reading({ 'course.md': COURSE.replace(from, to) }));

describe('reading a class', () => {
  it('works out the dates, and keeps the one a week gives', async () => {
    const course = await readCourse(reading());
    expect(course).toMatchObject({ className: 'Test class', every: '2-weeks', thisWeek: 'Week 2' });
    expect(course.weeks.map(({ title, topic, date, open }) => [title, topic, date, open])).toEqual([
      ['Week 1', 'Beginnings', '2026-08-24', true],
      ['Week 2', 'Together', '2026-09-11', true],
      ['Week 3', '', '2026-09-21', false],
    ]);
  });

  it('puts the dates in the syllabus', async () => {
    const words = JSON.stringify((await readCourse(reading())).syllabus);
    expect(words).toContain('From Monday, August 24, 2026.');
    expect(words).toContain('Friday, September 11, 2026');
  });

  it('takes videos from videos.json, and reads the documents', async () => {
    const [text, document] = (await readCourse(reading())).weeks[0]?.items ?? [];
    expect(text).toMatchObject({
      body: { content: [{ type: 'video', attrs: { id: 'abcdefghijk', title: 'Lecture' } }] },
    });
    expect(document).toMatchObject({ kind: 'document', title: 'Homework', fileType: 'pdf' });
  });

  it.each([
    ['a week out of order', '# Week 2:', '# Week 4:', /expected "# Week 2/],
    ['an unknown video', 'video: one', 'video: two', /no video named "two"/],
    ['a missing file', 'files/one.pdf', 'files/two.pdf', /there is no file/],
    ['a misspelled setting', 'open: yes\n\n## Text', 'opne: yes\n\n## Text', /not a known/],
    ['an unopened "this week"', 'this week: 2', 'this week: 3', /must be a week that is open/],
    ['two items with one title', 'Document: Homework', 'Document: This week', /same title/],
  ])('refuses %s', async (_name, from, to, message) => {
    await expect(changed(from, to)).rejects.toThrow(message);
  });

  it('refuses a file that is not what its name says', async () => {
    await expect(readCourse(reading({ 'files/one.pdf': 'words' }))).rejects.toThrow(/not a pdf/);
  });
});

describe('making a text', () => {
  it('knows headings, lists, boxes, tables, and marks', () => {
    const body = toBody([
      '### Look',
      'Some **bold',
      'words** and [a link](https://example.com).',
      '1. One',
      '   more',
      '2. Two',
      '> [!todo]',
      '> - Read',
      '| A | B |',
      '|---|---|',
      '| 1 | |',
    ]);
    expect(body.content.map(({ type }) => type)).toEqual([
      'heading',
      'paragraph',
      'orderedList',
      'box',
      'table',
    ]);
    expect(body.content[0]?.attrs).toEqual({ level: 2 });
    expect(body.content[1]?.content?.[1]).toEqual({
      type: 'text',
      text: 'bold words',
      marks: [{ type: 'bold' }],
    });
    expect(JSON.stringify(body.content[2])).toContain('One more');
    expect(body.content[4]?.content).toHaveLength(2);
  });

  it('refuses a link that is not a web address', () => {
    expect(() => toBody(['[x](javascript:alert)'])).toThrow(/not a web address/);
  });
});

describe('the command', () => {
  function setup(over: Partial<Deps> = {}) {
    const deps = {
      env: { AWS_PROFILE: 'a-profile' },
      isTTY: true,
      reader: () => reading(),
      openStores: vi.fn(() => Promise.reject(new Error('opened'))),
      ask: vi.fn(async () => 'no'),
      log: vi.fn(),
      ...over,
    } satisfies Deps;
    return deps;
  }

  it('reads its arguments', () => {
    expect(parseCommand(['check', 'x'])).toEqual({ target: 'check', folder: 'x' });
    expect(parseCommand(['dev', 'x', '--update'])).toEqual({
      target: 'dev',
      folder: 'x',
      update: true,
    });
    for (const args of [
      [],
      ['dev'],
      ['prod', 'x'],
      ['check', 'x', '--update'],
      ['dev', '--update'],
    ])
      expect(() => parseCommand(args)).toThrow(/Usage/);
  });

  it('checks the files without opening anything', async () => {
    const deps = setup({ env: {}, isTTY: false });
    await runCourse(['check', 'x'], deps);
    expect(deps.openStores).not.toHaveBeenCalled();
  });

  it.each([
    ['in CI', { env: { AWS_PROFILE: 'a', CI: 'true' } }],
    ['without a terminal', { isTTY: false }],
    ['without a profile', { env: {} }],
  ])('refuses dev %s', async (_name, over) => {
    const deps = setup(over);
    await expect(runCourse(['dev', 'x'], deps)).rejects.toThrow();
    expect(deps.openStores).not.toHaveBeenCalled();
  });
});

// Classes are never loaded into production by this command (FR-032).
describe('production', () => {
  it.each([[['prod', 'folder']], [['prod', 'folder', '--update']], [['prod']]])(
    'refuses %j before reading a file or opening anything',
    async (args) => {
      const deps: Deps = {
        env: { AWS_PROFILE: 'a-profile' },
        isTTY: true,
        reader: vi.fn(),
        openStores: vi.fn(),
        ask: vi.fn(),
        log: vi.fn(),
      };
      await expect(runCourse(args, deps)).rejects.toThrow(/This command never runs on prod$/);
      for (const used of [deps.reader, deps.openStores, deps.ask, deps.log]) {
        expect(used).not.toHaveBeenCalled();
      }
    },
  );
});
