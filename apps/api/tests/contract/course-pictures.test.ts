// Contract tests for pictures (docs/specs/010-teach-and-weeks/contracts/api.md): asking to send one,
// the links that show them, who gets those, and every refusal. Every kind of person against the
// route is in course-access-matrix.test.ts.
import {
  COURSE_BODY_MAX_BYTES,
  MAX_PICTURES,
  PICTURE_MAX_BYTES,
  ROLES,
  courseAccess,
  pictureFormSchema,
  syllabusSchema,
  textSchema,
  weekSchema,
  type Role,
} from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createCoursesApp } from '../../src/routes/courses/app.ts';
import { noClasses } from '../support/offerings.ts';

const id = (end: string) => `019a0000-0000-4000-8000-${end.padStart(12, '0')}`;
const CALLER = id('1');
const [CLASS, YEAR] = [id('c'), id('d')];
const [WEEK, TEXT, PICTURE] = [id('a1'), id('b1'), id('e1')];
const COURSE = `/api/courses/${CLASS}/${YEAR}`;
const PICTURES = `${COURSE}/pictures`;
const DESCRIBED = 'Private description';
const LINK = 'https://files.example/private-link';

const picture = (pictureId = PICTURE, over: object = {}) => ({
  type: 'picture',
  attrs: { id: pictureId, alt: DESCRIBED, width: 16, height: 8, ...over },
});
const body = (...content: { type: string }[]) => ({ type: 'doc' as const, content });

const person = (role: Role, placed = true): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles: [role],
  placements: placed ? [{ classId: CLASS, yearId: YEAR }] : [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
});

function setup(caller: Person, open = true) {
  const lines: string[] = [];
  const people = {
    get: vi.fn<PeopleStore['get']>(async () => caller),
    session: vi.fn<PeopleStore['session']>(async () => undefined),
    entries: vi.fn<PeopleStore['entries']>(async (kind) =>
      kind === 'class'
        ? [{ id: CLASS, name: '2026-27', retired: false }]
        : [{ id: YEAR, name: 'First year', order: 1, retired: false }],
    ),
  };
  const held = { version: 3, body: body(picture()) };
  const store = {
    outline: vi.fn<CourseStore['outline']>(async () => ({
      version: 4,
      thisWeek: null,
      syllabusOpen: open,
      every: 'week',
      sections: [
        {
          id: WEEK,
          title: 'Week 1',
          topic: '',
          date: null,
          open,
          items: [{ id: TEXT, kind: 'text', title: 'Notes' }],
        },
      ],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(),
    syllabus: vi.fn<CourseStore['syllabus']>(async () => held),
    saveSyllabus: vi.fn<CourseStore['saveSyllabus']>(async () => ({ version: 4 })),
    text: vi.fn<CourseStore['text']>(async () => held),
    addText: vi.fn<CourseStore['addText']>(async () => ({ id: TEXT, version: 1 })),
    saveText: vi.fn<CourseStore['saveText']>(async () => ({ version: 4 })),
    startUpload: vi.fn<CourseStore['startUpload']>(),
    addDocument: vi.fn<CourseStore['addDocument']>(),
    documentLink: vi.fn<CourseStore['documentLink']>(),
    startPicture: vi.fn<CourseStore['startPicture']>(async () => ({
      id: PICTURE,
      url: 'https://files.example/form',
      fields: { key: `pending/${PICTURE}` },
      viewUrl: LINK,
    })),
    pictureLinks: vi.fn<CourseStore['pictureLinks']>(async () => ({ [PICTURE]: LINK })),
  };
  const app = createCoursesApp({
    ...noClasses(),
    authenticate: () => ({ userId: CALLER }),
    store,
    people,
    metrics: createMetrics({ environment: 'test', write: () => undefined }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  });
  return { app, store, lines };
}

const send = (method: string, payload: unknown, key: string | null = crypto.randomUUID()) => ({
  method,
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(payload),
});

describe('POST pictures', () => {
  it('gives a form for one picture, and a link to show it', async () => {
    const t = setup(person('teacher'));
    const key = crypto.randomUUID();
    const response = await t.app.request(PICTURES, send('POST', { size: PICTURE_MAX_BYTES }, key));
    expect(response.status).toBe(201);
    expect(pictureFormSchema.parse(await response.json())).toEqual({
      id: PICTURE,
      url: 'https://files.example/form',
      fields: { key: `pending/${PICTURE}` },
      viewUrl: LINK,
    });
    expect(t.store.startPicture).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it.each<[string, unknown, string]>([
    ['a picture over the limit', { size: PICTURE_MAX_BYTES + 1 }, 'not_accepted'],
    ['an empty picture', { size: 0 }, 'invalid_request'],
    ['no size', {}, 'invalid_request'],
    ['a size in words', { size: '10' }, 'invalid_request'],
    ['anything else', { size: 10, fileName: 'private.jpg' }, 'invalid_request'],
  ])('refuses %s', async (_what, payload, code) => {
    const t = setup(person('teacher'));
    const response = await t.app.request(PICTURES, send('POST', payload));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code } });
    expect(t.store.startPicture).not.toHaveBeenCalled();
  });

  it('refuses a request without a key, or too large', async () => {
    const t = setup(person('teacher'));
    expect((await t.app.request(PICTURES, send('POST', { size: 10 }, null))).status).toBe(400);
    const large = { size: 10, more: 'x'.repeat(COURSE_BODY_MAX_BYTES) };
    expect((await t.app.request(PICTURES, send('POST', large))).status).toBe(413);
    expect(t.store.startPicture).not.toHaveBeenCalled();
  });
});

describe('who gets the links to pictures', () => {
  const READS = [
    { what: 'a week', path: `${COURSE}/sections/${WEEK}`, schema: weekSchema },
    { what: 'a text', path: `${COURSE}/texts/${TEXT}`, schema: textSchema },
    { what: 'the syllabus', path: `${COURSE}/syllabus`, schema: syllabusSchema },
  ];
  for (const role of ROLES) {
    for (const placed of [true, false]) {
      for (const open of [true, false]) {
        const may = courseAccess(person(role, placed), CLASS, YEAR);
        const who = `${role}, ${placed ? 'placed there' : 'not placed there'}`;
        it.each(READS)(`${who}, ${open ? 'open' : 'not open'}: $what`, async (read) => {
          for (const [query, gets] of [
            ['', may !== null && open],
            ['?teaching=true', may === 'edit'],
          ] as const) {
            const t = setup(person(role, placed), open);
            const response = await t.app.request(read.path + query);
            const answer = await response.text();
            expect(response.status === 200).toBe(gets);
            if (gets) {
              expect(read.schema.parse(JSON.parse(answer)).pictures).toEqual({ [PICTURE]: LINK });
              expect(t.store.pictureLinks).toHaveBeenCalledExactlyOnceWith(
                { classId: CLASS, yearId: YEAR },
                [body(picture())],
              );
            } else {
              expect(answer).not.toContain(LINK);
              expect(answer).not.toContain(PICTURE);
              expect(t.store.pictureLinks).not.toHaveBeenCalled();
            }
          }
        });
      }
    }
  }
});

describe('saving words with pictures', () => {
  const ROUTES = [
    {
      what: 'a new text',
      method: 'POST',
      path: `${COURSE}/sections/${WEEK}/texts`,
      rest: { title: 'Notes' },
      save: 'addText',
    },
    {
      what: 'a text',
      method: 'PUT',
      path: `${COURSE}/texts/${TEXT}`,
      rest: { version: 3 },
      save: 'saveText',
    },
    {
      what: 'the syllabus',
      method: 'PUT',
      path: `${COURSE}/syllabus`,
      rest: { version: 3 },
      save: 'saveSyllabus',
    },
  ] as const;

  describe.each(ROUTES)('in $what', ({ method, path, rest, save }) => {
    it('hands them to the store with the words', async () => {
      const t = setup(person('teacher'));
      const response = await t.app.request(path, send(method, { ...rest, body: body(picture()) }));
      expect(response.ok).toBe(true);
      expect(t.store[save]).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ actorId: CALLER, body: body(picture()) }),
      );
    });

    it.each([
      ['a picture with an address', [picture(PICTURE, { src: 'https://example.com/x.jpg' })]],
      ['the same picture twice', [picture(), picture()]],
      [
        'too many pictures',
        Array.from({ length: MAX_PICTURES + 1 }, (_, n) => picture(id(`e${n + 10}`))),
      ],
      ['a video from elsewhere', [{ type: 'video', attrs: { src: 'https://example.com' } }]],
    ])('refuses %s', async (_what, content) => {
      const t = setup(person('teacher'));
      const response = await t.app.request(path, send(method, { ...rest, body: body(...content) }));
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'invalid_request' } });
      expect(t.store[save]).not.toHaveBeenCalled();
    });

    it.each(['picture_missing', 'not_accepted'] as const)(
      'says why with %s, and nothing about the picture',
      async (code) => {
        const t = setup(person('teacher'));
        t.store[save].mockRejectedValue(new AppError(400, code, 'A picture is refused.'));
        const response = await t.app.request(
          path,
          send(method, { ...rest, body: body(picture()) }),
        );
        expect(response.status).toBe(400);
        const answer = await response.text();
        expect(JSON.parse(answer)).toMatchObject({ error: { code } });
        expect(answer + t.lines.join('')).not.toContain(DESCRIBED);
      },
    );
  });
});
