// The pre sign-up function: Cognito calls it before creating a user, and an error from it
// stops the sign-up (research.md R7). The "sign-up-errors" alarm counts function errors
// minus the refusal metric, so only expected refusals may count as refusals.
import type { PreSignUpTriggerEvent } from 'aws-lambda';
import { describe, expect, it, vi } from 'vitest';
import { createLogger, type Logger } from '../../src/lib/logger.ts';
import { createMetrics, type Metrics } from '../../src/lib/metrics.ts';

type Handler = (
  event: PreSignUpTriggerEvent,
  context: { awsRequestId: string },
) => Promise<PreSignUpTriggerEvent>;

interface PreSignUpModule {
  createPreSignUpHandler(options: {
    /** Receives the normalized email. */
    isApproved(email: string): Promise<boolean>;
    metrics: Metrics;
    loggerFor?: (correlationId: string) => Logger;
  }): Handler;
}

const EMAIL = 'Person.Name@Example.COM';
const NORMALIZED = 'person.name@example.com';

function signUp(
  email: string | undefined,
  triggerSource: PreSignUpTriggerEvent['triggerSource'] = 'PreSignUp_SignUp',
): PreSignUpTriggerEvent {
  return {
    version: '1',
    region: 'us-east-2',
    userPoolId: 'example-pool',
    userName: 'example-user',
    callerContext: { awsSdkVersion: '3', clientId: 'example-client' },
    triggerSource,
    request: { userAttributes: email === undefined ? {} : { email } },
    response: { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false },
  };
}

async function setup(isApproved: (email: string) => Promise<boolean>) {
  // A variable keeps the typecheck passing until T057 creates the module.
  const modulePath = '../../src/triggers/pre-signup/handler.ts';
  const { createPreSignUpHandler } = (await import(
    /* @vite-ignore */ modulePath
  )) as PreSignUpModule;

  const lines: string[] = [];
  const lookup = vi.fn(isApproved);
  const handler = createPreSignUpHandler({
    isApproved: lookup,
    metrics: createMetrics({ environment: 'test', write: (line) => lines.push(line) }),
    loggerFor: (correlationId) =>
      createLogger({
        functionName: 'pre-signup',
        correlationId,
        write: (line) => lines.push(line),
      }),
  });

  return {
    lookup,
    run: (event: PreSignUpTriggerEvent) => handler(event, { awsRequestId: 'request-1' }),
    output: () => lines.join(''),
    refusals: () => lines.filter((line) => line.includes('"SignUpDenied":1')).length,
  };
}

const failureOf = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('The sign-up was allowed.');
    },
    (error: unknown) => error as Error,
  );

/** Lambda logs a thrown error, so everything in it ends up in the logs. */
const everythingIn = (error: Error) =>
  [error.name, error.message, error.stack, String(error.cause ?? '')].join('\n').toLowerCase();

const approveOnly = (approved: string) => async (email: string) => email === approved;

describe('an approved email address', () => {
  it('lets the sign-up continue', async () => {
    const t = await setup(approveOnly(NORMALIZED));
    const event = signUp(NORMALIZED);
    expect(await t.run(event)).toEqual(signUp(NORMALIZED));
    expect(t.refusals()).toBe(0);
  });

  // The user must still prove control of the address (FR-003).
  it('does not confirm the account or mark the address verified', async () => {
    const t = await setup(approveOnly(NORMALIZED));
    const result = await t.run(signUp(NORMALIZED));
    expect(result.response).toEqual({
      autoConfirmUser: false,
      autoVerifyEmail: false,
      autoVerifyPhone: false,
    });
  });

  it('is matched without regard to letter case or surrounding spaces', async () => {
    const t = await setup(approveOnly(NORMALIZED));
    await t.run(signUp(`  ${EMAIL} `));
    expect(t.lookup).toHaveBeenCalledExactlyOnceWith(NORMALIZED);
  });
});

describe('an address that is not approved', () => {
  it.each(['PreSignUp_SignUp', 'PreSignUp_AdminCreateUser', 'PreSignUp_ExternalProvider'] as const)(
    'is refused for %s',
    async (source) => {
      const t = await setup(async () => false);
      const error = await failureOf(t.run(signUp(EMAIL, source)));
      // Cognito shows this message to the visitor.
      expect(error.message).toMatch(/sign-up could not be completed/i);
      expect(t.refusals()).toBe(1);
    },
  );

  it.each([undefined, '', '   '])('is refused when the address is %j', async (email) => {
    const t = await setup(async () => true);
    const error = await failureOf(t.run(signUp(email)));
    expect(error.message).toMatch(/sign-up could not be completed/i);
    expect(t.lookup).not.toHaveBeenCalled();
    expect(t.refusals()).toBe(1);
  });
});

describe('an unexpected error', () => {
  const lookupFails = async () => {
    throw new Error(`could not read the item for ${NORMALIZED} in table secret-table`);
  };

  it('stops the sign-up without counting as a refusal', async () => {
    const t = await setup(lookupFails);
    await failureOf(t.run(signUp(EMAIL)));
    expect(t.refusals()).toBe(0);
  });

  it('is logged, and tells the visitor nothing about the cause', async () => {
    const t = await setup(lookupFails);
    const error = await failureOf(t.run(signUp(EMAIL)));
    expect(error.message).not.toContain('secret-table');
    expect(t.output()).toContain('"level":"error"');
    expect(t.output()).not.toContain('secret-table');
  });
});

describe('privacy', () => {
  it.each([
    ['approved', async () => true],
    ['refused', async () => false],
    [
      'failed',
      async () => {
        throw new Error(`lookup failed for ${NORMALIZED}`);
      },
    ],
  ])('never logs the address when the sign-up is %s', async (_name, isApproved) => {
    const t = await setup(isApproved);
    const error = await t.run(signUp(EMAIL)).then(
      () => undefined,
      (caught: unknown) => caught as Error,
    );
    expect(t.output().toLowerCase()).not.toContain(NORMALIZED);
    if (error) expect(everythingIn(error)).not.toContain(NORMALIZED);
  });
});
