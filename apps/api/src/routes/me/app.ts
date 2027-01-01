// The routes about the caller's own account (docs/specs/004-roles-and-admin/contracts/api.md).
// Everyone signed in may use them, whatever their status. Those about signing in with a
// provider are in signin.ts.
import {
  abilitiesOf,
  completionsSchema,
  idempotencyKeySchema,
  LINK_NAMES,
  LINK_SERVICES,
  linkAddress,
  linksAnswerSchema,
  linkServiceSchema,
  meSchema,
  ownLinksSchema,
  PEOPLE_BODY_MAX_BYTES,
  PROFILE_PICTURE_BODY_MAX_BYTES,
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_MAX_SIDE,
  pictureSchema,
  savePictureSchema,
  saveLinksSchema,
  setLinksPrivateSchema,
  setNameSchema,
  storedPictureSize,
  type Me,
  type ProfileLinks,
  type SaveLinks,
} from '@hs-ssom/shared';
import type { Context, MiddlewareHandler } from 'hono';
import type { PeopleStore, Person } from '../../data/people.ts';
import type { PictureStore } from '../../data/person-pictures.ts';
import type { LinkStore } from '../../data/profile-links.ts';
import { accessOf, refuseDuringSession, viewedPerson, type Access } from '../../lib/access.ts';
import type { OfferingStore } from '../../data/offerings.ts';
import { createApp, type AppEnv, type AppOptions } from '../../lib/app.ts';
import { shown } from '../../lib/completions.ts';
import { readJson } from '../../lib/body.ts';
import { AppError } from '../../lib/errors.ts';
import type { Metrics } from '../../lib/metrics.ts';
import { describeSession } from '../../lib/session-view.ts';
import { addSigninRoutes, type SigninOptions } from './signin.ts';

export type MeAppOptions = AppOptions & {
  store: Pick<PeopleStore, 'get' | 'session' | 'setName' | 'entry' | 'completions'>;
  links: Pick<LinkStore, 'get' | 'save' | 'setPrivate' | 'removeOwn'>;
  pictures: Pick<PictureStore, 'link' | 'save' | 'removeOwn'>;
  /** Once the old courses have moved, placements say nothing. */
  offerings: Pick<OfferingStore, 'move'>;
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

/** The typed addresses as they are kept. A refused one is never repeated in the answer. */
function keptAddresses(typed: SaveLinks['links']): ProfileLinks {
  const kept: ProfileLinks = {};
  const refused: string[] = [];
  for (const service of LINK_SERVICES) {
    const text = typed[service]?.trim();
    if (!text) continue;
    const address = linkAddress(service, text);
    if (address) kept[service] = address;
    else refused.push(LINK_NAMES[service]);
  }
  if (refused.length > 0) {
    throw new AppError(
      400,
      'invalid_request',
      `These are not addresses of a page on the site: ${refused.join(', ')}.`,
    );
  }
  return kept;
}

/** The person's placements, or none once the old courses have moved (spec 024). */
async function placementsNow({ store, offerings }: MeAppOptions, person: Person | undefined) {
  // Read only for someone who has one, so most people cost no more than before.
  if (!person?.placements.length || (await offerings.move()) === 'moved') return [];
  return named(store, person);
}

const badPicture = () => new AppError(400, 'invalid_request', 'This picture cannot be used.');

async function summary(options: MeAppOptions, access: Access): Promise<Me> {
  const { store, pictures } = options;
  const { person, abilities, session } = access;
  const viewed = viewedPerson(access);
  return meSchema.parse({
    name: person?.name ?? null,
    status: person?.status ?? 'none',
    roles: person?.roles ?? [],
    abilities,
    placements: await placementsNow(options, person),
    ...(viewed?.picture === undefined
      ? {}
      : { picture: { url: await pictures.link(viewed.userId) } }),
    ...(session ? { session: await describeSession(store, session) } : {}),
  });
}

export function createMeApp(options: MeAppOptions) {
  const { store, links, pictures, metrics } = options;
  const app = createApp(options);

  // The failure alarm counts server failures only, not refused requests.
  const countFailures: MiddlewareHandler<AppEnv> = async (c, next) => {
    await next();
    if (c.res.status >= 500) metrics.peopleOperationFailure();
  };

  // The account comes from the verified token only, never from the request.
  app.get('/api/me', countFailures, async (c) =>
    c.json(await summary(options, await accessOf(store, c.get('userId'))), 200),
  );

  app.get('/api/me/completions', countFailures, async (c) => {
    const viewed = viewedPerson(await accessOf(store, c.get('userId')));
    const completions = viewed ? await store.completions(viewed.userId) : [];
    return c.json(completionsSchema.parse({ completions: completions.map(shown) }), 200);
  });

  app.put('/api/me/name', countFailures, async (c) => {
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = idempotencyKeySchema.parse(c.req.header('idempotency-key'));
    const { name } = setNameSchema.parse(body);
    refuseDuringSession(await accessOf(store, c.get('userId')));
    const person = await store.setName(c.get('userId'), name, idempotencyKey);
    return c.json(await summary(options, { person, abilities: abilitiesOf(person) }), 200);
  });

  /** The caller, for a change to what is theirs: refused in a support view, and unrecorded. */
  async function changer(c: Context<AppEnv>, { approved = false } = {}) {
    const access = await accessOf(store, c.get('userId'));
    refuseDuringSession(access);
    const { person } = access;
    if (!person || (approved && person.status !== 'approved')) {
      throw new AppError(403, 'forbidden', 'You do not have access to this.');
    }
    return person;
  }

  const keyOf = (c: Context<AppEnv>) => idempotencyKeySchema.parse(c.req.header('idempotency-key'));

  app.get('/api/me/links', countFailures, async (c) => {
    const access = await accessOf(store, c.get('userId'));
    const viewed = viewedPerson(access);
    const kept = viewed ? await links.get(viewed.userId) : undefined;
    if (!access.session) {
      // Someone without a record has none, as one who never saved any.
      return c.json(ownLinksSchema.parse(kept ?? { links: {}, private: true, version: 0 }), 200);
    }
    // In a view, nothing tells private links from none, nor what the person chose.
    const seen = kept && !kept.private ? kept.links : {};
    return c.json(linksAnswerSchema.parse({ links: seen }), 200);
  });

  app.put('/api/me/links', countFailures, async (c) => {
    const person = await changer(c, { approved: true });
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = keyOf(c);
    const sent = saveLinksSchema.parse(body);
    const change = { ...sent, links: keptAddresses(sent.links) };
    const kept = await links.save(person.userId, change, idempotencyKey);
    return c.json(ownLinksSchema.parse(kept), 200);
  });

  app.put('/api/me/links/private', countFailures, async (c) => {
    const person = await changer(c);
    const body = await readJson(c, PEOPLE_BODY_MAX_BYTES);
    const idempotencyKey = keyOf(c);
    const value = setLinksPrivateSchema.parse(body).private;
    const kept = await links.setPrivate(person.userId, value, idempotencyKey);
    return c.json(ownLinksSchema.parse(kept), 200);
  });

  app.delete('/api/me/links/:service', countFailures, async (c) => {
    const person = await changer(c);
    const service = linkServiceSchema.parse(c.req.param('service'));
    await links.removeOwn(person.userId, service, keyOf(c));
    return c.body(null, 204);
  });

  app.put('/api/me/picture', countFailures, async (c) => {
    // Whoever may not have a picture is refused before the body is used.
    const person = await changer(c, { approved: true });
    const body = await readJson(c, PROFILE_PICTURE_BODY_MAX_BYTES);
    const idempotencyKey = keyOf(c);
    const jpeg = Buffer.from(savePictureSchema.parse(body).jpeg, 'base64');
    const size = storedPictureSize(jpeg, {
      maxBytes: PROFILE_PICTURE_MAX_BYTES,
      maxSide: PROFILE_PICTURE_MAX_SIDE,
    });
    if (!size || size.width !== size.height) throw badPicture();
    await pictures.save({
      userId: person.userId,
      jpeg,
      idempotencyKey,
      onCleanupFailed: () => c.get('logger').error('picture.cleanup_failed'),
    });
    return c.json(pictureSchema.parse({ url: await pictures.link(person.userId) }), 200);
  });

  app.delete('/api/me/picture', countFailures, async (c) => {
    const person = await changer(c);
    await pictures.removeOwn(person.userId, keyOf(c));
    return c.body(null, 204);
  });

  if (options.signin) {
    addSigninRoutes(app, options.signin, {
      countFailures,
      refuseSession: async (userId) => refuseDuringSession(await accessOf(store, userId)),
      me: async (userId) => summary(options, await accessOf(store, userId)),
    });
  }

  return app;
}
