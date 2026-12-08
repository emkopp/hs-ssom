// The post confirmation function. Cognito calls it after someone verifies their address,
// and it writes their record (specs/004-roles-and-admin/research.md R2).
//
// Nothing here may log or repeat the address.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { PostConfirmationTriggerEvent } from 'aws-lambda';
import { createPeopleStore, type PeopleStore } from '../../data/people.ts';
import { createLogger, currentTraceId, type Logger } from '../../lib/logger.ts';

export interface PostConfirmationOptions {
  createIfAbsent: PeopleStore['createIfAbsent'];
  loggerFor?: (correlationId: string) => Logger;
}

const FAILED = 'Your account could not be set up.';

const defaultLogger = (correlationId: string) =>
  createLogger({ functionName: 'post-confirmation', correlationId, traceId: currentTraceId() });

export function createPostConfirmationHandler(options: PostConfirmationOptions) {
  const loggerFor = options.loggerFor ?? defaultLogger;

  return async (
    event: PostConfirmationTriggerEvent,
    context: { awsRequestId: string },
  ): Promise<PostConfirmationTriggerEvent> => {
    // Cognito also calls this after a password reset, which creates no account.
    if (event.triggerSource !== 'PostConfirmation_ConfirmSignUp') return event;

    const logger = loggerFor(context.awsRequestId);
    const { sub, email } = event.request.userAttributes;
    try {
      if (!sub || !email) throw new Error('The event lacks the account or its address.');
      const created = await options.createIfAbsent({ userId: sub, email });
      logger.info('person.recorded', { outcome: created ? 'created' : 'present' });
    } catch (error) {
      logger.error('person.record_failed', { error });
      // A new error, because Lambda logs what is thrown and the cause may hold the address.
      // eslint-disable-next-line preserve-caught-error -- on purpose, as explained above
      throw new Error(FAILED);
    }
    return event;
  };
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} environment variable is required.`);
  return value;
}

let cached: ReturnType<typeof createPostConfirmationHandler> | undefined;

/** The Lambda entry. Built on first use, so importing this file needs no environment. */
export const handler = (event: PostConfirmationTriggerEvent, context: { awsRequestId: string }) => {
  if (!cached) {
    const store = createPeopleStore({
      client: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      tableName: requiredEnv('PEOPLE_TABLE_NAME'),
    });
    cached = createPostConfirmationHandler({ createIfAbsent: store.createIfAbsent });
  }
  return cached(event, context);
};
