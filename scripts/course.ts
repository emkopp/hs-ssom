// Loads a class prepared as files into the site: its syllabus, weeks, texts, videos, and
// documents (docs/operations.md "Loading a class"; the files are read by course-file.ts).
//
//   npm run course -- check <folder>            checks the files, and reaches nothing
//   npm run course -- dev <folder>              adds what dev does not have yet
//   npm run course -- dev <folder> --update     also replaces words, topics, and dates
//
// OWNER ONLY for dev: it writes with your AWS sign-in (constitution II.6). Agents must not run
// that. Set AWS_PROFILE first. It uses the same code as the API, so the same rules hold.
//
// It never deletes or closes anything, and it can be run again after a failure: weeks are
// recognized by their name ("Week 3"), and the items in a week by their title.
import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { ListEntry, ListKind, SaveCourse, TextBody } from '@hs-ssom/shared';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import {
  createCourseStore,
  type CourseId,
  type CourseStore,
  type Outline,
} from '../apps/api/src/data/courses.ts';
import { CONTENT_TYPES, createS3FileStore, type FileForm } from '../apps/api/src/data/files.ts';
import { createPeopleStore, type PeopleStore } from '../apps/api/src/data/people.ts';
import { readCourse, type CourseFile, type ReadFile } from './course-file.ts';
import { refuseProduction } from './owner.ts';

export type Command =
  { target: 'check'; folder: string } | { target: 'dev'; folder: string; update: boolean };

export interface Stores {
  courses: CourseStore;
  people: Pick<PeopleStore, 'entries' | 'saveEntry'>;
  /** Sends a file to storage with its signed form. */
  sendFile(form: FileForm, file: Blob): Promise<void>;
}

export interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  /** Reads files of the class's folder. */
  reader(folder: string): ReadFile;
  openStores(): Promise<Stores>;
  ask(question: string): Promise<string>;
  log(line: string): void;
}

const USAGE =
  'Usage: npm run course -- check <folder>, or: npm run course -- dev <folder> [--update]';
/** Who the site records as having made the change. */
const ACTOR = 'owner';

export function parseCommand(args: string[]): Command {
  const [target, folder, option, ...extra] = args;
  // A folder may be called "prod"; only the target word is refused.
  refuseProduction(args.slice(0, 1), 'course');
  if (!folder || folder.startsWith('-') || extra.length > 0) throw new Error(USAGE);
  if (target === 'check' && option === undefined) return { target, folder };
  if (target === 'dev' && (option === undefined || option === '--update')) {
    return { target, folder, update: option !== undefined };
  }
  throw new Error(USAGE);
}

function checkEnvironment(deps: Deps): void {
  // Pipeline logs are public.
  if (deps.env.CI || deps.env.GITHUB_ACTIONS) {
    throw new Error('Classes are loaded by the owner only, never in CI.');
  }
  if (!deps.isTTY) {
    throw new Error('Run this yourself in an interactive terminal, without redirecting output.');
  }
  if (!deps.env.AWS_PROFILE) {
    throw new Error('Set AWS_PROFILE for this run, so the right AWS sign-in is used.');
  }
}

export async function runCourse(args: string[], deps: Deps): Promise<void> {
  const command = parseCommand(args);
  if (command.target === 'dev') checkEnvironment(deps);
  const file = await readCourse(deps.reader(command.folder));
  describeFile(file, deps.log);
  if (command.target === 'check') {
    deps.log('\nThe files are complete. Nothing was sent.');
    return;
  }

  const stores = await deps.openStores();
  deps.log(
    command.update
      ? '\nThis adds what is missing on dev, and REPLACES the words, topics, and dates of what is there.'
      : '\nThis adds what is missing on dev. What is already there keeps its words, topics, and dates.',
  );
  if ((await deps.ask('Type "yes" to go on: ')).trim() !== 'yes') {
    deps.log('Nothing was changed.');
    return;
  }
  await loadCourse(file, stores, { update: command.update, log: deps.log });
}

function describeFile(file: CourseFile, log: Deps['log']): void {
  log(`${file.className}, ${file.yearName}: ${file.weeks.length} weeks`);
  for (const week of file.weeks) {
    log(`\n${week.title}, ${week.date}${week.open ? '' : ' (not open)'}: ${week.topic}`);
    for (const item of week.items) {
      log(
        item.kind === 'text'
          ? `  text      ${item.title}`
          : `  document  ${item.title} (${Math.ceil(item.bytes.length / 1024)} KB)`,
      );
    }
  }
}

/** The class or year with this name, added when there is none. */
async function entryNamed(
  kind: ListKind,
  name: string,
  people: Stores['people'],
  log: Deps['log'],
): Promise<string> {
  const all: ListEntry[] = await people.entries(kind);
  const found = all.find((one) => one.name === name);
  if (found) {
    if (found.deleting) throw new Error(`"${name}" is being deleted. Finish that first.`);
    if (found.retired) throw new Error(`"${name}" is retired. Restore it on the site first.`);
    return found.id;
  }
  const id = randomUUID();
  const order = Math.max(0, ...all.map((one) => one.order ?? 0)) + 1;
  await people.saveEntry({
    kind,
    id,
    name,
    retired: false,
    ...(kind === 'year' ? { order } : {}),
    actorId: ACTOR,
    idempotencyKey: randomUUID(),
  });
  log(`added ${kind} "${name}"`);
  return id;
}

/** What saving an outline sends, from one that was read. */
const toSave = ({ version, thisWeek, syllabusOpen, every, sections }: Outline): SaveCourse => ({
  version,
  thisWeek,
  syllabusOpen,
  every,
  sections: sections.map(({ items, ...section }) => ({
    ...section,
    items: items.map(({ id, title }) => ({ id, title })),
  })),
});

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/** Whether a syllabus says anything yet. Teach starts one with headings and nothing under them. */
const isWritten = ({ content }: TextBody) =>
  content.some(({ type, content: inside }) =>
    type === 'paragraph' ? (inside ?? []).length > 0 : type !== 'heading',
  );

export async function loadCourse(
  file: CourseFile,
  stores: Stores,
  { update, log }: { update: boolean; log: Deps['log'] },
): Promise<CourseId> {
  const { courses, people } = stores;
  const course: CourseId = {
    classId: await entryNamed('class', file.className, people, log),
    yearId: await entryNamed('year', file.yearName, people, log),
  };
  const by = () => ({ ...course, actorId: ACTOR, idempotencyKey: randomUUID() });

  /** Saves the outline as `change` makes it, if that is different. */
  async function changeOutline(change: (now: SaveCourse) => SaveCourse): Promise<Outline> {
    const now = await courses.outline(course);
    const next = change(toSave(now));
    return same(next, toSave(now)) ? now : courses.saveOutline({ ...by(), ...next });
  }

  // New weeks start closed, so that students see none of it until all of it is there.
  const outline = await changeOutline((now) => ({
    ...now,
    every: now.sections.length === 0 || update ? file.every : (now.every ?? file.every),
    sections: [
      ...now.sections.map((section) => {
        const week = file.weeks.find((one) => one.title === section.title);
        return week && update ? { ...section, topic: week.topic, date: week.date } : section;
      }),
      ...file.weeks
        .filter((week) => !now.sections.some((one) => one.title === week.title))
        .map(({ title, topic, date }) => ({
          id: randomUUID(),
          title,
          topic,
          date,
          open: false,
          items: [],
        })),
    ],
  }));

  for (const week of file.weeks) {
    const section = outline.sections.find((one) => one.title === week.title);
    if (!section) throw new Error(`${week.title} was not added.`);
    const sectionId = section.id;
    for (const item of week.items) {
      const where = `${week.title}: ${item.title}`;
      const there = section.items.find((one) => one.title === item.title);
      if (there && there.kind !== item.kind) {
        throw new Error(`${where} is a ${there.kind} on the site, but a ${item.kind} here.`);
      }
      if (item.kind === 'text') {
        if (!there) {
          await courses.addText({ ...by(), sectionId, title: item.title, body: item.body });
          log(`added    ${where}`);
          continue;
        }
        const stored = await courses.text(course, there.id);
        if (!stored || same(stored.body, item.body)) {
          log(`same     ${where}`);
        } else if (update) {
          const { version } = stored;
          await courses.saveText({ ...by(), itemId: there.id, version, body: item.body });
          log(`replaced ${where}`);
        } else {
          log(`kept     ${where} (its words differ; --update replaces them)`);
        }
      } else if (there) {
        // Replacing a file would mean deleting the old one, which this never does.
        log(
          there.size === item.bytes.length
            ? `same     ${where}`
            : `kept     ${where} (the file differs; delete it on the site to load the new one)`,
        );
      } else {
        const { fileType, title } = item;
        const { uploadId, ...form } = await courses.startUpload({ ...by(), sectionId, fileType });
        const type = CONTENT_TYPES[fileType];
        await stores.sendFile(form, new Blob([Uint8Array.from(item.bytes)], { type }));
        await courses.addDocument({ ...by(), sectionId, uploadId, title });
        log(`added    ${where}`);
      }
    }
  }

  const syllabus = await courses.syllabus(course);
  const unwritten = !syllabus || !isWritten(syllabus.body);
  if (unwritten || (update && !same(syllabus.body, file.syllabus))) {
    const version = syllabus?.version ?? 0;
    await courses.saveSyllabus({ ...by(), version, body: file.syllabus });
    log(`${unwritten ? 'added   ' : 'replaced'} Syllabus`);
  } else {
    const differs = !same(syllabus.body, file.syllabus);
    log(differs ? 'kept     Syllabus (it differs; --update replaces it)' : 'same     Syllabus');
  }

  // Last, open what the file opens. A week that is already open stays open.
  const done = await changeOutline((now) => {
    const wanted = new Set(file.weeks.filter((one) => one.open).map((one) => one.title));
    const opening = now.sections.some((one) => wanted.has(one.title) && !one.open);
    const chosen = now.sections.find((one) => one.title === file.thisWeek)?.id;
    return {
      ...now,
      syllabusOpen: now.syllabusOpen || file.syllabusOpen,
      thisWeek: chosen && (opening || update || !now.thisWeek) ? chosen : now.thisWeek,
      sections: now.sections.map((one) => (wanted.has(one.title) ? { ...one, open: true } : one)),
    };
  });
  const open = done.sections.filter((one) => one.open).length;
  log(`\nDone. ${done.sections.length} weeks, ${open} of them open to students.`);
  return course;
}

/** Sends the file to S3. The form's own fields come first and the file last, as S3 requires. */
export async function sendFile(form: FileForm, file: Blob): Promise<void> {
  const data = new FormData();
  for (const [name, value] of Object.entries(form.fields)) data.append(name, value);
  data.append('file', file);
  const response = await fetch(form.url, { method: 'POST', body: data });
  // S3's own message can repeat the signed form, so only the status is passed on.
  if (!response.ok) throw new Error(`Storage refused a file (status ${response.status}).`);
}

function reader(folder: string): ReadFile {
  const root = resolve(folder);
  return (path) => {
    const full = resolve(root, path);
    const inside = relative(root, full);
    if (inside.startsWith('..') || isAbsolute(inside)) {
      throw new Error(`${path} is outside the class's folder.`);
    }
    return existsSync(full) ? readFileSync(full) : undefined;
  };
}

async function main(): Promise<void> {
  // The sign-in comes from the AWS profile. The Region is dev's.
  const region = 'us-east-2';
  const database = new DynamoDBClient({ region });
  const storage = new S3Client({ region });
  try {
    await runCourse(process.argv.slice(2), {
      env: process.env,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      reader,
      async openStores() {
        const { Buckets = [] } = await storage.send(
          new ListBucketsCommand({ Prefix: 'hs-ssom-dev-files-' }),
        );
        const bucket = Buckets.length === 1 ? Buckets[0]?.Name : undefined;
        if (!bucket) {
          throw new Error('Expected one bucket named hs-ssom-dev-files-…. Check AWS_PROFILE.');
        }
        const client = DynamoDBDocumentClient.from(database);
        return {
          courses: createCourseStore({
            client,
            tableName: 'hs-ssom-dev-courses',
            files: createS3FileStore({ client: storage, bucket }),
          }),
          people: createPeopleStore({ client, tableName: 'hs-ssom-dev-people' }),
          sendFile,
        };
      },
      async ask(question) {
        const readline = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await readline.question(question);
        } finally {
          readline.close();
        }
      },
      log: (line) => console.log(line),
    });
  } catch (error) {
    console.error(`\n${(error as Error).message}`);
    process.exitCode = 1;
  } finally {
    database.destroy();
    storage.destroy();
  }
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
