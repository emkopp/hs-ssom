// The admin routes (docs/specs/004-roles-and-admin/contracts/api.md). Every route checks the
// caller's ability itself: hiding the screen protects nothing.
import {
  abilitiesOf,
  addCompletionSchema,
  classListSchema,
  classSchema,
  completionIdSchema,
  decisionResultSchema,
  decisionSchema,
  entryIdSchema,
  idempotencyKeySchema,
  linkServiceSchema,
  memberListSchema,
  memberQuerySchema,
  PEOPLE_BODY_MAX_BYTES,
  personDetailSchema,
  queueQuerySchema,
  queueSchema,
  removeCompletionSchema,
  saveClassSchema,
  saveYearSchema,
  setPlacementsSchema,
  setRolesSchema,
  setStatusSchema,
  startSessionSchema,
  supportSessionSchema,
  userIdSchema,
  yearListSchema,
  yearSchema,
} from '@hs-ssom/shared';
import type { Context, MiddlewareHandler } from 'hono';
import type { PeopleStore, Person } from '../../data/people.ts';
import type { PictureStore } from '../../data/person-pictures.ts';
import type { LinkStore } from '../../data/profile-links.ts';
import { requireAbility } from '../../lib/access.ts';
import { shown } from '../../lib/completions.ts';
import { describeSession } from '../../lib/session-view.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import { AppError } from '../../lib/errors.ts';
import type { Metrics } from '../../lib/metrics.ts';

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
  links: Pick<LinkStore, 'get' | 'removeByAdmin'>;
  pictures: Pick<PictureStore, 'link' | 'removeByAdmin'>;
  metrics: Metrics;
};

export function createAdminApp(options: AdminAppOptions) {
  const { store, links, pictures, metrics } = options;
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

      return c.json(
        personDetailSchema.parse({
          ...summaryOf(person),
          placements: person.placements,
          createdAt: person.createdAt,
          // Left out when there are none, for pages that were open before there were any.
          ...(completions.length > 0 ? { completions: completions.map(shown) } : {}),
          ...(person.picture === undefined
            ? {}
            : { picture: { url: await pictures.link(userId) } }),
          ...(seen ? { links: profile.links } : {}),
          changes: changes.map(({ actor, ...change }) => ({ ...change, by: actors.get(actor) })),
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
