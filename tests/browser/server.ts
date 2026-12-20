// TESTS ONLY. Serves the built site on this computer with the site's real security headers,
// and answers the API: the real course service over a table and files held in memory, with
// made-up people. Nothing here reaches AWS.
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abilitiesOf } from '../../packages/shared/src/index.ts';
import { createCourseStore } from '../../apps/api/src/data/courses.ts';
import { createMemoryFileStore } from '../../apps/api/src/data/files.ts';
import { createMetrics } from '../../apps/api/src/lib/metrics.ts';
import { createCoursesApp } from '../../apps/api/src/routes/courses/app.ts';
import { CLASS, CLASS_NAME, PEOPLE, TABLE_ITEMS, YEAR, YEAR_NAME } from './data.ts';
import { createMemoryTable } from './memory-table.ts';
import { securityHeaders } from './security-headers.ts';

const SITE = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};

// Addresses that do not exist: ".example" is kept for this.
const AUTH_DOMAIN = 'https://sign-in.example';
const headers = securityHeaders({
  auth_origins: ['https://identity.example', AUTH_DOMAIN],
  files_origins: ['https://files.example'],
});
const config = {
  region: 'us-east-2',
  userPoolId: 'us-east-2_example',
  clientId: 'example-client',
  authDomain: AUTH_DOMAIN,
};

const table = createMemoryTable();
const memory = createMemoryFileStore();
let links = 0;
const files = {
  ...memory,
  // Each link to a picture is a new one, as from the storage service.
  pictureLink: async (key: string) => `${await memory.pictureLink(key)}&link=${(links += 1)}`,
};
function startAfresh() {
  table.clear();
  TABLE_ITEMS.forEach(table.put);
}
startAfresh();

/** The signed-in person. A test signs in by keeping the person's name as its token. */
const personOf = (authorization: string | undefined) =>
  PEOPLE.find(({ token }) => authorization === `Bearer ${token}`)?.person;

const quiet = () => undefined;
const courses = createCoursesApp({
  authenticate: (c) => {
    const person = personOf(c.req.header('authorization'));
    return person ? { userId: person.userId } : null;
  },
  store: createCourseStore({ client: table.client, tableName: 'courses', files }),
  people: {
    get: async (userId) => PEOPLE.find(({ person }) => person.userId === userId)?.person,
    session: async () => undefined,
    entries: async (kind) =>
      kind === 'class'
        ? [{ id: CLASS, name: CLASS_NAME, retired: false }]
        : [{ id: YEAR, name: YEAR_NAME, order: 1, retired: false }],
  },
  metrics: createMetrics({ environment: 'test', write: quiet }),
});

const app = new Hono();

app.post('/test/reset', (c) => {
  startAfresh();
  return c.body(null, 204);
});

app.get('/api/me', (c) => {
  const person = personOf(c.req.header('authorization'));
  if (!person) return c.json({ message: 'Unauthorized' }, 401);
  return c.json({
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
app.all('/api/courses', (c) => courses.fetch(c.req.raw));
app.all('/api/courses/*', (c) => courses.fetch(c.req.raw));
app.all('/api/*', (c) => c.json({ message: 'Not Found' }, 404));

// Instead of any configuration that was on this computer when the site was built.
app.get('/config.json', (c) => c.json(config, 200, headers));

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
