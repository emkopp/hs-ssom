// The function Cognito calls around sign-up. It has three jobs:
//
// - while sign-up is closed, before a new account is made ("pre sign-up"), it refuses
//   everyone but the owner's command and one permitted Amazon sign-in
//   (docs/specs/014-production/contracts/sign-up.md);
// - while it is open, before a password sign-up, it refuses an address that signs in with a
//   provider and has no password (docs/specs/006-amazon-sign-in/research.md R6);
// - after an address is verified ("post confirmation"), it writes the person's record
//   (docs/specs/004-roles-and-admin/research.md R2).
//
// Nothing here may log or repeat the address, the name, or an ID, and no event is logged.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { PostConfirmationTriggerEvent, PreSignUpTriggerEvent } from 'aws-lambda';
import { PROVE_ADDRESS, providerOf } from '../../data/accounts.ts';
import { createPeopleStore, type PeopleStore } from '../../data/people.ts';
import { createLogger, currentTraceId, type Logger } from '../../lib/logger.ts';

export interface PostConfirmationOptions {
  /** "SIGN_UP" as the function got it. Anything but "open" counts as closed (ADR 0029). */
  signUp: string | undefined;
  usePermit: PeopleStore['usePermit'];
  createIfAbsent: PeopleStore['createIfAbsent'];
  reservedBy: PeopleStore['reservedBy'];
  loggerFor?: (correlationId: string) => Logger;
}

type TriggerEvent = PostConfirmationTriggerEvent | PreSignUpTriggerEvent;

const FAILED = 'Your account could not be set up.';
/** The only words for a refusal while closed, whatever the reason. */
const CLOSED = 'Sign-up is not open yet.';
/** Cognito shows this on the sign-up page (contracts/api.md "Cognito triggers"). */
const RESERVED = 'This address signs in with Amazon. Choose Continue with Amazon.';

const defaultLogger = (correlationId: string) =>
  createLogger({ functionName: 'post-confirmation', correlationId, traceId: currentTraceId() });

export function createPostConfirmationHandler(options: PostConfirmationOptions) {
  const loggerFor = options.loggerFor ?? defaultLogger;

  /** Throws to refuse the sign-up, also when the answer cannot be found out. */
  async function beforeSignUp(event: PreSignUpTriggerEvent, logger: Logger) {
    let holder: string | undefined;
    try {
      const { email } = event.request.userAttributes;
      if (!email) throw new Error('The event lacks the address.');
      holder = await options.reservedBy(email);
    } catch (error) {
      logger.error('signup.check_failed', { error });
      // A new error, because Lambda logs what is thrown and the cause may hold the address.
      // eslint-disable-next-line preserve-caught-error -- on purpose, as explained above
      throw new Error(FAILED);
    }
    if (holder !== undefined) {
      logger.info('signin.refused', { outcome: 'reserved' });
      throw new Error(RESERVED);
    }
  }

  /** Throws unless this new account may be made while sign-up is closed. */
  async function whileClosed(event: PreSignUpTriggerEvent, logger: Logger) {
    // The owner's command, which needs the owner's own AWS sign-in.
    if (event.triggerSource === 'PreSignUp_AdminCreateUser') return;
    try {
      if (event.triggerSource === 'PreSignUp_ExternalProvider') {
        // Amazon's address is here, not in "email" (infra/modules/auth, attribute_mapping).
        const email = event.request.userAttributes['custom:provider_email'];
        if (email && (await options.usePermit(email))) return;
      }
    } catch {
      // Not knowing is a refusal too, and a fault for the owner to look into. The error is not
      // logged, not even its name: it may hold the address.
      logger.error('signup.refused', { reason: 'check_failed' });
      throw new Error(CLOSED);
    }
    logger.info('signup.refused', { reason: 'closed' });
    throw new Error(CLOSED);
  }

  async function afterConfirmation(event: PostConfirmationTriggerEvent, logger: Logger) {
    // The temporary account that only proves an address gets no record, and neither does a
    // provider sign-in: the API records both after its own checks.
    const { userAttributes, clientMetadata } = event.request;
    if (
      clientMetadata?.purpose === PROVE_ADDRESS ||
      userAttributes['cognito:user_status'] === 'EXTERNAL_PROVIDER' ||
      providerOf(event.userName)
    ) {
      return;
    }
    const { sub, email } = userAttributes;
    try {
      if (!sub || !email) throw new Error('The event lacks the account or its address.');
      const created = await options.createIfAbsent({ userId: sub, email });
      logger.info('person.recorded', { outcome: created ? 'created' : 'present' });
    } catch (error) {
      logger.error('person.record_failed', { error });
      // eslint-disable-next-line preserve-caught-error -- on purpose, as explained above
      throw new Error(FAILED);
    }
  }

  return async <Event extends TriggerEvent>(
    event: Event,
    context: { awsRequestId: string },
  ): Promise<Event> => {
    const received: TriggerEvent = event;
    if (options.signUp !== 'open' && received.triggerSource.startsWith('PreSignUp_')) {
      await whileClosed(received as PreSignUpTriggerEvent, loggerFor(context.awsRequestId));
      return event;
    }
    // While open, only a password sign-up is checked: not a provider's, nor one the owner makes.
    if (received.triggerSource === 'PreSignUp_SignUp') {
      await beforeSignUp(received, loggerFor(context.awsRequestId));
    }
    // Cognito also calls after a password reset, which creates no account.
    if (received.triggerSource === 'PostConfirmation_ConfirmSignUp') {
      await afterConfirmation(received, loggerFor(context.awsRequestId));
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
export const handler = (event: TriggerEvent, context: { awsRequestId: string }) => {
  if (!cached) {
    const store = createPeopleStore({
      client: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      tableName: requiredEnv('PEOPLE_TABLE_NAME'),
    });
    cached = createPostConfirmationHandler({
      // Not required: without it the function is closed, which is the safe answer.
      signUp: process.env.SIGN_UP,
      usePermit: store.usePermit,
      createIfAbsent: store.createIfAbsent,
      reservedBy: store.reservedBy,
    });
  }
  return cached(event, context);
};
