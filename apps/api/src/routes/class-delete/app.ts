// Deleting a class or year level for good (docs/specs/013-class-cleanup/contracts/api.md), and a
// built class (docs/specs/024-class-builder/contracts/api.md). It has a function of its own,
// because no other may both change classes and delete their files.
import {
  deleteEntryQuerySchema,
  deleteResultSchema,
  entryIdSchema,
  idempotencyKeySchema,
  materialSchema,
} from '@hs-ssom/shared';
import type { MiddlewareHandler } from 'hono';
import type { DeleteStore } from '../../data/class-delete.ts';
import { requireAbility, type PeopleLookup } from '../../lib/access.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { AppError } from '../../lib/errors.ts';
import type { Metrics } from '../../lib/metrics.ts';

export type ClassDeleteAppOptions = AppOptions & {
  store: DeleteStore;
  people: PeopleLookup;
  metrics: Metrics;
};

export function createClassDeleteApp(options: ClassDeleteAppOptions) {
  const { store, people, metrics } = options;
  const app = createApp(options);

  // The failure alarm counts server failures only, not refused requests.
  const countFailures: MiddlewareHandler<AppEnv> = async (c, next) => {
    await next();
    if (c.res.status >= 500) metrics.peopleOperationFailure();
  };
  const administrator = requireAbility(people, 'admin.change');

  for (const [list, kind] of [
    ['classes', 'class'],
    ['years', 'year'],
    ['offerings', 'offering'],
  ] as const) {
    app.get(`/api/admin/${list}/:id/material`, countFailures, administrator, async (c) => {
      const id = entryIdSchema.parse(c.req.param('id'));
      return c.json(materialSchema.parse(await store.material(kind, id)), 200);
    });

    app.delete(`/api/admin/${list}/:id`, countFailures, administrator, async (c) => {
      const id = entryIdSchema.parse(c.req.param('id'));
      const { state } = deleteEntryQuerySchema.parse(c.req.query());
      const requestKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
      const log = (outcome: string) =>
        c.get('logger').info('entry.delete', { operation: kind, entryId: id, outcome });
      try {
        const done = await store.remove({ kind, id, state, actorId: c.get('userId'), requestKey });
        log(done ? 'deleted' : 'not_finished');
        return c.json(deleteResultSchema.parse({ done }), 200);
      } catch (error) {
        log(error instanceof AppError ? error.code : 'failed');
        throw error;
      }
    });
  }

  return app;
}
