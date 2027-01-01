// The admin routes (docs/specs/004-roles-and-admin/contracts/api.md). Every route checks the
// caller's ability itself: hiding the screen protects nothing.
import {
  abilitiesOf,
  addCompletionSchema,
  classLine,
  classPeopleSchema,
  classListSchema,
  classSchema,
  completionIdSchema,
  COPY_BODY_MAX_BYTES,
  copyPreviewSchema,
  copyQuerySchema,
  copyResultSchema,
  copySchema,
  decisionResultSchema,
  decisionSchema,
  entryIdSchema,
  groupListSchema,
  groupSchema,
  idempotencyKeySchema,
  linkServiceSchema,
  memberListSchema,
  memberQuerySchema,
  OFFERING_BODY_MAX_BYTES,
  offeringIdSchema,
  offeringListSchema,
  offeringSchema,
  PEOPLE_BODY_MAX_BYTES,
  personClassesSchema,
  personDetailSchema,
  queueQuerySchema,
  queueSchema,
  removeCompletionSchema,
  removeMemberSchema,
  saveClassSchema,
  saveGroupSchema,
  saveOfferingSchema,
  saveTermSchema,
  saveYearSchema,
  setMemberSchema,
  setPlacementsSchema,
  setRolesSchema,
  setStatusSchema,
  startSessionSchema,
  supportSessionSchema,
  termListSchema,
  termSchema,
  userIdSchema,
  yearListSchema,
  yearSchema,
  type Offering,
} from '@hs-ssom/shared';
import type { Context, MiddlewareHandler } from 'hono';
import type { OfferingStore } from '../../data/offerings.ts';
import type { PeopleStore, Person } from '../../data/people.ts';
import type { PictureStore } from '../../data/person-pictures.ts';
import type { LinkStore } from '../../data/profile-links.ts';
import { requireAbility } from '../../lib/access.ts';
import { classNaming } from '../../lib/class-names.ts';
import { shown } from '../../lib/completions.ts';
import { describeSession } from '../../lib/session-view.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import { AppError } from '../../lib/errors.ts';
import type { LogFields } from '../../lib/logger.ts';
import type { Metrics } from '../../lib/metrics.ts';

const DELETED_CLASS = 'A deleted class';

export type AdminAppOptions = AppOptions & {
  store: Pick<
    PeopleStore,
    | 'get'
    | 'queue'
    | 'decide'
    | 'members'
    | 'findByEmail'
    | 'changes'
    | 'changeRoles'
    | 'changeStatus'
    | 'changePlacements'
    | 'completions'
    | 'addCompletion'
    | 'removeCompletion'
    | 'entries'
    | 'entry'
    | 'saveEntry'
    | 'session'
    | 'startSession'
    | 'endSession'
  >;
  offerings: OfferingStore;
  links: Pick<LinkStore, 'get' | 'removeByAdmin'>;
  pictures: Pick<PictureStore, 'link' | 'removeByAdmin'>;
  metrics: Metrics;
};

export function createAdminApp(options: AdminAppOptions) {
  const { store, offerings, links, pictures, metrics } = options;
  const app = createApp(options);

  // The failure alarm counts server failures only, not refused requests.
  const countFailures: MiddlewareHandler<AppEnv> = async (c, next) => {
    await next();
    if (c.res.status >= 500) metrics.peopleOperationFailure();
  };

  app.get('/api/admin/queue', countFailures, requireAbility(store, 'admin.view'), async (c) => {
    const { cursor } = queueQuerySchema.parse(c.req.query());
    return c.json(queueSchema.parse(await store.queue({ cursor })), 200);
  });

  /** What every change answers with. */
  const resultOf = ({ userId, status, roles, version }: Person) =>
    decisionResultSchema.parse({ userId, status, roles, version });

  /** The checked parts every change has. */
  async function changeRequest(c: Context<AppEnv>) {
    const userId = userIdSchema.parse(c.req.param('userId'));
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    return { body, who: { actorId: c.get('userId'), userId, idempotencyKey } };
  }

  const summaryOf = ({ userId, name, email, status, roles, version }: Person) => ({
    userId,
    name: name ?? null,
    email,
    status,
    roles,
    version,
  });

  app.get('/api/admin/people', countFailures, requireAbility(store, 'admin.view'), async (c) => {
    const query = memberQuerySchema.parse(c.req.query());
    if ('email' in query) {
      const found = await store.findByEmail(query.email);
      const people = found ? [summaryOf(found)] : [];
      return c.json(memberListSchema.parse({ people, nextCursor: null }), 200);
    }
    return c.json(memberListSchema.parse(await store.members(query)), 200);
  });

  app.post(
    '/api/admin/people/:userId/completions',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await changeRequest(c);
      const change = { ...addCompletionSchema.parse(body), ...who };
      return c.json(resultOf(await store.addCompletion(change)), 200);
    },
  );

  app.delete(
    '/api/admin/people/:userId/completions/:completionId',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const completionId = completionIdSchema.parse(c.req.param('completionId'));
      const { body, who } = await changeRequest(c);
      const change = { ...removeCompletionSchema.parse(body), completionId, ...who };
      return c.json(resultOf(await store.removeCompletion(change)), 200);
    },
  );

  /** The checked parts of a removal that sends no body. */
  const removal = (c: Context<AppEnv>) => ({
    actorId: c.get('userId'),
    userId: userIdSchema.parse(c.req.param('userId')),
    idempotencyKey: idempotencyKeySchema.parse(c.req.header('idempotency-key')),
  });

  app.delete(
    '/api/admin/people/:userId/picture',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      await pictures.removeByAdmin(removal(c));
      return c.body(null, 204);
    },
  );

  app.delete(
    '/api/admin/people/:userId/links/:service',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const service = linkServiceSchema.parse(c.req.param('service'));
      await links.removeByAdmin({ ...removal(c), service });
      return c.body(null, 204);
    },
  );

  /** Each class's title, or else its line. Names are not copied into history (research R2). */
  async function classNamesOf(ids: string[]) {
    const names = new Map<string, string>();
    if (ids.length === 0) return names;
    const naming = await classNaming(store);
    await Promise.all(
      [...new Set(ids)].map(async (id) => {
        const found = await offerings.get(id);
        if (found) names.set(id, found.title ?? classLine(naming.names(found)));
      }),
    );
    return names;
  }

  app.get(
    '/api/admin/people/:userId',
    countFailures,
    requireAbility(store, 'admin.view'),
    async (c) => {
      const userId = userIdSchema.parse(c.req.param('userId'));
      const person = await store.get(userId);
      if (!person) throw new AppError(404, 'not_found', 'There is no such person.');
      const [changes, completions, profile] = await Promise.all([
        store.changes(userId),
        store.completions(userId),
        links.get(userId),
      ]);
      // Private links are answered as no links (D4).
      const seen = !profile.private && Object.keys(profile.links).length > 0;

      // Records hold account IDs. Show each one's name, or address while there is none.
      const actors = new Map<string, string | null>();
      for (const actor of new Set(changes.map((one) => one.actor))) {
        const found = userIdSchema.safeParse(actor).success ? await store.get(actor) : undefined;
        actors.set(actor, found ? (found.name ?? found.email) : null);
      }

      const classes = await classNamesOf(
        changes.flatMap(({ offering }) => (offering ? [offering.id] : [])),
      );

      return c.json(
        personDetailSchema.parse({
          ...summaryOf(person),
          // Once the old courses have moved, placements say nothing (spec 024).
          placements:
            person.placements.length > 0 && (await offerings.move()) !== 'moved'
              ? person.placements
              : [],
          createdAt: person.createdAt,
          // Left out when there are none, for pages that were open before there were any.
          ...(completions.length > 0 ? { completions: completions.map(shown) } : {}),
          ...(person.picture === undefined
            ? {}
            : { picture: { url: await pictures.link(userId) } }),
          ...(seen ? { links: profile.links } : {}),
          changes: changes.map(({ actor, offering, ...change }) => ({
            ...change,
            by: actors.get(actor),
            ...(offering
              ? { class: { name: classes.get(offering.id) ?? DELETED_CLASS, as: offering.as } }
              : {}),
          })),
        }),
        200,
      );
    },
  );

  app.post(
    '/api/admin/people/:userId/decision',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await changeRequest(c);
      return c.json(resultOf(await store.decide({ ...decisionSchema.parse(body), ...who })), 200);
    },
  );

  app.put(
    '/api/admin/people/:userId/roles',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await changeRequest(c);
      const change = { ...setRolesSchema.parse(body), ...who };
      return c.json(resultOf(await store.changeRoles(change)), 200);
    },
  );

  app.put(
    '/api/admin/people/:userId/status',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await changeRequest(c);
      const change = { ...setStatusSchema.parse(body), ...who };
      return c.json(resultOf(await store.changeStatus(change)), 200);
    },
  );

  app.put(
    '/api/admin/people/:userId/placements',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await changeRequest(c);
      const change = { ...setPlacementsSchema.parse(body), ...who };
      // While the old courses move, and from then on, placements no longer change.
      if ((await offerings.move()) !== 'none') {
        throw new AppError(409, 'courses_moving', 'People are placed in classes now.');
      }
      return c.json(resultOf(await store.changePlacements(change)), 200);
    },
  );

  const lists = [
    {
      path: 'classes',
      kind: 'class',
      list: classListSchema,
      one: classSchema,
      save: saveClassSchema,
    },
    { path: 'years', kind: 'year', list: yearListSchema, one: yearSchema, save: saveYearSchema },
    { path: 'terms', kind: 'term', list: termListSchema, one: termSchema, save: saveTermSchema },
    {
      path: 'groups',
      kind: 'group',
      list: groupListSchema,
      one: groupSchema,
      save: saveGroupSchema,
    },
  ] as const;

  for (const { path, kind, list, one, save } of lists) {
    app.get(`/api/admin/${path}`, countFailures, requireAbility(store, 'admin.view'), async (c) =>
      c.json(list.parse({ items: await store.entries(kind) }), 200),
    );

    app.put(
      `/api/admin/${path}/:id`,
      countFailures,
      requireAbility(store, 'admin.change'),
      async (c) => {
        const id = entryIdSchema.parse(c.req.param('id'));
        const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
        const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
        const entry = save.parse(body);
        await store.saveEntry({ ...entry, kind, id, actorId: c.get('userId'), idempotencyKey });
        return c.json(one.parse({ id, ...entry }), 200);
      },
    );
  }

  // Terms and groups have no material, so deleting one stays in this function. Programs and
  // year levels are deleted by the class-delete function.
  for (const [path, kind] of [
    ['terms', 'term'],
    ['groups', 'group'],
  ] as const) {
    app.delete(
      `/api/admin/${path}/:id`,
      countFailures,
      requireAbility(store, 'admin.change'),
      async (c) => {
        const id = entryIdSchema.parse(c.req.param('id'));
        const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
        const log = (outcome: string) =>
          c.get('logger').info('entry.delete', { operation: kind, entryId: id, outcome });
        try {
          await offerings.deleteEntry({ kind, id, actorId: c.get('userId'), idempotencyKey });
        } catch (error) {
          log(error instanceof AppError ? error.code : 'failed');
          throw error;
        }
        log('deleted');
        return c.body(null, 204);
      },
    );
  }

  /** Notes are left out for all but administrators, and in every support view (D3). */
  const seen = (c: Context<AppEnv>, { notes, ...offering }: Offering): Offering => {
    const access = c.get('access');
    const mayRead = !access?.session && access?.abilities.includes('admin.change');
    return mayRead && notes !== undefined ? { ...offering, notes } : offering;
  };

  app.get('/api/admin/offerings', countFailures, requireAbility(store, 'admin.view'), async (c) => {
    const { move, offerings: all } = await offerings.list();
    const shownTo = all.map((one) => seen(c, one));
    return c.json(offeringListSchema.parse({ move, offerings: shownTo }), 200);
  });

  app.put(
    '/api/admin/offerings/:id',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const id = offeringIdSchema.parse(c.req.param('id'));
      const body = await readJson(c, OFFERING_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const change = saveOfferingSchema.parse(body);
      // IDs only: no title, description, or notes in a log line (plan 6).
      const log = (outcome: string) =>
        c.get('logger').info('offering.save', { offeringId: id, outcome });
      let saved: Offering;
      try {
        const actorId = c.get('userId');
        saved = await offerings.save({ ...change, id, actorId, idempotencyKey });
      } catch (error) {
        log(error instanceof AppError ? error.code : 'failed');
        throw error;
      }
      log('saved');
      return c.json(offeringSchema.parse(saved), 200);
    },
  );

  // The people of a class (contracts/api.md, Part 2). Log lines carry IDs and counts only.
  const peopleOf = '/api/admin/offerings/:id/people';

  app.get(peopleOf, countFailures, requireAbility(store, 'admin.view'), async (c) => {
    const id = offeringIdSchema.parse(c.req.param('id'));
    const people = (await offerings.people(id)).map(({ as, ...person }) => ({
      ...summaryOf(person),
      as,
    }));
    return c.json(classPeopleSchema.parse({ people }), 200);
  });

  /** Runs one change to a class's people, and logs how it went. */
  async function logged<T>(
    c: Context<AppEnv>,
    event: string,
    fields: LogFields,
    work: () => Promise<T>,
    done: (result: T) => LogFields = () => ({}),
  ): Promise<T> {
    const log = (outcome: string, more: LogFields = {}) =>
      c.get('logger').info(event, { ...fields, ...more, outcome });
    let result: T;
    try {
      result = await work();
    } catch (error) {
      log(error instanceof AppError ? error.code : 'failed');
      throw error;
    }
    log('done', done(result));
    return result;
  }

  /** The checked parts of a change to one person in one class. */
  async function memberRequest(c: Context<AppEnv>) {
    const offeringId = offeringIdSchema.parse(c.req.param('id'));
    const userId = userIdSchema.parse(c.req.param('userId'));
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    return { body, who: { offeringId, userId, actorId: c.get('userId'), idempotencyKey } };
  }

  app.put(
    `${peopleOf}/:userId`,
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await memberRequest(c);
      const change = { ...setMemberSchema.parse(body), ...who };
      const { offeringId, userId, as } = change;
      const person = await logged(c, 'offering.attach', { offeringId, userId, as }, () =>
        offerings.attach(change),
      );
      return c.json(resultOf(person), 200);
    },
  );

  app.delete(
    `${peopleOf}/:userId`,
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const { body, who } = await memberRequest(c);
      const change = { ...removeMemberSchema.parse(body), ...who };
      const { offeringId, userId } = change;
      const person = await logged(c, 'offering.detach', { offeringId, userId }, () =>
        offerings.detach(change),
      );
      return c.json(resultOf(person), 200);
    },
  );

  const copyOf = '/api/admin/offerings/:id/copy';

  app.get(copyOf, countFailures, requireAbility(store, 'admin.view'), async (c) => {
    const id = offeringIdSchema.parse(c.req.param('id'));
    const { from } = copyQuerySchema.parse(c.req.query());
    return c.json(copyPreviewSchema.parse(await offerings.previewCopy(id, from)), 200);
  });

  app.post(copyOf, countFailures, requireAbility(store, 'admin.change'), async (c) => {
    const offeringId = offeringIdSchema.parse(c.req.param('id'));
    const body = await readJson(c, COPY_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const change = copySchema.parse(body);
    const result = await logged(
      c,
      'offering.copy',
      { offeringId, fromOfferingId: change.from },
      () => offerings.copy({ ...change, offeringId, actorId: c.get('userId'), idempotencyKey }),
      ({ added, leftOut }) => ({ added: added.length, leftOut: leftOut.length }),
    );
    return c.json(copyResultSchema.parse(result), 200);
  });

  app.get(
    '/api/admin/people/:userId/classes',
    countFailures,
    requireAbility(store, 'admin.view'),
    async (c) => {
      const userId = userIdSchema.parse(c.req.param('userId'));
      if (!(await store.get(userId))) {
        throw new AppError(404, 'not_found', 'There is no such person.');
      }
      const [held, { offerings: all }, naming] = await Promise.all([
        offerings.attachments(userId),
        offerings.list(),
        classNaming(store),
      ]);
      const as = new Map(held.map((one) => [one.offeringId, one.as]));
      const classes = all
        .filter((one) => as.has(one.id))
        .sort(naming.compare)
        .map((one) => ({
          id: one.id,
          as: as.get(one.id),
          ...naming.names(one),
          ...(one.title === undefined ? {} : { title: one.title }),
          closed: one.closed,
        }));
      return c.json(personClassesSchema.parse({ classes }), 200);
    },
  );

  // Support sessions. These check the caller's own record rather than requireAbility,
  // which during a session answers for what is being viewed and refuses every change.
  const supportOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
    const caller = await store.get(c.get('userId'));
    if (!abilitiesOf(caller).includes('support.impersonate')) {
      throw new AppError(403, 'forbidden', 'You do not have access to this.');
    }
    await next();
  };

  app.put('/api/support/session', countFailures, supportOnly, async (c) => {
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const target = startSessionSchema.parse(body);
    const supportId = c.get('userId');
    const session = await store.startSession({ supportId, target, idempotencyKey });
    return c.json(supportSessionSchema.parse(await describeSession(store, session)), 200);
  });

  app.delete('/api/support/session', countFailures, supportOnly, async (c) => {
    await store.endSession(c.get('userId'));
    return c.body(null, 204);
  });

  return app;
}
