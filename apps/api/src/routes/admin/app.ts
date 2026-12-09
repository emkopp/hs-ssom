// The admin routes (specs/004-roles-and-admin/contracts/api.md). Every route checks the
// caller's ability itself: hiding the screen protects nothing.
import {
  decisionResultSchema,
  decisionSchema,
  idempotencyKeySchema,
  PEOPLE_BODY_MAX_BYTES,
  queueQuerySchema,
  queueSchema,
  userIdSchema,
} from '@hs-ssom/shared';
import type { MiddlewareHandler } from 'hono';
import type { PeopleStore } from '../../data/people.ts';
import { requireAbility } from '../../lib/access.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import type { Metrics } from '../../lib/metrics.ts';

export type AdminAppOptions = AppOptions & {
  store: Pick<PeopleStore, 'get' | 'queue' | 'decide'>;
  metrics: Metrics;
};

export function createAdminApp(options: AdminAppOptions) {
  const { store, metrics } = options;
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

  app.post(
    '/api/admin/people/:userId/decision',
    countFailures,
    requireAbility(store, 'admin.change'),
    async (c) => {
      const userId = userIdSchema.parse(c.req.param('userId'));
      const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
      const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const decision = decisionSchema.parse(body);
      const person = await store.decide({
        ...decision,
        actorId: c.get('userId'),
        userId,
        idempotencyKey,
      });
      return c.json(
        decisionResultSchema.parse({
          userId: person.userId,
          status: person.status,
          roles: person.roles,
          version: person.version,
        }),
        200,
      );
    },
  );

  return app;
}
