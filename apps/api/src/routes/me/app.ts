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
  store: Pick<PeopleStore, 'get' | 'setName' | 'entry'>;
  metrics: Metrics;
};

/** The placements with the names of their class and year. */
async function named(store: MeAppOptions['store'], person: Person | undefined) {
  // Entries are never deleted, so one that cannot be found is left out.
  const all = await Promise.all(
    (person?.placements ?? []).map(async (placement) => {
      const [inClass, year] = await Promise.all([
        store.entry('class', placement.classId),
        store.entry('year', placement.yearId),
      ]);
      return inClass && year
        ? [{ ...placement, className: inClass.name, yearName: year.name }]
        : [];
    }),
  );
  return all.flat();
}

async function summary(store: MeAppOptions['store'], person: Person | undefined): Promise<Me> {
  return meSchema.parse({
    name: person?.name ?? null,
    status: person?.status ?? 'none',
    roles: person?.roles ?? [],
    abilities: abilitiesOf(person),
    placements: await named(store, person),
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
    c.json(await summary(store, await store.get(c.get('userId'))), 200),
  );

  app.put('/api/me/name', countFailures, async (c) => {
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const { name } = setNameSchema.parse(body);
    const person = await store.setName(c.get('userId'), name, idempotencyKey);
    return c.json(await summary(store, person), 200);
  });

  return app;
}
