// TESTS ONLY. Serves the built site on this computer with the site's real security headers,
// and answers the API: the real course and class services over a table and files held in
// memory, with made-up people. Nothing here reaches AWS.
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  abilitiesOf,
  environmentSchema,
  signUpSchema,
  type Environment,
  type SignUp,
} from '../../packages/shared/src/index.ts';
import { createDeleteStore } from '../../apps/api/src/data/class-delete.ts';
import { createCourseStore } from '../../apps/api/src/data/courses.ts';
import { createMemoryFileStore } from '../../apps/api/src/data/files.ts';
import { createOfferingStore } from '../../apps/api/src/data/offerings.ts';
import { createPeopleStore } from '../../apps/api/src/data/people.ts';
import {
  createMemoryPictureFiles,
  createPictureStore,
} from '../../apps/api/src/data/person-pictures.ts';
import { createLinkStore } from '../../apps/api/src/data/profile-links.ts';
import type { Authenticate } from '../../apps/api/src/lib/app.ts';
import { createMetrics } from '../../apps/api/src/lib/metrics.ts';
import { createAdminApp } from '../../apps/api/src/routes/admin/app.ts';
import { createClassDeleteApp } from '../../apps/api/src/routes/class-delete/app.ts';
import { createCoursesApp } from '../../apps/api/src/routes/courses/app.ts';
import { createMeApp } from '../../apps/api/src/routes/me/app.ts';
import { CLASS_NAME, OLD_CLASS, PEOPLE, TABLE_ITEMS, YEAR, YEAR_NAME } from './data.ts';
import { createMemoryTable } from './memory-table.ts';
import { securityHeaders } from './security-headers.ts';

const SITE = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

// Addresses that do not exist: ".example" is kept for this.
const AUTH_DOMAIN = 'https://sign-in.example';
const headers = securityHeaders({
  auth_origins: ['https://identity.example', AUTH_DOMAIN],
  files_origins: ['https://files.example'],
  shared_origins: ['https://shared.example'],
});
const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: AUTH_DOMAIN,
};
/** Open, as on dev, until a test closes it, as production is. */
let signUp: SignUp = 'open';
/** Dev, until a test says production. */
let environment: Environment = 'dev';

const table = createMemoryTable();
const memory = createMemoryFileStore();
let links = 0;
const files = {
  ...memory,
  // Each link to a picture is a new one, as from the storage service.
  pictureLink: async (key: string) => `${await memory.pictureLink(key)}&link=${(links += 1)}`,
};
function startAfresh() {
  signUp = 'open';
  environment = 'dev';
  table.clear();
  TABLE_ITEMS.forEach(table.put);
  memory.put(`files/${OLD_CLASS}/${YEAR}/handout`, new Uint8Array(3));
}
startAfresh();

/** The signed-in person. A test signs in by keeping the person's name as its token. */
const personOf = (authorization: string | undefined) =>
  PEOPLE.find(({ token }) => authorization === `Bearer ${token}`)?.person;

const quiet = () => undefined;
const authenticate: Authenticate = (c) => {
  const person = personOf(c.req.header('authorization'));
  return person ? { userId: person.userId } : null;
};
const metrics = createMetrics({ environment: 'test', write: quiet });
// One table holds everything: no key is used for two things.
const { client } = table;
const people = createPeopleStore({ client, tableName: 'people' });
const shared = { authenticate, metrics };
const peopleTable = { client, tableName: 'people' };
const offerings = createOfferingStore(peopleTable);
const courses = createCoursesApp({
  ...shared,
  store: createCourseStore({ client, tableName: 'courses', files }),
  people,
  offerings,
});
const profileLinks = createLinkStore(peopleTable);
// Picture links lead to another address, as on the deployed site, so that its security rules
// are what decides. A test answers for that address. Each link is new, as a signed one is.
let signed = 0;
const pictures = createPictureStore({
  ...peopleTable,
  files: {
    ...createMemoryPictureFiles(files),
    link: async (userId) => {
      const [local = ''] = (await createMemoryPictureFiles(files).link(userId)).split('?');
      signed += 1;
      return `https://shared.example/${local.slice('/api/local-files/'.length)}?signed=${signed}`;
    },
  },
});
const profile = { links: profileLinks, pictures };
const admin = createAdminApp({ ...shared, ...profile, store: people, offerings });
// Only for links and the picture: "/api/me" and the completions are answered below.
const me = createMeApp({ ...shared, ...profile, store: people, offerings });
const classDelete = createClassDeleteApp({
  ...shared,
  store: createDeleteStore({
    client,
    peopleTable: 'people',
    coursesTable: 'courses',
    people,
    files,
    // Long enough to see that it runs, instead of 10 seconds.
    wait: () => sleep(500),
  }),
  people,
});

const app = new Hono();

app.post('/test/reset', (c) => {
  startAfresh();
  return c.body(null, 204);
});

app.post('/test/sign-up/:setting', (c) => {
  signUp = signUpSchema.parse(c.req.param('setting'));
  return c.body(null, 204);
});

app.post('/test/environment/:name', (c) => {
  environment = environmentSchema.parse(c.req.param('name'));
  return c.body(null, 204);
});

app.get('/api/me', async (c) => {
  const person = personOf(c.req.header('authorization'));
  if (!person) return c.json({ message: 'Unauthorized' }, 401);
  const saved = await people.get(person.userId);
  return c.json({
    ...(saved?.picture ? { picture: { url: await pictures.link(person.userId) } } : {}),
    name: 'Test Person',
    status: person.status,
    roles: person.roles,
    abilities: abilitiesOf(person),
    placements: person.placements.map((one) => ({
      ...one,
      className: CLASS_NAME,
      yearName: YEAR_NAME,
    })),
  });
});

app.get('/api/me/completions', async (c) => {
  const person = personOf(c.req.header('authorization'));
  if (!person) return c.json({ message: 'Unauthorized' }, 401);
  const completions = await people.completions(person.userId);
  return c.json({
    completions: completions.map(({ id, className, yearName, date, semester }) => ({
      id,
      className,
      yearName,
      date,
      ...(semester ? { semester } : {}),
    })),
  });
});

app.all('/api/me/links', (c) => me.fetch(c.req.raw));
app.all('/api/me/links/*', (c) => me.fetch(c.req.raw));
app.all('/api/me/picture', (c) => me.fetch(c.req.raw));

// Stands in for the storage service, as the local server does.
app.post('/api/local-files', async (c) => {
  const form = await c.req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return c.body(null, 400);
  files.put(String(form.get('key')), new Uint8Array(await file.arrayBuffer()));
  return c.body(null, 204);
});
app.get('/api/local-files/*', (c) => {
  const bytes = files.get(c.req.path.slice('/api/local-files/'.length));
  if (!bytes) return c.body(null, 404);
  const type = c.req.query('picture') ? 'image/jpeg' : 'application/octet-stream';
  return c.body(Uint8Array.from(bytes), 200, { 'content-type': type });
});
for (const list of ['classes', 'years', 'offerings']) {
  app.get(`/api/admin/${list}/:id/material`, (c) => classDelete.fetch(c.req.raw));
  app.delete(`/api/admin/${list}/:id`, (c) => classDelete.fetch(c.req.raw));
}
app.all('/api/admin/*', (c) => admin.fetch(c.req.raw));
app.all('/api/courses', (c) => courses.fetch(c.req.raw));
app.all('/api/courses/*', (c) => courses.fetch(c.req.raw));
app.all('/api/classes', (c) => courses.fetch(c.req.raw));
app.all('/api/classes/*', (c) => courses.fetch(c.req.raw));
app.all('/api/*', (c) => c.json({ message: 'Not Found' }, 404));

// Instead of any configuration that was on this computer when the site was built.
app.get('/config.json', (c) => c.json({ ...config, signUp, environment }, 200, headers));

app.get('*', async (c) => {
  const path = decodeURIComponent(new URL(c.req.url).pathname);
  // As infra/modules/web/path-rewrite.js: a path that is not a file is a page of the app.
  const file = join(SITE, extname(path) ? path : 'index.html');
  if (!file.startsWith(SITE + sep)) return c.body(null, 400);
  try {
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    return c.body(await readFile(file), 200, { ...headers, 'content-type': type });
  } catch {
    return c.body(null, 404, headers);
  }
});

serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 4173 });
