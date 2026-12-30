// The routes about the caller's own account (docs/specs/004-roles-and-admin/contracts/api.md).
// Everyone signed in may use them, whatever their status. Those about signing in with a
// provider are in signin.ts.
import {
  abilitiesOf,
  completionsSchema,
  idempotencyKeySchema,
  meSchema,
  PEOPLE_BODY_MAX_BYTES,
  setNameSchema,
  type Me,
} from '@hs-ssom/shared';
import type { MiddlewareHandler } from 'hono';
import type { PeopleStore, Person } from '../../data/people.ts';
import { accessOf, refuseDuringSession, type Access } from '../../lib/access.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { shown } from '../../lib/completions.ts';
import { readJson } from '../../lib/body.ts';
import type { Metrics } from '../../lib/metrics.ts';
import { describeSession } from '../../lib/session-view.ts';
import { addSigninRoutes, type SigninOptions } from './signin.ts';

export type MeAppOptions = AppOptions & {
  store: Pick<PeopleStore, 'get' | 'session' | 'setName' | 'entry' | 'completions'>;
  metrics: Metrics;
  /** Absent on the local server, which has no Cognito to ask. */
  signin?: SigninOptions;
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

async function summary(store: MeAppOptions['store'], access: Access): Promise<Me> {
  const { person, abilities, session } = access;
  return meSchema.parse({
    name: person?.name ?? null,
    status: person?.status ?? 'none',
    roles: person?.roles ?? [],
    abilities,
    placements: await named(store, person),
    ...(session ? { session: await describeSession(store, session) } : {}),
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
    c.json(await summary(store, await accessOf(store, c.get('userId'))), 200),
  );

  app.get('/api/me/completions', countFailures, async (c) => {
    const { person, session } = await accessOf(store, c.get('userId'));
    // In a role view "person" is the support person's own record with another role, so
    // nothing of theirs may be shown as the role's.
    const viewed = session && 'role' in session ? undefined : person;
    const completions = viewed ? await store.completions(viewed.userId) : [];
    return c.json(completionsSchema.parse({ completions: completions.map(shown) }), 200);
  });

  app.put('/api/me/name', countFailures, async (c) => {
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const { name } = setNameSchema.parse(body);
    refuseDuringSession(await accessOf(store, c.get('userId')));
    const person = await store.setName(c.get('userId'), name, idempotencyKey);
    return c.json(await summary(store, { person, abilities: abilitiesOf(person) }), 200);
  });

  if (options.signin) {
    addSigninRoutes(app, options.signin, {
      countFailures,
      refuseSession: async (userId) => refuseDuringSession(await accessOf(store, userId)),
      me: async (userId) => summary(store, await accessOf(store, userId)),
    });
  }

  return app;
}
