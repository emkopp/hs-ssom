// The Didache's text and study layer are whole and unchanged (docs/specs/016-fast-tracks FR-011,
// FR-012, FR-020, SC-003; data-model.md "The Didache"). A checksum fails on any reworded
// character: when the owner corrects a place against the printed volume, change it on purpose.
import { describe, expect, it } from 'vitest';
import { CHAPTER_NAMES, PARTS, TOPICS } from '../src/features/fast-tracks/didache/study.ts';
import { CHAPTERS } from '../src/features/fast-tracks/didache/text.ts';

async function sha256(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const verses = CHAPTERS.flatMap((chapter) => chapter.verses.map((verse) => ({ chapter, verse })));
const notes = CHAPTERS.flatMap((chapter) => {
  const marked = new Set(chapter.verses.flatMap((verse) => verse.marks.map(([, note]) => note)));
  return Object.entries(chapter.notes).map(([number, parts]) => ({
    chapter: chapter.n,
    number: Number(number),
    parts,
    onWholeChapter: !marked.has(Number(number)),
  }));
});

describe('the text', () => {
  it('has 16 chapters with their 99 verses, numbered in order', () => {
    expect(CHAPTERS.map((chapter) => chapter.n)).toEqual(
      Array.from({ length: 16 }, (_, index) => index + 1),
    );
    expect(CHAPTERS.map((chapter) => chapter.verses.length)).toEqual([
      6, 7, 10, 14, 2, 3, 4, 3, 5, 7, 11, 5, 7, 3, 4, 8,
    ]);
    expect(verses).toHaveLength(99);
    for (const chapter of CHAPTERS) {
      expect(chapter.verses.map((verse) => verse.n)).toEqual(
        chapter.verses.map((_, index) => index + 1),
      );
    }
  });

  it('has 2,902 words and 123 Bible references', () => {
    expect(
      verses
        .map(({ verse }) => verse.text)
        .join(' ')
        .split(/\s+/),
    ).toHaveLength(2902);
    expect(
      notes.flatMap((note) => note.parts).filter((part) => typeof part !== 'string'),
    ).toHaveLength(123);
  });

  it('has 151 notes, 14 of them on a chapter as a whole, which are its note 1', () => {
    expect(notes).toHaveLength(151);
    const whole = notes.filter((note) => note.onWholeChapter);
    expect(whole.map((note) => note.chapter)).toEqual([
      2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16,
    ]);
    expect(whole.every((note) => note.number === 1)).toBe(true);
  });

  it('marks only notes that exist, at places inside the verse, in order', () => {
    for (const { chapter, verse } of verses) {
      const places = verse.marks.map(([position]) => position);
      expect(places).toEqual([...places].sort((a, b) => a - b));
      for (const [position, note] of verse.marks) {
        expect(position).toBeGreaterThanOrEqual(0);
        expect(position).toBeLessThanOrEqual(verse.text.length);
        expect(chapter.notes[note]).toBeDefined();
      }
    }
  });

  it('is unchanged', async () => {
    expect(await sha256(CHAPTERS)).toBe(
      'ec73a29985c7e5ca97fd8bd24acc1b61a02bb2019c0675151bd0aa20e5a081cf',
    );
  });
});

describe('the study layer', () => {
  it('has 16 chapter names, 4 parts over all of them, and 9 topics', () => {
    expect(CHAPTER_NAMES).toHaveLength(16);
    expect(PARTS).toHaveLength(4);
    expect(
      PARTS.flatMap((part) =>
        Array.from({ length: part.to - part.from + 1 }, (_, index) => part.from + index),
      ),
    ).toEqual(CHAPTERS.map((chapter) => chapter.n));
    expect(TOPICS).toHaveLength(9);
  });

  it('has its 21 key phrases, each in the verse it names', () => {
    const phrases = TOPICS.flatMap((topic) => topic.say);
    expect(phrases).toHaveLength(21);
    for (const { c, v, t } of phrases) {
      expect(CHAPTERS[c - 1]?.verses[v - 1]?.text).toContain(t);
    }
  });

  it('has 10 class study quotations and 6 "Read with care" boxes', () => {
    expect(TOPICS.flatMap((topic) => topic.research)).toHaveLength(10);
    expect(TOPICS.filter((topic) => topic.differ)).toHaveLength(6);
  });

  it('is unchanged', async () => {
    expect(await sha256({ chapters: CHAPTER_NAMES, parts: PARTS, topics: TOPICS })).toBe(
      '162795138fe3e50f6b7db1f0879ae51a826b1dbfaad18600130d8173a72efefd',
    );
  });
});

describe('the source of this fast track', () => {
  const sources = import.meta.glob<string>('../src/features/fast-tracks/didache/*', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('is read by this check', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(2);
    expect(Object.values(sources).every((text) => text !== '')).toBe(true);
  });

  // What is public may not say where private material is kept. The source's own imports and
  // the public Bible sites are set aside first.
  it.each(Object.keys(sources))('names no file or folder path: %s', (file) => {
    const text = (sources[file] ?? '')
      .replace(/^import[\s\S]*?;$/gm, '')
      .replace(/import\('[^']*'\)/g, '')
      .replace(/https:\/\/www\.(biblegateway|bible)\.com\/[^\s'"`]*/g, '');
    expect(text).not.toMatch(
      /[\w-]\.(md|markdown|txt|json|html?|docx?|pdf|pptx?|xlsx?|mjs|[jt]sx?|css|svg|png)\b/i,
    );
    expect(text).not.toMatch(/\b[A-Za-z]:[\\/]|[\w-]+[\\/][\w-]+[\\/]/);
    expect(text).not.toMatch(/\bfile\s*:|['"]file['"]\s*:/);
  });
});
