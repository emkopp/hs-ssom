// Contract tests for documents (docs/specs/005-course-management/contracts/api.md), with every
// refusal.
import {
  createdDocumentSchema,
  documentLinkSchema,
  uploadFormSchema,
  type Role,
} from '@hs-ssom/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CourseStore } from '../../src/data/courses.ts';
import type { PeopleStore, Person, SupportSession } from '../../src/data/people.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createMetrics } from '../../src/lib/metrics.ts';
import { createCoursesApp } from '../../src/routes/courses/app.ts';
import { noClasses } from '../support/offerings.ts';

const CALLER = '019a0000-0000-4000-8000-000000000001';
const MEMBER = '019a0000-0000-4000-8000-000000000002';
const CLASS = '019a0000-0000-4000-8000-00000000000c';
const YEAR = '019a0000-0000-4000-8000-00000000000d';
const OTHER_YEAR = '019a0000-0000-4000-8000-00000000000e';
const SECTION = '019a0000-0000-4000-8000-0000000000a1';
const UPLOAD = '019a0000-0000-4000-8000-0000000000c1';
const DOCUMENT = '019a0000-0000-4000-8000-0000000000b3';
const COURSE = `/api/courses/${CLASS}/${YEAR}`;
const UPLOADS = `${COURSE}/sections/${SECTION}/uploads`;
const DOCUMENTS = `${COURSE}/sections/${SECTION}/documents`;
const LINK = `${COURSE}/documents/${DOCUMENT}/link`;

const person = (roles: Role[], over: Partial<Person> = {}): Person => ({
  userId: CALLER,
  email: 'caller@example.com',
  status: 'approved',
  roles,
  placements: [{ classId: CLASS, yearId: YEAR }],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

const LISTED = {
  id: DOCUMENT,
  kind: 'document' as const,
  title: 'Lesson plan',
  fileType: 'pdf' as const,
  size: 5,
};

function setup(
  caller: Person | undefined,
  session?: SupportSession,
  member?: Person,
  open: boolean = true,
) {
  const lines: string[] = [];
  const metrics: string[] = [];
  const people = {
    get: vi.fn<PeopleStore['get']>(async (userId) => (userId === MEMBER ? member : caller)),
    session: vi.fn<PeopleStore['session']>(async () => session),
    entries: vi.fn<PeopleStore['entries']>(async (kind) =>
      kind === 'class'
        ? [{ id: CLASS, name: '2026-27', retired: false }]
        : [{ id: YEAR, name: 'First year', order: 1, retired: false }],
    ),
  };
  const store = {
    outline: vi.fn<CourseStore['outline']>(async () => ({
      version: 4,
      thisWeek: null,
      syllabusOpen: false,
      every: 'week',
      sections: [
        {
          id: SECTION,
          title: 'Week 1',
          topic: '',
          date: null,
          open,
          items: [LISTED],
        },
      ],
    })),
    saveOutline: vi.fn<CourseStore['saveOutline']>(),
    syllabus: vi.fn<CourseStore['syllabus']>(),
    saveSyllabus: vi.fn<CourseStore['saveSyllabus']>(),
    text: vi.fn<CourseStore['text']>(),
    addText: vi.fn<CourseStore['addText']>(),
    saveText: vi.fn<CourseStore['saveText']>(),
    startUpload: vi.fn<CourseStore['startUpload']>(async () => ({
      uploadId: UPLOAD,
      url: 'https://files.example/form',
      fields: { key: `pending/${UPLOAD}`, policy: 'p' },
    })),
    addDocument: vi.fn<CourseStore['addDocument']>(async () => ({ id: DOCUMENT, version: 5 })),
    documentLink: vi.fn<CourseStore['documentLink']>(async () => 'https://files.example/get?x=1'),
    startPicture: vi.fn<CourseStore['startPicture']>(),
    pictureLinks: vi.fn<CourseStore['pictureLinks']>(async () => ({})),
  };
  const app = createCoursesApp({
    ...noClasses(),
    authenticate: () => ({ userId: CALLER }),
    store,
    people,
    metrics: createMetrics({ environment: 'test', write: (line) => metrics.push(line) }),
    loggerFor: (correlationId) =>
      createLogger({ functionName: 'test', correlationId, write: (line) => lines.push(line) }),
  });
  return { app, store, lines, metrics };
}

const send = (payload: unknown, key: string | null = crypto.randomUUID()) => ({
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(key === null ? {} : { 'idempotency-key': key }),
  },
  body: JSON.stringify(payload),
});
const upload = { fileName: 'Lesson plan.PDF', size: 2048 };
const accept = { uploadId: UPLOAD, title: ' Lesson plan ' };

describe('POST an upload', () => {
  it.each<Role>(['teacher', 'administrator'])('gives a %s a signed form', async (role) => {
    const t = setup(person([role]));
    const key = crypto.randomUUID();
    const response = await t.app.request(UPLOADS, send(upload, key));
    expect(response.status).toBe(201);
    expect(uploadFormSchema.parse(await response.json()).uploadId).toBe(UPLOAD);
    // The kind comes from the name; the name itself goes no further.
    expect(t.store.startUpload).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      sectionId: SECTION,
      fileType: 'pdf',
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it('accepts a Word file by its name', async () => {
    const t = setup(person(['teacher']));
    await t.app.request(UPLOADS, send({ fileName: 'notes.docx', size: 10 }));
    expect(t.store.startUpload).toHaveBeenCalledWith(expect.objectContaining({ fileType: 'docx' }));
  });

  it.each<Role>(['student', 'support'])('refuses a %s', async (role) => {
    const t = setup(person([role]));
    expect((await t.app.request(UPLOADS, send(upload))).status).toBe(403);
    expect(t.store.startUpload).not.toHaveBeenCalled();
  });

  it('refuses a teacher placed elsewhere', async () => {
    const t = setup(person(['teacher'], { placements: [{ classId: CLASS, yearId: OTHER_YEAR }] }));
    expect((await t.app.request(UPLOADS, send(upload))).status).toBe(403);
    expect(t.store.startUpload).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['a text file', { fileName: 'notes.txt', size: 10 }],
    ['an old Word file', { fileName: 'notes.doc', size: 10 }],
    ['a name with no ending', { fileName: 'notes', size: 10 }],
    ['an ending hidden by another', { fileName: 'notes.pdf.exe', size: 10 }],
    ['a file over 10 MB', { fileName: 'big.pdf', size: 10 * 1024 * 1024 + 1 }],
  ])('refuses %s as not accepted', async (_what, payload) => {
    const t = setup(person(['teacher']));
    const response = await t.app.request(UPLOADS, send(payload));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'not_accepted' } });
    expect(t.store.startUpload).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['an empty file', { fileName: 'a.pdf', size: 0 }],
    ['no size', { fileName: 'a.pdf' }],
    ['a size that is not whole', { fileName: 'a.pdf', size: 1.5 }],
    ['no name', { size: 10 }],
    ['another field', { ...upload, type: 'pdf' }],
  ])('refuses %s as not valid', async (_what, payload) => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(UPLOADS, send(payload))).status).toBe(400);
    expect(t.store.startUpload).not.toHaveBeenCalled();
  });

  it('needs a request key, and passes on a section that is not there', async () => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(UPLOADS, send(upload, null))).status).toBe(400);
    t.store.startUpload.mockRejectedValue(new AppError(404, 'not_found', 'No such section.'));
    expect((await t.app.request(UPLOADS, send(upload))).status).toBe(404);
  });
});

describe('POST a document', () => {
  it.each<Role>(['teacher', 'administrator'])('adds one for a %s', async (role) => {
    const t = setup(person([role]));
    const key = crypto.randomUUID();
    const response = await t.app.request(DOCUMENTS, send(accept, key));
    expect(response.status).toBe(201);
    expect(createdDocumentSchema.parse(await response.json())).toEqual({
      id: DOCUMENT,
      version: 5,
    });
    expect(t.store.addDocument).toHaveBeenCalledExactlyOnceWith({
      classId: CLASS,
      yearId: YEAR,
      sectionId: SECTION,
      uploadId: UPLOAD,
      title: 'Lesson plan',
      actorId: CALLER,
      idempotencyKey: key,
    });
  });

  it.each<Role>(['student', 'support'])('refuses a %s', async (role) => {
    const t = setup(person([role]));
    expect((await t.app.request(DOCUMENTS, send(accept))).status).toBe(403);
    expect(t.store.addDocument).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['no upload', { title: 'x' }],
    ['an upload that is not an ID', { uploadId: 'nope', title: 'x' }],
    ['no title', { uploadId: UPLOAD }],
    ['an empty title', { uploadId: UPLOAD, title: ' ' }],
    ['a size', { ...accept, size: 5 }],
  ])('refuses %s', async (_what, payload) => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(DOCUMENTS, send(payload))).status).toBe(400);
    expect(t.store.addDocument).not.toHaveBeenCalled();
  });

  it('needs a request key', async () => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(DOCUMENTS, send(accept, null))).status).toBe(400);
  });

  it.each<[number, string]>([
    [400, 'not_accepted'],
    [404, 'not_found'],
    [409, 'conflict'],
  ])('passes on a refusal of %i', async (status, code) => {
    const t = setup(person(['teacher']));
    t.store.addDocument.mockRejectedValue(
      new AppError(status as 400 | 404 | 409, code as 'conflict', 'Refused.'),
    );
    const response = await t.app.request(DOCUMENTS, send(accept));
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  });
});

describe('GET a document link', () => {
  it.each<[Role, string]>([
    ['teacher', 'view'],
    ['student', 'view'],
    ['student', 'download'],
    ['administrator', 'download'],
    ['support', 'view'],
  ])('gives a %s a link to %s', async (role, use) => {
    const t = setup(person([role], role === 'support' ? { placements: [] } : {}));
    const response = await t.app.request(`${LINK}?as=${use}`);
    expect(response.status).toBe(200);
    expect(documentLinkSchema.parse(await response.json()).url).toBe(
      'https://files.example/get?x=1',
    );
    expect(t.store.documentLink).toHaveBeenCalledExactlyOnceWith(
      { classId: CLASS, yearId: YEAR },
      LISTED,
      use,
    );
  });

  it.each<[string, Person | undefined]>([
    ['a guest', person(['guest'])],
    ['someone with no record', undefined],
    ['a waiting person', person(['student'], { status: 'waiting' })],
    ['a student placed elsewhere', person(['student'], { placements: [] })],
    [
      'a teacher placed in another year',
      person(['teacher'], { placements: [{ classId: CLASS, yearId: OTHER_YEAR }] }),
    ],
  ])('refuses %s', async (_who, caller) => {
    const t = setup(caller);
    expect((await t.app.request(`${LINK}?as=view`)).status).toBe(403);
    expect(t.store.documentLink).not.toHaveBeenCalled();
  });

  it.each(['', '?as=open', '?as=view&as=download', '?as=view&x=1', '?as=view&teaching=no'])(
    'refuses the query "%s"',
    async (query) => {
      const t = setup(person(['teacher']));
      expect((await t.app.request(`${LINK}${query}`)).status).toBe(400);
      expect(t.store.documentLink).not.toHaveBeenCalled();
    },
  );

  it('answers 404 when the course lists no such document', async () => {
    const t = setup(person(['teacher']));
    const unlisted = `${COURSE}/documents/${SECTION}/link?as=download`;
    expect((await t.app.request(unlisted)).status).toBe(404);
    expect(t.store.documentLink).not.toHaveBeenCalled();

    // A text is not a document.
    t.store.documentLink.mockResolvedValue(undefined);
    expect((await t.app.request(`${LINK}?as=download`)).status).toBe(404);
  });

  it('gives one in an unopened week only while teaching', async () => {
    const t = setup(person(['teacher']), undefined, undefined, false);
    expect((await t.app.request(`${LINK}?as=view`)).status).toBe(404);
    expect(t.store.documentLink).not.toHaveBeenCalled();
    expect((await t.app.request(`${LINK}?as=view&teaching=true`)).status).toBe(200);
  });

  it('passes on that only a PDF can be shown', async () => {
    const t = setup(person(['teacher']));
    t.store.documentLink.mockRejectedValue(new AppError(400, 'invalid_request', 'Not valid.'));
    expect((await t.app.request(`${LINK}?as=view`)).status).toBe(400);
  });

  it('refuses an item that is not an ID', async () => {
    const t = setup(person(['teacher']));
    expect((await t.app.request(`${COURSE}/documents/nope/link?as=view`)).status).toBe(400);
  });
});

describe('during a support view', () => {
  const until = '2026-12-08T12:30:00.000Z';
  const support = person(['support'], { placements: [] });

  it('gives a link to the member’s document, and nothing that changes', async () => {
    const member = person(['teacher'], { userId: MEMBER });
    const t = setup(support, { userId: MEMBER, expiresAt: until }, member);
    expect((await t.app.request(`${LINK}?as=view`)).status).toBe(200);
    expect((await t.app.request(UPLOADS, send(upload))).status).toBe(403);
    expect((await t.app.request(DOCUMENTS, send(accept))).status).toBe(403);
    expect(t.store.startUpload).not.toHaveBeenCalled();
    expect(t.store.addDocument).not.toHaveBeenCalled();
  });
});

describe('logs and metrics', () => {
  it('keep file names and titles out, and count a server failure', async () => {
    const t = setup(person(['teacher']));
    await t.app.request(UPLOADS, send(upload));
    await t.app.request(DOCUMENTS, send(accept));
    t.store.documentLink.mockRejectedValue(new Error('bucket gone'));
    expect((await t.app.request(`${LINK}?as=download`)).status).toBe(500);
    const logged = t.lines.join('');
    for (const secret of ['Lesson plan', '.PDF', 'files.example']) {
      expect(logged).not.toContain(secret);
    }
    expect(t.metrics.join('')).toContain('PeopleOperationFailure');
  });
});
