// The Lambda function for the course routes. As for the others, only the claims that API
// Gateway verified decide who is calling.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { handle } from '@hono/aws-lambda';
import { createCourseStore } from '../../data/courses.ts';
import { createS3FileStore } from '../../data/files.ts';
import { createOfferingStore } from '../../data/offerings.ts';
import { createPeopleStore } from '../../data/people.ts';
import type { Authenticate } from '../../lib/app.ts';
import { identityFromClaims } from '../../lib/identity.ts';
import { createMetrics } from '../../lib/metrics.ts';
import { createCoursesApp, type CoursesAppOptions } from './app.ts';

const fromGateway: Authenticate = (c) =>
  identityFromClaims(c.env?.requestContext?.authorizer?.jwt?.claims);

export function createHandler(
  options: Pick<CoursesAppOptions, 'store' | 'people' | 'offerings' | 'metrics'>,
) {
  return handle(createCoursesApp({ ...options, authenticate: fromGateway }));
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
    configured = createHandler({
      store: createCourseStore({
        client,
        tableName: required('COURSES_TABLE_NAME'),
        files: createS3FileStore({
          client: new S3Client({}),
          bucket: required('FILES_BUCKET_NAME'),
        }),
      }),
      people: createPeopleStore({ client, tableName: required('PEOPLE_TABLE_NAME') }),
      offerings: createOfferingStore({ client, tableName: required('PEOPLE_TABLE_NAME') }),
      metrics: createMetrics({ environment: required('ENVIRONMENT') }),
    });
  }
  return configured(event, context);
};
