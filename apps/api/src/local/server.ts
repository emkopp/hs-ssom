// LOCAL ONLY. The notes API on Node, for development (constitution IX.5). "npm run dev"
// starts it. The build refuses to put anything in this folder into a Lambda bundle.
//
// Sign-in uses the dev environment's Cognito user pool (ADR 0008). The server takes its two
// public settings from environment variables, which "npm run dev" fills in from
// apps/web/public/config.json unless they are already set:
//   AUTH_ISSUER     https://cognito-idp.<region>.amazonaws.com/<user pool ID>
//   AUTH_CLIENT_ID  the web app's client ID
// Without them the server runs, but refuses every request. Nothing turns the check off.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
// Runs a Hono app on Node's own web server.
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { pathToFileURL } from 'node:url';
import { FILE_MAX_BYTES } from '@hs-ssom/shared';
import { createDeleteStore } from '../data/class-delete.ts';
import { createCourseStore } from '../data/courses.ts';
import { createMemoryFileStore } from '../data/files.ts';
import { createNotesStore } from '../data/notes.ts';
import { createOfferingStore } from '../data/offerings.ts';
import { createPeopleStore, type PeopleStore } from '../data/people.ts';
import { createMemoryPictureFiles, createPictureStore } from '../data/person-pictures.ts';
import { createLinkStore } from '../data/profile-links.ts';
import type { Authenticate } from '../lib/app.ts';
import { createMetrics } from '../lib/metrics.ts';
import { createAdminApp } from '../routes/admin/app.ts';
import { createClassDeleteApp } from '../routes/class-delete/app.ts';
import { createCoursesApp } from '../routes/courses/app.ts';
import { createMeApp } from '../routes/me/app.ts';
import { createNotesApp } from '../routes/notes/app.ts';
import { createLocalAuthenticate } from './auth.ts';

/** This computer only. vite.config.ts forwards /api to this address. */
export const LISTEN_ADDRESS = { hostname: '127.0.0.1', port: 3000 };

const DEFAULT_DATABASE = 'http://127.0.0.1:8000';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const COGNITO_ISSUER = /^https:\/\/cognito-idp\.[a-z0-9-]+\.amazonaws\.com\/[A-Za-z0-9-]+_\w+$/;

function authenticationFrom(env: Record<string, string | undefined>) {
  const { AUTH_ISSUER: issuer, AUTH_CLIENT_ID: clientId } = env;
  if (!issuer && !clientId) return undefined;
  if (!issuer || !clientId) throw new Error('Set both AUTH_ISSUER and AUTH_CLIENT_ID, or neither.');
  // The signing keys are fetched from this address, so whoever controls it controls
  // sign-in.
  if (!COGNITO_ISSUER.test(issuer)) {
    throw new Error('AUTH_ISSUER must be the address of a Cognito user pool.');
  }
  return createLocalAuthenticate({
    issuer,
    clientId,
    jwksUri: `${issuer}/.well-known/jwks.json`,
  });
}

/**
 * In AWS, Cognito calls a function that records a new person. Locally nothing does, so
 * the first request makes the record, with a made-up address.
 */
function recording(authenticate: Authenticate, people: PeopleStore): Authenticate {
  return async (c) => {
    const identity = await authenticate(c);
    if (identity) {
      await people.createIfAbsent({
        userId: identity.userId,
        email: `${identity.userId}@local.invalid`,
      });
    }
    return identity;
  };
}

export function createLocalApi(env: Record<string, string | undefined>) {
  const endpoint = env.DYNAMODB_ENDPOINT ?? DEFAULT_DATABASE;
  if (!LOCAL_HOSTS.has(new URL(endpoint).hostname)) {
    throw new Error('DYNAMODB_ENDPOINT: only a local database is allowed.');
  }
  const authenticate = authenticationFrom(env);

  const client = new DynamoDBClient({
    endpoint,
    region: 'us-east-2',
    // Made-up values: the local database accepts anything, and AWS would refuse them.
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  const database = DynamoDBDocumentClient.from(client);
  const people = createPeopleStore({ client: database, tableName: 'hs-ssom-local-people' });
  const metrics = createMetrics({ environment: 'local' });
  // With no authentication step, each app refuses everyone.
  const shared = authenticate ? { authenticate: recording(authenticate, people) } : {};
  const notes = createNotesApp({
    ...shared,
    store: createNotesStore({ client: database, tableName: 'hs-ssom-local-notes' }),
    people,
    metrics,
  });
  // Documents and pictures stay in memory here, and are gone when the server stops
  // (research R8).
  const files = createMemoryFileStore();
  const table = { client: database, tableName: 'hs-ssom-local-people' };
  const links = createLinkStore(table);
  const pictures = createPictureStore({ ...table, files: createMemoryPictureFiles(files) });
  const offerings = createOfferingStore(table);
  const me = createMeApp({ ...shared, store: people, links, pictures, offerings, metrics });
  const admin = createAdminApp({ ...shared, store: people, offerings, links, pictures, metrics });
  const courses = createCoursesApp({
    ...shared,
    store: createCourseStore({ client: database, tableName: 'hs-ssom-local-courses', files }),
    people,
    offerings,
    metrics,
  });
  const classDelete = createClassDeleteApp({
    ...shared,
    store: createDeleteStore({
      client: database,
      peopleTable: 'hs-ssom-local-people',
      coursesTable: 'hs-ssom-local-courses',
      people,
      files,
    }),
    people,
    metrics,
  });
  // In AWS, the gateway sends each path to its own function.
  const app = new Hono();
  app.all('/api/me', (c) => me.fetch(c.req.raw));
  app.all('/api/me/*', (c) => me.fetch(c.req.raw));
  for (const list of ['classes', 'years', 'offerings']) {
    app.get(`/api/admin/${list}/:id/material`, (c) => classDelete.fetch(c.req.raw));
    app.delete(`/api/admin/${list}/:id`, (c) => classDelete.fetch(c.req.raw));
  }
  app.all('/api/admin/*', (c) => admin.fetch(c.req.raw));
  app.all('/api/support/*', (c) => admin.fetch(c.req.raw));
  // Stands in for the storage service, which the browser talks to directly in AWS. It checks
  // nothing but the size: the course routes check who may add a file and what it is.
  app.post('/api/local-files', async (c) => {
    const form = await c.req.formData();
    const key = form.get('key');
    const file = form.get('file');
    if (
      typeof key !== 'string' ||
      !key.startsWith('pending/') ||
      !(file instanceof File) ||
      file.size === 0 ||
      file.size > FILE_MAX_BYTES
    ) {
      return c.body(null, 400);
    }
    files.put(key, new Uint8Array(await file.arrayBuffer()));
    return c.body(null, 204);
  });
  app.get('/api/local-files/*', (c) => {
    const bytes = files.get(c.req.path.slice('/api/local-files/'.length));
    if (!bytes) return c.body(null, 404);
    return c.body(Uint8Array.from(bytes), 200, {
      'content-type': c.req.query('picture') ? 'image/jpeg' : 'application/octet-stream',
      'content-disposition': c.req.query('disposition') ?? 'attachment',
    });
  });
  app.all('/api/courses', (c) => courses.fetch(c.req.raw));
  app.all('/api/courses/*', (c) => courses.fetch(c.req.raw));
  app.all('/api/classes', (c) => courses.fetch(c.req.raw));
  app.all('/api/classes/*', (c) => courses.fetch(c.req.raw));
  app.all('*', (c) => notes.fetch(c.req.raw));
  return { app, signInConfigured: authenticate !== undefined };
}

// Start only when run directly, not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { app, signInConfigured } = createLocalApi(process.env);
  serve({ fetch: app.fetch, ...LISTEN_ADDRESS }, () => {
    console.log(`API: http://${LISTEN_ADDRESS.hostname}:${LISTEN_ADDRESS.port}`);
    if (!signInConfigured) {
      console.log('API: sign-in is not set up, so every request is refused (see server.ts).');
    }
  });
}
