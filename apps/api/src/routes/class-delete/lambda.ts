// The Lambda function that deletes classes and year levels. As for the others, only the claims
// that API Gateway verified decide who is calling.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { handle } from '@hono/aws-lambda';
import { createDeleteStore } from '../../data/class-delete.ts';
import { createS3FileStore } from '../../data/files.ts';
import { createPeopleStore } from '../../data/people.ts';
import type { Authenticate } from '../../lib/app.ts';
import { identityFromClaims } from '../../lib/identity.ts';
import { createMetrics } from '../../lib/metrics.ts';
import { createClassDeleteApp, type ClassDeleteAppOptions } from './app.ts';

const fromGateway: Authenticate = (c) =>
  identityFromClaims(c.env?.requestContext?.authorizer?.jwt?.claims);

export function createHandler(
  options: Pick<ClassDeleteAppOptions, 'store' | 'people' | 'metrics'>,
) {
  return handle(createClassDeleteApp({ ...options, authenticate: fromGateway }));
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

let configured: ReturnType<typeof createHandler> | undefined;

export const handler: ReturnType<typeof createHandler> = (event, context) => {
  if (!configured) {
    const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
    const peopleTable = required('PEOPLE_TABLE_NAME');
    const people = createPeopleStore({ client, tableName: peopleTable });
    configured = createHandler({
      store: createDeleteStore({
        client,
        peopleTable,
        coursesTable: required('COURSES_TABLE_NAME'),
        people,
        files: createS3FileStore({
          client: new S3Client({}),
          bucket: required('FILES_BUCKET_NAME'),
        }),
      }),
      people,
      metrics: createMetrics({ environment: required('ENVIRONMENT') }),
    });
  }
  return configured(event, context);
};
