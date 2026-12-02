// The pre sign-up function. Cognito calls it before creating a user, and an error from it
// stops the sign-up (research.md R7).
//
// It must not set the "response" flags: the visitor still has to prove that they control
// the address (FR-003). Nothing here may log or repeat the address.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { PreSignUpTriggerEvent } from 'aws-lambda';
import { createApprovedEmailsStore, normalizeEmail } from '../../data/approved-emails.ts';
import { createLogger, currentTraceId, type Logger } from '../../lib/logger.ts';
import { createMetrics, type Metrics } from '../../lib/metrics.ts';

// Cognito shows this to the visitor, after "PreSignUp failed with error". A refusal and a
// fault look the same, so the message says nothing about the list.
const REFUSED = 'Sign-up could not be completed.';

export interface PreSignUpOptions {
  /** Receives the normalized email. */
  isApproved(email: string): Promise<boolean>;
  metrics: Metrics;
  loggerFor?: (correlationId: string) => Logger;
}

const defaultLogger = (correlationId: string) =>
  createLogger({ functionName: 'pre-signup', correlationId, traceId: currentTraceId() });

export function createPreSignUpHandler(options: PreSignUpOptions) {
  const loggerFor = options.loggerFor ?? defaultLogger;

  return async (
    event: PreSignUpTriggerEvent,
    context: { awsRequestId: string },
  ): Promise<PreSignUpTriggerEvent> => {
    const logger = loggerFor(context.awsRequestId);
    const email = normalizeEmail(event.request.userAttributes.email ?? '');

    let approved: boolean;
    try {
      approved = email !== '' && (await options.isApproved(email));
    } catch (error) {
      // Not counted as a refusal, so the "sign-up-errors" alarm sees it.
      logger.error('sign_up.check_failed', { error });
      // A new error, because Lambda logs what is thrown and the cause may hold the address.
      // eslint-disable-next-line preserve-caught-error -- on purpose, as explained above
      throw new Error(REFUSED);
    }

    if (!approved) {
      // Expected: the alarm subtracts these from the function's errors.
      options.metrics.signUpDenied();
      logger.info('sign_up.refused', { outcome: 'refused' });
      throw new Error(REFUSED);
    }

    logger.info('sign_up.allowed', { outcome: 'allowed' });
    return event;
  };
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} environment variable is required.`);
  return value;
}

let cached: ReturnType<typeof createPreSignUpHandler> | undefined;

/** The Lambda entry. Built on first use, so importing this file needs no environment. */
export const handler = (event: PreSignUpTriggerEvent, context: { awsRequestId: string }) => {
  if (!cached) {
    const store = createApprovedEmailsStore({
      client: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      tableName: requiredEnv('APPROVED_EMAILS_TABLE_NAME'),
    });
    cached = createPreSignUpHandler({
      isApproved: store.isApproved,
      metrics: createMetrics({ environment: requiredEnv('ENVIRONMENT') }),
    });
  }
  return cached(event, context);
};
