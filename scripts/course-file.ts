// Reads a class prepared as files, for "npm run course" (docs/operations.md "Loading a class").
//
// A class is a folder with course.md, the documents it names, and videos.json. Course material
// is private and the repository is public, so the folder belongs in courses.local/, which Git
// ignores. Nothing here reaches a network or a database.
import {
  FILE_MAX_BYTES,
  MAX_SECTIONS,
  MAX_SECTION_ITEMS,
  fileTypeOf,
  isLinkAddress,
  textBodySchema,
  titleSchema,
  topicSchema,
  videoOf,
  weekDateSchema,
  type Every,
  type FileType,
  type TextBody,
  type TextMark,
  type TextNode,
} from '@hs-ssom/shared';
import { isAcceptedFile } from '../apps/api/src/lib/file-check.ts';

export type CourseItem =
  | { kind: 'text'; title: string; body: TextBody }
  | { kind: 'document'; title: string; file: string; fileType: FileType; bytes: Uint8Array };

export interface CourseWeek {
  title: string;
  topic: string;
  date: string;
  open: boolean;
  items: CourseItem[];
}

export interface CourseFile {
  className: string;
  yearName: string;
  every: Every;
  /** The title of the week to show first, or none. */
  thisWeek: string | null;
  syllabusOpen: boolean;
  syllabus: TextBody;
  weeks: CourseWeek[];
}

/** The path is relative to the class's folder. Undefined when there is no such file. */
export type ReadFile = (path: string) => Uint8Array | undefined;

const CADENCES: Record<string, { every: Every; days: number }> = {
  week: { every: 'week', days: 7 },
  '2 weeks': { every: '2-weeks', days: 14 },
};
const BOXES = ['quote', 'scripture', 'key', 'todo'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const daysAfter = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

/** "Monday, August 24, 2026" */
export const longDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(Date.parse(date));

// Links, bold, and italic. Italic is written with underscores, and only around whole words.
const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|(?<![\w_])_([^_]+)_(?![\w_])/;

function inline(text: string, marks: TextMark[] = []): TextNode[] {
  const plain = (words: string): TextNode[] =>
    words ? [{ type: 'text', text: words, ...(marks.length > 0 ? { marks } : {}) }] : [];
  const found = INLINE.exec(text);
  if (!found) return plain(text);
  const [all, linked, href, bold, italic] = found;
  const inner = (): TextNode[] => {
    if (linked !== undefined && href !== undefined) {
      if (!isLinkAddress(href)) throw new Error(`This is not a web address: ${href}`);
      return inline(linked, [...marks, { type: 'link', attrs: { href } }]);
    }
    return bold !== undefined
      ? inline(bold, [...marks, { type: 'bold' }])
      : inline(italic ?? '', [...marks, { type: 'italic' }]);
  };
  return [
    ...plain(text.slice(0, found.index)),
    ...inner(),
    ...inline(text.slice(found.index + all.length), marks),
  ];
}

const paragraph = (text: string): TextNode => ({ type: 'paragraph', content: inline(text) });

function table(rows: string[][]): TextNode {
  return {
    type: 'table',
    content: rows.map((cells, row) => ({
      type: 'tableRow',
      content: cells.map((cell) => ({
        type: row === 0 ? 'tableHeader' : 'tableCell',
        content: [cell ? paragraph(cell) : { type: 'paragraph' }],
      })),
    })),
  };
}

const cellsOf = (line: string) =>
  line
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim());

type Special = (name: string, value: string) => TextNode[] | undefined;

/**
 * Turns Markdown into a text of the site. It knows headings, paragraphs, lists, tables, links,
 * bold, italic, boxes ("> [!todo]"), and lines such as "video: week-1", which `special` makes.
 * The outermost heading in `lines` becomes the site's largest.
 */
export function toBody(lines: string[], special: Special = () => undefined): TextBody {
  const depths = lines.flatMap((line) => /^(#+) /.exec(line)?.[1]?.length ?? []);
  const outermost = Math.min(...depths);

  function blocks(all: string[]): TextNode[] {
    const made: TextNode[] = [];
    let at = 0;
    /** Takes lines while they match. */
    const take = (matches: (line: string) => boolean) => {
      const from = at;
      while (at < all.length && matches(all[at] ?? '')) at += 1;
      return all.slice(from, at);
    };
    const isStart = (line: string) => /^(#+ |[-*] |\d+\. |\||>|\w+:\s|schedule:$)/.test(line);

    while (at < all.length) {
      const line = all[at] ?? '';
      const heading = /^(#+) (.+)$/.exec(line);
      const named = /^(\w+):\s*(.*)$/.exec(line);
      const made1 = named ? special(named[1] ?? '', named[2] ?? '') : undefined;
      if (line.trim() === '') {
        at += 1;
      } else if (heading) {
        const level = Math.min(4, 2 + (heading[1]?.length ?? 0) - outermost);
        made.push({ type: 'heading', attrs: { level }, content: inline(heading[2] ?? '') });
        at += 1;
      } else if (made1) {
        made.push(...made1);
        at += 1;
      } else if (line.startsWith('|')) {
        const rows = take((one) => one.startsWith('|')).filter((one) => !/^[|\s:-]+$/.test(one));
        made.push(table(rows.map(cellsOf)));
      } else if (line.startsWith('>')) {
        const inside = take((one) => one.startsWith('>')).map((one) => one.replace(/^> ?/, ''));
        const kind = BOXES.find((one) => inside[0]?.trim() === `[!${one}]`);
        if (!kind) throw new Error(`A box must start with one of: ${BOXES.join(', ')}.`);
        made.push({ type: 'box', attrs: { kind }, content: blocks(inside.slice(1)) });
      } else if (/^([-*]|\d+\.) /.test(line)) {
        const bullet = /^[-*] /.test(line);
        const marker = bullet ? /^[-*] / : /^\d+\. /;
        // An item goes on over the indented lines after it.
        const items: string[] = [];
        for (const one of take((next) => marker.test(next) || /^ {2,}\S/.test(next))) {
          if (marker.test(one)) items.push(one.replace(marker, ''));
          else items[items.length - 1] += ` ${one.trim()}`;
        }
        made.push({
          type: bullet ? 'bulletList' : 'orderedList',
          content: items.map((item) => ({ type: 'listItem', content: [paragraph(item)] })),
        });
      } else {
        const first = at;
        const words = take((one) => one.trim() !== '' && (at === first || !isStart(one)));
        made.push(paragraph(words.map((one) => one.trim()).join(' ')));
      }
    }
    return made;
  }

  const content = blocks(lines);
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
}

/** Splits lines at headings of one level: what comes before the first, then each with its lines. */
function split(lines: string[], level: number) {
  const mark = `${'#'.repeat(level)} `;
  const before: string[] = [];
  const parts: { title: string; lines: string[] }[] = [];
  for (const line of lines) {
    const part = parts.at(-1);
    if (line.startsWith(mark)) parts.push({ title: line.slice(mark.length).trim(), lines: [] });
    else (part?.lines ?? before).push(line);
  }
  return { before, parts };
}

/** "name: value" lines. A name that is not expected is a mistake, not something to ignore. */
function settings(lines: string[], allowed: string[], where: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const line of lines) {
    if (line.trim() === '') continue;
    const [, name = '', value = ''] = /^([a-z ]+):\s*(.*)$/.exec(line) ?? [];
    if (!allowed.includes(name)) throw new Error(`${where}: "${line}" is not a known setting.`);
    found[name] = value.trim();
  }
  return found;
}

function yes(value: string | undefined, where: string): boolean {
  if (value === undefined || value === 'no') return false;
  if (value === 'yes') return true;
  throw new Error(`${where}: write yes or no.`);
}

interface Video {
  id: string;
  title: string;
  start: number;
}

function readVideos(bytes: Uint8Array | undefined): Map<string, Video> {
  if (!bytes) return new Map();
  const listed = JSON.parse(new TextDecoder().decode(bytes)) as {
    videos?: Record<string, { url?: unknown; title?: unknown }>;
  };
  return new Map(
    Object.entries(listed.videos ?? {}).map(([name, { url, title }]) => {
      const video = typeof url === 'string' ? videoOf(url) : undefined;
      if (!video) throw new Error(`videos.json: "${name}" has no YouTube address.`);
      return [name, { ...video, title: titleSchema.parse(title) }];
    }),
  );
}

/** Reads and checks the whole class, so that a mistake is found before anything is sent. */
export async function readCourse(read: ReadFile): Promise<CourseFile> {
  const source = read('course.md');
  if (!source) throw new Error('There is no course.md in that folder.');
  const text = new TextDecoder()
    .decode(source)
    .replace(/\r\n/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '');
  const [, front, rest] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  if (front === undefined || rest === undefined) {
    throw new Error('course.md must start with its settings between two lines of "---".');
  }
  const names = ['class', 'year', 'start', 'every', 'this week', 'syllabus open'];
  const top = settings(front.split('\n'), names, 'course.md');
  const cadence = CADENCES[top.every ?? ''];
  if (!cadence) throw new Error('course.md: every must be "week" or "2 weeks".');
  const start = weekDateSchema.parse(top.start);
  if (!start) throw new Error('course.md: start must be a date, such as 2026-08-24.');

  const videos = readVideos(read('videos.json'));
  const { parts } = split(rest.split('\n'), 1);
  const syllabusPart = parts.find((one) => one.title === 'Syllabus');
  const weekParts = parts.filter((one) => one !== syllabusPart);
  if (weekParts.length > MAX_SECTIONS) throw new Error(`At most ${MAX_SECTIONS} weeks fit.`);

  const weeks: CourseWeek[] = [];
  for (const part of weekParts) {
    const [, number = '', topic = ''] = /^Week (\d+)(?::\s*(.*))?$/.exec(part.title) ?? [];
    if (Number(number) !== weeks.length + 1) {
      throw new Error(`"# ${part.title}": expected "# Week ${weeks.length + 1}: Topic".`);
    }
    const title = `Week ${number}`;
    const { before, parts: itemParts } = split(part.lines, 2);
    const own = settings(before, ['date', 'open'], title);
    if (itemParts.length > MAX_SECTION_ITEMS) {
      throw new Error(`${title}: at most ${MAX_SECTION_ITEMS} items fit.`);
    }
    const items: CourseItem[] = [];
    for (const one of itemParts) items.push(await readItem(one, title));
    // Items are recognized by title when the command is run again.
    if (new Set(items.map((one) => one.title)).size < items.length) {
      throw new Error(`${title}: two items have the same title.`);
    }
    weeks.push({
      title,
      topic: topicSchema.parse(topic),
      // The regular day, unless this week says that it met on another.
      date: weekDateSchema.parse(own.date ?? daysAfter(start, cadence.days * weeks.length)) ?? '',
      open: yes(own.open, `${title}, open`),
      items,
    });
  }

  async function readItem(part: { title: string; lines: string[] }, week: string) {
    const [, kind, given] = /^(Text|Document): (.+)$/.exec(part.title) ?? [];
    if (!kind) throw new Error(`${week}: "## ${part.title}" must start with Text: or Document:.`);
    const title = titleSchema.parse(given);
    const where = `${week}, ${title}`;
    if (kind === 'Text') {
      return { kind: 'text' as const, title, body: checked(toBody(part.lines, video), where) };
    }
    const { file } = settings(part.lines, ['file'], where);
    const fileType = file ? fileTypeOf(file) : undefined;
    if (!file || !fileType) throw new Error(`${where}: name a PDF or Word (.docx) file.`);
    const bytes = read(file);
    if (!bytes) throw new Error(`${where}: there is no file ${file}.`);
    const accepted = await isAcceptedFile(fileType, bytes.length, (from, to) =>
      Promise.resolve(bytes.slice(from, to)),
    );
    if (!accepted) {
      const limit = FILE_MAX_BYTES / 1024 / 1024;
      throw new Error(`${where}: ${file} is not a ${fileType} file of up to ${limit} MB.`);
    }
    return { kind: 'document' as const, title, file, fileType, bytes };
  }

  function video(name: string, value: string): TextNode[] | undefined {
    if (name !== 'video') return undefined;
    const found = videos.get(value);
    if (!found) throw new Error(`videos.json has no video named "${value}".`);
    return [{ type: 'video', attrs: { id: found.id, title: found.title, start: found.start } }];
  }

  /** The dates come from the settings, so that changing the first one changes them all. */
  function syllabusLine(name: string, value: string): TextNode[] | undefined {
    if (name !== 'schedule') return video(name, value);
    return [
      table([
        ['Week', 'Date', 'Topic'],
        ...weeks.map((week) => [week.title.slice(5), longDate(week.date), week.topic]),
      ]),
    ];
  }

  const chosen = top['this week'] ? `Week ${top['this week']}` : null;
  if (chosen && !weeks.some((one) => one.title === chosen && one.open)) {
    throw new Error('course.md: "this week" must be a week that is open.');
  }
  const words = (syllabusPart?.lines ?? []).map((line) =>
    line.replaceAll('{{start}}', longDate(start)),
  );
  return {
    className: titleSchema.parse(top.class),
    yearName: titleSchema.parse(top.year),
    every: cadence.every,
    thisWeek: chosen,
    syllabusOpen: yes(top['syllabus open'], 'course.md, syllabus open'),
    syllabus: checked(toBody(words, syllabusLine), 'Syllabus'),
    weeks,
  };
}

function checked(body: TextBody, where: string): TextBody {
  if (!textBodySchema.safeParse(body).success) {
    throw new Error(`${where}: the site would refuse this text. Is it too long?`);
  }
  return body;
}
