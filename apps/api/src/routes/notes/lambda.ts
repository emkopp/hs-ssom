// The Lambda function for the notes routes.
//
// API Gateway verifies the sign-in token before Lambda runs and puts its claims in the
// request context, which a client cannot write to. Only those claims decide who is
// calling. Headers, including Authorization, are never read for identity here.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
// Turns the event Lambda receives into a web request that Hono understands, and back.
import { handle } from '@hono/aws-lambda';
import { createNotesStore, type NotesStore } from '../../data/notes.ts';
import { createPeopleStore } from '../../data/people.ts';
import type { PeopleLookup } from '../../lib/access.ts';
import type { Authenticate } from '../../lib/app.ts';
import { identityFromClaims } from '../../lib/identity.ts';
import { createMetrics, type Metrics } from '../../lib/metrics.ts';
import { createNotesApp } from './app.ts';

const fromGateway: Authenticate = (c) =>
  identityFromClaims(c.env?.requestContext?.authorizer?.jwt?.claims);

export function createHandler(options: {
  store: NotesStore;
  people: PeopleLookup;
  metrics: Metrics;
}) {
  return handle(createNotesApp({ ...options, authenticate: fromGateway }));
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

// Made on the first request and reused while this Lambda instance lives, so later requests
// skip the setup. Nothing about one request or user is kept (III.2).
let configured: ReturnType<typeof createHandler> | undefined;

export const handler: ReturnType<typeof createHandler> = (event, context) => {
  if (!configured) {
    const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
    configured = createHandler({
      store: createNotesStore({ client, tableName: required('NOTES_TABLE_NAME') }),
      people: createPeopleStore({ client, tableName: required('PEOPLE_TABLE_NAME') }),
      metrics: createMetrics({ environment: required('ENVIRONMENT') }),
    });
  }
  return configured(event, context);
};
