// The course routes (specs/005-course-management/contracts/api.md). Every route checks the
// caller's access to that course itself: hiding the screen protects nothing.
import {
  COURSE_BODY_MAX_BYTES,
  courseAccess,
  courseListSchema,
  courseSchema,
  idempotencyKeySchema,
  saveCourseSchema,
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

const courseParams = z.strictObject({ classId: z.guid(), yearId: z.guid() });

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
    return { course, view };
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

  return app;
}
