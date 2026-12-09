// The Lambda function for the caller's own account. As for notes, only the claims that
// API Gateway verified decide who is calling.
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { handle } from '@hono/aws-lambda';
import { createCognitoAccounts } from '../../data/accounts.ts';
import { createPeopleStore } from '../../data/people.ts';
import type { Authenticate } from '../../lib/app.ts';
import { identityFromClaims } from '../../lib/identity.ts';
import { createMetrics } from '../../lib/metrics.ts';
import { createMeApp, type MeAppOptions } from './app.ts';

const fromGateway: Authenticate = (c) =>
  identityFromClaims(c.env?.requestContext?.authorizer?.jwt?.claims);

export function createHandler(options: Pick<MeAppOptions, 'store' | 'metrics' | 'signin'>) {
  return handle(createMeApp({ ...options, authenticate: fromGateway }));
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

let configured: ReturnType<typeof createHandler> | undefined;

export const handler: ReturnType<typeof createHandler> = (event, context) => {
  if (!configured) {
    const store = createPeopleStore({
      client: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      tableName: required('PEOPLE_TABLE_NAME'),
    });
    configured = createHandler({
      store,
      signin: {
        store,
        accounts: createCognitoAccounts({
          client: new CognitoIdentityProviderClient({}),
          userPoolId: required('USER_POOL_ID'),
          clientId: required('CLIENT_ID'),
        }),
      },
      metrics: createMetrics({ environment: required('ENVIRONMENT') }),
    });
  }
  return configured(event, context);
};
