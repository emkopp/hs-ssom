// The course routes (docs/specs/005-course-management/contracts/api.md and
// docs/specs/010-teach-and-weeks/contracts/api.md). Every route checks the caller's access to that
// course itself: hiding the screen protects nothing.
//
// Reading gives what students may see, to everyone. Only "teaching=true" gives unopened weeks,
// and only to those who may edit the course, so a page that forgets it shows less, never more.
import {
  COURSE_BODY_MAX_BYTES,
  EMPTY_TEXT,
  FILE_MAX_BYTES,
  MAX_CLASSES_PER_PERSON,
  MAX_SUMMARIES,
  OUTLINE_BODY_MAX_BYTES,
  PICTURE_MAX_BYTES,
  addDocumentSchema,
  addTextSchema,
  builtCourseSchema,
  classAccess,
  classListingSchema,
  createdTextSchema,
  courseAccess,
  courseListSchema,
  courseSchema,
  createdDocumentSchema,
  documentLinkQuerySchema,
  documentLinkSchema,
  fileTypeOf,
  forReaders,
  idempotencyKeySchema,
  listedItem,
  pictureFormSchema,
  pictureRequestSchema,
  saveCourseSchema,
  saveSyllabusSchema,
  saveTextSchema,
  savedTextSchema,
  syllabusSchema,
  textSchema,
  thisWeekOf,
  uploadFormSchema,
  uploadRequestSchema,
  weekSchema,
  type AttachAs,
  type ListKind,
  type Offering,
  type Section,
  type WeekSummary,
} from '@hs-ssom/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { CourseId, CourseStore, Outline } from '../../data/courses.ts';
import type { OfferingStore } from '../../data/offerings.ts';
import type { PeopleStore } from '../../data/people.ts';
import { requireAbility, viewedPerson, type PeopleLookup } from '../../lib/access.ts';
import { classNaming } from '../../lib/class-names.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import { AppError } from '../../lib/errors.ts';
import type { Metrics } from '../../lib/metrics.ts';

export type CoursesAppOptions = AppOptions & {
  store: CourseStore;
  people: PeopleLookup & Pick<PeopleStore, 'entries'>;
  offerings: Pick<OfferingStore, 'move' | 'find' | 'list' | 'attachment' | 'attachments'>;
  metrics: Metrics;
};

const courseParams = z.object({ classId: z.guid(), yearId: z.guid() });
const classParams = z.object({ offeringId: z.guid() });
const sectionParams = z.object({ sectionId: z.guid() });
const itemParams = z.object({ itemId: z.guid() });

/** "teaching=true" or nothing. Anything else is refused rather than guessed at. */
function isTeaching(c: Context<AppEnv>): boolean {
  const given = c.req.queries('teaching');
  if (given === undefined) return false;
  if (given.length === 1 && given[0] === 'true') return true;
  throw new AppError(400, 'invalid_request', 'The request is not valid.');
}

const forbidden = () => new AppError(403, 'forbidden', 'You do not have access to this.');
const moving = () =>
  new AppError(409, 'courses_moving', 'Courses are being moved. Nothing can be changed for now.');
const missing = (what: string) => new AppError(404, 'not_found', `There is no such ${what}.`);

/** How far a course has come, for the list of classes in Teach. */
function summaryOf(outline: Outline): WeekSummary {
  const { sections } = outline;
  const named = (one: Section | undefined) =>
    one ? { id: one.id, title: one.title, topic: one.topic } : null;
  const current = sections.findIndex((one) => one.id === thisWeekOf(outline));
  return {
    sections: sections.length,
    open: sections.filter((one) => one.open).length,
    thisWeek: named(sections[current]),
    next: named(sections.find((one, place) => place > current && !one.open)),
  };
}

export function createCoursesApp(options: CoursesAppOptions) {
  const { store, people, offerings, metrics } = options;
  const app = createApp(options);

  // The failure alarm counts server failures only, not refused requests.
  const countFailures: MiddlewareHandler<AppEnv> = async (c, next) => {
    await next();
    if (c.res.status >= 500) metrics.peopleOperationFailure();
  };
  // Also refuses every change during a support view.
  const viewer = requireAbility(people, 'courses.view');

  // One that is being deleted is no longer there, so nothing can be read from it or added to it.
  const listed = async (kind: ListKind) =>
    (await people.entries(kind)).filter((one) => !one.deleting);
  const lists = () => Promise.all([listed('class'), listed('year')]);

  /** What both kinds of course do with an outline, once access has been decided. */
  function prepared(
    course: CourseId,
    teaching: boolean,
    mayEdit: boolean,
    shape: (outline: Outline, shown: object) => object,
  ) {
    /** The one place that decides whether unopened weeks keep their content. */
    const seen = (outline: Outline) => (teaching ? outline : forReaders(outline));
    const view = (outline: Outline) => {
      // How often the class meets is for those who prepare it. Pages loaded before it existed
      // refuse a reply with it, so readers' pages are not given it.
      const { every, ...shown } = seen(outline);
      return shape(outline, {
        mayEdit,
        ...shown,
        ...(teaching ? { every } : {}),
        thisWeek: thisWeekOf(outline),
      });
    };
    return { course, view, mayEdit, outline: async () => seen(await store.outline(course)) };
  }

  /** The course of a class and year level in the address. */
  async function allowedPair(c: Context<AppEnv>, need: 'read' | 'edit') {
    const teaching = need === 'edit' || isTeaching(c);
    const course = courseParams.parse(c.req.param());
    const move = await offerings.move();
    // Once moved, these are gone: the classes that have them now are at /api/classes.
    if (move === 'moved') throw missing('course');
    const access = c.get('access');
    const may = courseAccess(access?.person, course.classId, course.yearId);
    if (may === null || (teaching && may !== 'edit')) throw forbidden();
    const [classes, years] = await lists();
    const inClass = classes.find((one) => one.id === course.classId);
    const year = years.find((one) => one.id === course.yearId);
    if (!inClass || !year) throw missing('course');
    if (move === 'moving' && need === 'edit') throw moving();
    const mayEdit = teaching && !access?.session && move === 'none';
    return prepared(course, teaching, mayEdit, (_outline, shown) =>
      courseSchema.parse({ className: inClass.name, yearName: year.name, ...shown }),
    );
  }

  /** How the caller, or the member they view, is attached. None in a role view. */
  const attachedAs = async (c: Context<AppEnv>, offeringId: string) => {
    const access = c.get('access');
    const viewed = access && viewedPerson(access);
    return viewed ? offerings.attachment(viewed.userId, offeringId) : undefined;
  };

  /** The course of the built class in the address. */
  async function allowedClass(c: Context<AppEnv>, need: 'read' | 'edit') {
    const teaching = need === 'edit' || isTeaching(c);
    const { offeringId } = classParams.parse(c.req.param());
    const access = c.get('access');
    const [found, as] = await Promise.all([offerings.find(offeringId), attachedAs(c, offeringId)]);
    const may = classAccess(access?.person, as, found?.closed ?? false);
    if (may === null || (need === 'edit' && may !== 'edit') || (teaching && may === 'read')) {
      throw forbidden();
    }
    if (!found || found.deleting) throw missing('course');
    const naming = await classNaming(people);
    const { programName, yearName, termName, groupName } = naming.names(found);
    const mayEdit = teaching && may === 'edit' && !access?.session;
    // Notes are for administrators and the class's teachers, never for support (FR-003, D3).
    const notes = teaching && !access?.session ? found.notes : undefined;
    return prepared({ offeringId }, teaching, mayEdit, (_outline, shown) =>
      builtCourseSchema.parse({
        className: programName,
        yearName,
        termName,
        ...(groupName === undefined ? {} : { groupName }),
        ...(found.title === undefined ? {} : { title: found.title }),
        closed: found.closed,
        ...(found.description === undefined ? {} : { description: found.description }),
        ...(notes === undefined ? {} : { notes }),
        ...shown,
      }),
    );
  }

  const allowed = (c: Context<AppEnv>, need: 'read' | 'edit') =>
    'offeringId' in c.req.param() ? allowedClass(c, need) : allowedPair(c, need);

  app.get('/api/courses', countFailures, viewer, async (c) => {
    const access = c.get('access');
    const teaching = isTeaching(c);
    const move = await offerings.move();
    if (move === 'moved') return c.json(courseListSchema.parse({ courses: [] }), 200);
    const [classes, years] = await lists();
    const courses = classes.flatMap((inClass) =>
      years.flatMap((year) => {
        const may = courseAccess(access?.person, inClass.id, year.id);
        return may === null || (teaching && may !== 'edit')
          ? []
          : [
              {
                classId: inClass.id,
                yearId: year.id,
                className: inClass.name,
                yearName: year.name,
                mayEdit: teaching && !access?.session && move === 'none',
              },
            ];
      }),
    );
    if (!teaching || courses.length > MAX_SUMMARIES) {
      return c.json(courseListSchema.parse({ courses }), 200);
    }
    const summarized = await Promise.all(
      courses.map(async (one) => ({ ...one, summary: summaryOf(await store.outline(one)) })),
    );
    return c.json(courseListSchema.parse({ courses: summarized }), 200);
  });

  app.get('/api/classes', countFailures, viewer, async (c) => {
    const access = c.get('access');
    const teaching = isTeaching(c);
    const viewed = access && viewedPerson(access);
    const [{ offerings: all }, held, naming] = await Promise.all([
      offerings.list(),
      viewed ? offerings.attachments(viewed.userId) : [],
      classNaming(people),
    ]);
    const as = new Map<string, AttachAs>(held.map((one) => [one.offeringId, one.as]));
    const listedAs = (found: Offering) => {
      const may = classAccess(access?.person, as.get(found.id), found.closed);
      if (may === null || found.deleting || (teaching && may === 'read')) return [];
      return [
        {
          id: found.id,
          ...naming.names(found),
          ...(found.title === undefined ? {} : { title: found.title }),
          closed: found.closed,
          mayEdit: teaching && may === 'edit' && !access?.session,
        },
      ];
    };
    const classes = all.sort(naming.compare).flatMap(listedAs);
    if (!teaching || classes.length > MAX_CLASSES_PER_PERSON) {
      return c.json(classListingSchema.parse({ classes }), 200);
    }
    const summarized = await Promise.all(
      classes.map(async (one) => ({
        ...one,
        summary: summaryOf(await store.outline({ offeringId: one.id })),
      })),
    );
    return c.json(classListingSchema.parse({ classes: summarized }), 200);
  });

  // The same routes for a class and year level and for a built class.
  for (const base of ['/api/courses/:classId/:yearId', '/api/classes/:offeringId']) {
    app.get(base, countFailures, viewer, async (c) => {
      const { course, view } = await allowed(c, 'read');
      return c.json(view(await store.outline(course)), 200);
    });

    app.put(base, countFailures, viewer, async (c) => {
      const { course, view } = await allowed(c, 'edit');
      const body = await readJson(c, OUTLINE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const change = saveCourseSchema.parse(body);
      const outline = await store.saveOutline({
        ...course,
        ...change,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(view(outline), 200);
    });

    app.get(`${base}/sections/:sectionId`, countFailures, viewer, async (c) => {
      const { course, outline } = await allowed(c, 'read');
      const { sectionId } = sectionParams.parse(c.req.param());
      const section = (await outline()).sections.find((one) => one.id === sectionId);
      // A reader is told the same of a week that is not open as of one that is not there.
      if (!section || (!section.open && !isTeaching(c))) throw missing('week');
      const texts = await Promise.all(
        section.items
          .filter((item) => item.kind === 'text')
          .map(async ({ id }) => [id, await store.text(course, id)] as const),
      );
      // A text deleted since the outline was read is left out.
      const found = texts.flatMap(([id, text]) => (text ? [[id, text] as const] : []));
      const pictures = await store.pictureLinks(
        course,
        found.map(([, { body }]) => body),
      );
      return c.json(weekSchema.parse({ section, texts: Object.fromEntries(found), pictures }), 200);
    });

    const syllabusOf = `${base}/syllabus`;
    app.get(syllabusOf, countFailures, viewer, async (c) => {
      const { course, outline } = await allowed(c, 'read');
      // A reader is told the same of one that is not open as of one that is not there.
      if (!(await outline()).syllabusOpen && !isTeaching(c)) throw missing('syllabus');
      const stored = (await store.syllabus(course)) ?? { version: 0, body: EMPTY_TEXT };
      const pictures = await store.pictureLinks(course, [stored.body]);
      return c.json(syllabusSchema.parse({ ...stored, pictures }), 200);
    });

    app.put(syllabusOf, countFailures, viewer, async (c) => {
      const { course } = await allowed(c, 'edit');
      const body = await readJson(c, COURSE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const change = saveSyllabusSchema.parse(body);
      const saved = await store.saveSyllabus({
        ...course,
        ...change,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(savedTextSchema.parse(saved), 200);
    });

    /** The text that the outline lists, so that nothing unlisted or unopened can be reached. */
    function listedText(outline: Outline, itemId: string) {
      const item = listedItem(outline, itemId);
      if (item?.kind !== 'text') throw missing('text');
      return item;
    }

    const textsOf = `${base}/sections/:sectionId/texts`;
    app.post(textsOf, countFailures, viewer, async (c) => {
      const { course } = await allowed(c, 'edit');
      const { sectionId } = sectionParams.parse(c.req.param());
      const body = await readJson(c, COURSE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const added = addTextSchema.parse(body);
      const created = await store.addText({
        ...course,
        sectionId,
        ...added,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(createdTextSchema.parse(created), 201);
    });

    const textOf = `${base}/texts/:itemId`;
    app.get(textOf, countFailures, viewer, async (c) => {
      const { course, mayEdit, outline } = await allowed(c, 'read');
      const { itemId } = itemParams.parse(c.req.param());
      const item = listedText(await outline(), itemId);
      const stored = await store.text(course, itemId);
      if (!stored) throw missing('text');
      const pictures = await store.pictureLinks(course, [stored.body]);
      return c.json(textSchema.parse({ title: item.title, mayEdit, ...stored, pictures }), 200);
    });

    app.put(textOf, countFailures, viewer, async (c) => {
      const { course, outline } = await allowed(c, 'edit');
      const { itemId } = itemParams.parse(c.req.param());
      const body = await readJson(c, COURSE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const change = saveTextSchema.parse(body);
      listedText(await outline(), itemId);
      const saved = await store.saveText({
        ...course,
        itemId,
        ...change,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(savedTextSchema.parse(saved), 200);
    });

    // The browser sends the picture to storage. It is checked when a text that shows it is saved.
    app.post(`${base}/pictures`, countFailures, viewer, async (c) => {
      const { course } = await allowed(c, 'edit');
      const body = await readJson(c, COURSE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      if (pictureRequestSchema.parse(body).size > PICTURE_MAX_BYTES) {
        throw new AppError(400, 'not_accepted', 'Only JPEG pictures up to 2 MB can be added.');
      }
      const form = await store.startPicture({
        ...course,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(pictureFormSchema.parse(form), 201);
    });

    const uploadsOf = `${base}/sections/:sectionId/uploads`;
    app.post(uploadsOf, countFailures, viewer, async (c) => {
      const { course } = await allowed(c, 'edit');
      const { sectionId } = sectionParams.parse(c.req.param());
      const body = await readJson(c, COURSE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const { fileName, size } = uploadRequestSchema.parse(body);
      // Only the kind is taken from the name. It is not stored or logged (FR-016).
      const fileType = fileTypeOf(fileName);
      if (!fileType || size > FILE_MAX_BYTES) {
        throw new AppError(
          400,
          'not_accepted',
          'Only PDF and Word (.docx) files up to 10 MB can be added.',
        );
      }
      const form = await store.startUpload({
        ...course,
        sectionId,
        fileType,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(uploadFormSchema.parse(form), 201);
    });

    const documentsOf = `${base}/sections/:sectionId/documents`;
    app.post(documentsOf, countFailures, viewer, async (c) => {
      const { course } = await allowed(c, 'edit');
      const { sectionId } = sectionParams.parse(c.req.param());
      const body = await readJson(c, COURSE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const added = addDocumentSchema.parse(body);
      const created = await store.addDocument({
        ...course,
        sectionId,
        ...added,
        actorId: c.get('userId'),
        idempotencyKey,
      });
      return c.json(createdDocumentSchema.parse(created), 201);
    });

    app.get(`${base}/documents/:itemId/link`, countFailures, viewer, async (c) => {
      const { course, outline } = await allowed(c, 'read');
      const { itemId } = itemParams.parse(c.req.param());
      const { as } = documentLinkQuerySchema.parse(
        // A repeated name stays a list, which the schema refuses.
        Object.fromEntries(
          Object.entries(c.req.queries())
            .filter(([name]) => name !== 'teaching')
            .map(([name, all]) => [name, all.length === 1 ? all[0] : all]),
        ),
      );
      const item = listedItem(await outline(), itemId);
      const url = item && (await store.documentLink(course, item, as));
      if (!url) throw missing('document');
      return c.json(documentLinkSchema.parse({ url }), 200);
    });
  }

  return app;
}
