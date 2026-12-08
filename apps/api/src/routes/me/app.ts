// The routes about the caller's own account (specs/004-roles-and-admin/contracts/api.md).
import { abilitiesOf, meSchema, type Me } from '@hs-ssom/shared';
import type { PeopleStore, Person } from '../../data/people.ts';
import { createApp, type AppOptions } from '../../lib/app.ts';

export type MeAppOptions = AppOptions & { store: Pick<PeopleStore, 'get'> };

function describe(person: Person | undefined): Me {
  return meSchema.parse({
    name: person?.name ?? null,
    status: person?.status ?? 'none',
    roles: person?.roles ?? [],
    abilities: abilitiesOf(person),
    placements: person?.placements ?? [],
  });
}

export function createMeApp(options: MeAppOptions) {
  const app = createApp(options);

  // The account comes from the verified token only, never from the request.
  app.get('/api/me', async (c) => c.json(describe(await options.store.get(c.get('userId'))), 200));

  return app;
}
