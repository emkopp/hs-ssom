// The Lambda function for the admin routes. As for notes, only the claims that API Gateway
// verified decide who is calling.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { handle } from '@hono/aws-lambda';
import { createOfferingStore } from '../../data/offerings.ts';
import { createPeopleStore } from '../../data/people.ts';
import { createPictureFiles, createPictureStore } from '../../data/person-pictures.ts';
import { createLinkStore } from '../../data/profile-links.ts';
import type { Authenticate } from '../../lib/app.ts';
import { identityFromClaims } from '../../lib/identity.ts';
import { createMetrics } from '../../lib/metrics.ts';
import { createAdminApp, type AdminAppOptions } from './app.ts';

const fromGateway: Authenticate = (c) =>
  identityFromClaims(c.env?.requestContext?.authorizer?.jwt?.claims);

export function createHandler(
  options: Pick<AdminAppOptions, 'store' | 'offerings' | 'links' | 'pictures' | 'metrics'>,
) {
  return handle(createAdminApp({ ...options, authenticate: fromGateway }));
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

let configured: ReturnType<typeof createHandler> | undefined;

export const handler: ReturnType<typeof createHandler> = (event, context) => {
  if (!configured) {
    const table = {
      client: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      tableName: required('PEOPLE_TABLE_NAME'),
    };
    const files = createPictureFiles(new S3Client({}), required('SHARED_BUCKET_NAME'));
    configured = createHandler({
      store: createPeopleStore(table),
      offerings: createOfferingStore(table),
      links: createLinkStore(table),
      pictures: createPictureStore({ ...table, files }),
      metrics: createMetrics({ environment: required('ENVIRONMENT') }),
    });
  }
  return configured(event, context);
};
