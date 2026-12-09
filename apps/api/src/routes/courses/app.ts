// The course routes (specs/005-course-management/contracts/api.md). Every route checks the
// caller's access to that course itself: hiding the screen protects nothing.
import {
  COURSE_BODY_MAX_BYTES,
  FILE_MAX_BYTES,
  addDocumentSchema,
  addTextSchema,
  createdTextSchema,
  courseAccess,
  courseListSchema,
  courseSchema,
  createdDocumentSchema,
  documentLinkQuerySchema,
  documentLinkSchema,
  fileTypeOf,
  idempotencyKeySchema,
  saveCourseSchema,
  saveTextSchema,
  savedTextSchema,
  textSchema,
  uploadFormSchema,
  uploadRequestSchema,
} from '@hs-ssom/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { CourseStore, Outline } from '../../data/courses.ts';
import type { PeopleStore } from '../../data/people.ts';
import { requireAbility, type PeopleLookup } from '../../lib/access.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import { AppError } from '../../lib/errors.ts';
import type { Metrics } from '../../lib/metrics.ts';

export type CoursesAppOptions = AppOptions & {
  store: CourseStore;
  people: PeopleLookup & Pick<PeopleStore, 'entries'>;
  metrics: Metrics;
};

const courseParams = z.object({ classId: z.guid(), yearId: z.guid() });
const sectionParams = z.object({ sectionId: z.guid() });
const itemParams = z.object({ itemId: z.guid() });

export function createCoursesApp(options: CoursesAppOptions) {
  const { store, people, metrics } = options;
  const app = createApp(options);

  // The failure alarm counts server failures only, not refused requests.
  const countFailures: MiddlewareHandler<AppEnv> = async (c, next) => {
    await next();
    if (c.res.status >= 500) metrics.peopleOperationFailure();
  };
  // Also refuses every change during a support view.
  const viewer = requireAbility(people, 'courses.view');

  const lists = () => Promise.all([people.entries('class'), people.entries('year')]);

  /** The course in the address, once the caller is allowed what the route does with it. */
  async function allowed(c: Context<AppEnv>, need: 'read' | 'edit') {
    const course = courseParams.parse(c.req.param());
    const access = c.get('access');
    const may = courseAccess(access?.person, course.classId, course.yearId);
    if (may === null || (need === 'edit' && may !== 'edit')) {
      throw new AppError(403, 'forbidden', 'You do not have access to this.');
    }
    const [classes, years] = await lists();
    const inClass = classes.find((one) => one.id === course.classId);
    const year = years.find((one) => one.id === course.yearId);
    if (!inClass || !year) throw new AppError(404, 'not_found', 'There is no such course.');
    const view = (outline: Outline) =>
      courseSchema.parse({
        className: inClass.name,
        yearName: year.name,
        mayEdit: may === 'edit' && !access?.session,
        ...outline,
      });
    return { course, view, mayEdit: may === 'edit' && !access?.session };
  }

  app.get('/api/courses', countFailures, viewer, async (c) => {
    const access = c.get('access');
    const [classes, years] = await lists();
    const courses = classes.flatMap((inClass) =>
      years.flatMap((year) => {
        const may = courseAccess(access?.person, inClass.id, year.id);
        return may === null
          ? []
          : [
              {
                classId: inClass.id,
                yearId: year.id,
                className: inClass.name,
                yearName: year.name,
                mayEdit: may === 'edit' && !access?.session,
              },
            ];
      }),
    );
    return c.json(courseListSchema.parse({ courses }), 200);
  });

  app.get('/api/courses/:classId/:yearId', countFailures, viewer, async (c) => {
    const { course, view } = await allowed(c, 'read');
    return c.json(view(await store.outline(course)), 200);
  });

  app.put('/api/courses/:classId/:yearId', countFailures, viewer, async (c) => {
    const { course, view } = await allowed(c, 'edit');
    const body = await readJson(c, COURSE_BODY_MAX_BYTES);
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

  /** The text item that is listed in the course, so that nothing unlisted can be reached. */
  async function listedText(course: { classId: string; yearId: string }, itemId: string) {
    const { sections } = await store.outline(course);
    const item = sections.flatMap((one) => one.items).find((one) => one.id === itemId);
    if (item?.kind !== 'text') throw new AppError(404, 'not_found', 'There is no such text.');
    return item;
  }

  const textsOf = '/api/courses/:classId/:yearId/sections/:sectionId/texts';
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

  const textOf = '/api/courses/:classId/:yearId/texts/:itemId';
  app.get(textOf, countFailures, viewer, async (c) => {
    const { course, mayEdit } = await allowed(c, 'read');
    const { itemId } = itemParams.parse(c.req.param());
    const item = await listedText(course, itemId);
    const stored = await store.text(course, itemId);
    if (!stored) throw new AppError(404, 'not_found', 'There is no such text.');
    return c.json(textSchema.parse({ title: item.title, mayEdit, ...stored }), 200);
  });

  app.put(textOf, countFailures, viewer, async (c) => {
    const { course } = await allowed(c, 'edit');
    const { itemId } = itemParams.parse(c.req.param());
    const body = await readJson(c, COURSE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const change = saveTextSchema.parse(body);
    await listedText(course, itemId);
    const saved = await store.saveText({
      ...course,
      itemId,
      ...change,
      actorId: c.get('userId'),
      idempotencyKey,
    });
    return c.json(savedTextSchema.parse(saved), 200);
  });

  const uploadsOf = '/api/courses/:classId/:yearId/sections/:sectionId/uploads';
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

  const documentsOf = '/api/courses/:classId/:yearId/sections/:sectionId/documents';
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

  app.get(
    '/api/courses/:classId/:yearId/documents/:itemId/link',
    countFailures,
    viewer,
    async (c) => {
      const { course } = await allowed(c, 'read');
      const { itemId } = itemParams.parse(c.req.param());
      const { as } = documentLinkQuerySchema.parse(
        // A repeated name stays a list, which the schema refuses.
        Object.fromEntries(
          Object.entries(c.req.queries()).map(([name, all]) => [
            name,
            all.length === 1 ? all[0] : all,
          ]),
        ),
      );
      const url = await store.documentLink(course, itemId, as);
      if (!url) throw new AppError(404, 'not_found', 'There is no such document.');
      return c.json(documentLinkSchema.parse({ url }), 200);
    },
  );

  return app;
}
