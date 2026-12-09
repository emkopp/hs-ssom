// The routes about the caller's own account (specs/004-roles-and-admin/contracts/api.md).
// Everyone signed in may use them, whatever their status.
import {
  abilitiesOf,
  idempotencyKeySchema,
  meSchema,
  PEOPLE_BODY_MAX_BYTES,
  setNameSchema,
  type Me,
} from '@hs-ssom/shared';
import type { MiddlewareHandler } from 'hono';
import type { PeopleStore, Person } from '../../data/people.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { readJson } from '../../lib/body.ts';
import type { Metrics } from '../../lib/metrics.ts';

export type MeAppOptions = AppOptions & {
  store: Pick<PeopleStore, 'get' | 'setName'>;
  metrics: Metrics;
};

function summary(person: Person | undefined): Me {
  return meSchema.parse({
    name: person?.name ?? null,
    status: person?.status ?? 'none',
    roles: person?.roles ?? [],
    abilities: abilitiesOf(person),
    placements: person?.placements ?? [],
  });
}

export function createMeApp(options: MeAppOptions) {
  const { store, metrics } = options;
  const app = createApp(options);

  // The failure alarm counts server failures only, not refused requests.
  const countFailures: MiddlewareHandler<AppEnv> = async (c, next) => {
    await next();
    if (c.res.status >= 500) metrics.peopleOperationFailure();
  };

  // The account comes from the verified token only, never from the request.
  app.get('/api/me', countFailures, async (c) =>
    c.json(summary(await store.get(c.get('userId'))), 200),
  );

  app.put('/api/me/name', countFailures, async (c) => {
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const { name } = setNameSchema.parse(body);
    return c.json(summary(await store.setName(c.get('userId'), name, idempotencyKey)), 200);
  });

  return app;
}
