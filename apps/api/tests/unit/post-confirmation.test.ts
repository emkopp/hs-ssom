// The function Cognito calls after an address is verified. It writes the person's record.
import type { PostConfirmationTriggerEvent } from 'aws-lambda';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleStore } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createPostConfirmationHandler } from '../../src/triggers/post-confirmation/handler.ts';

const event = (
  triggerSource: string,
  userAttributes: Record<string, string> = { sub: 'user-1', email: 'someone@example.com' },
) => ({ triggerSource, request: { userAttributes } }) as unknown as PostConfirmationTriggerEvent;

function setup(
  createIfAbsent = vi.fn(async () => true),
  reservedBy = vi.fn<PeopleStore['reservedBy']>(async () => undefined),
) {
  const lines: string[] = [];
  // As dev is. Closed sign-up is in the contract tests.
  const handler = createPostConfirmationHandler({
    signUp: 'open',
    createIfAbsent,
    reservedBy,
    usePermit: async () => false,
    loggerFor: (correlationId) =>
      createLogger({
        functionName: 'post-confirmation',
        correlationId,
        write: (line) => lines.push(line),
      }),
  });
  const run = (input: PostConfirmationTriggerEvent) =>
    handler(input, { awsRequestId: 'request-1' });
  return { run, createIfAbsent, reservedBy, lines };
}

describe('post confirmation', () => {
  it('records a confirmed sign-up and gives the event back', async () => {
    const t = setup();
    const input = event('PostConfirmation_ConfirmSignUp');
    expect(await t.run(input)).toBe(input);
    expect(t.createIfAbsent).toHaveBeenCalledWith({
      userId: 'user-1',
      email: 'someone@example.com',
    });
  });

  it('does nothing after a password reset', async () => {
    const t = setup();
    await t.run(event('PostConfirmation_ConfirmForgotPassword'));
    expect(t.createIfAbsent).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, string>]>([
    ['account ID', { email: 'someone@example.com' }],
    ['address', { sub: 'user-1' }],
  ])('fails, and writes nothing, without an %s', async (_name, attributes) => {
    const t = setup();
    await expect(t.run(event('PostConfirmation_ConfirmSignUp', attributes))).rejects.toThrow();
    expect(t.createIfAbsent).not.toHaveBeenCalled();
  });

  // Lambda logs what is thrown, and a database error can repeat the item.
  it('fails without repeating the address in the error or the logs', async () => {
    const t = setup(
      vi.fn(async () => {
        throw new Error('could not write someone@example.com');
      }),
    );
    const failure = await t.run(event('PostConfirmation_ConfirmSignUp')).catch((error) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(`${(failure as Error).message}${(failure as Error).cause ?? ''}`).not.toContain('@');
    expect(t.lines.join('')).not.toContain('someone@example.com');
  });
});

describe('a confirmation that must write nothing', () => {
  const confirmed = (extra: Record<string, unknown>) =>
    ({
      ...event('PostConfirmation_ConfirmSignUp'),
      ...extra,
    }) as PostConfirmationTriggerEvent;

  it('is the temporary one that proves an address', async () => {
    const t = setup();
    await t.run(
      confirmed({
        request: {
          userAttributes: { sub: 'user-1', email: 'someone@example.com' },
          clientMetadata: { purpose: 'prove-address' },
        },
      }),
    );
    expect(t.createIfAbsent).not.toHaveBeenCalled();
  });

  it.each([
    ['its username', { userName: 'loginwithamazon_amzn1.account.a' }],
    [
      'its status',
      {
        request: {
          userAttributes: { sub: 'user-1', 'cognito:user_status': 'EXTERNAL_PROVIDER' },
        },
      },
    ],
  ])('is of a provider sign-in, known by %s', async (_how, extra) => {
    const t = setup();
    await t.run(confirmed(extra));
    expect(t.createIfAbsent).not.toHaveBeenCalled();
  });
});

describe('pre sign-up', () => {
  const signUp = (triggerSource: string) => event(triggerSource, { email: 'someone@example.com' });

  it('allows a password sign-up with an address that is free', async () => {
    const t = setup();
    const input = signUp('PreSignUp_SignUp');
    expect(await t.run(input)).toBe(input);
    expect(t.reservedBy).toHaveBeenCalledWith('someone@example.com');
    expect(t.createIfAbsent).not.toHaveBeenCalled();
  });

  // Takeover: a password sign-up over an address that signs in with Amazon.
  it('refuses a password sign-up with a reserved address, and says what to do', async () => {
    const t = setup(
      undefined,
      vi.fn(async () => 'user-9'),
    );
    await expect(t.run(signUp('PreSignUp_SignUp'))).rejects.toThrow(
      'This address signs in with Amazon. Choose Continue with Amazon.',
    );
    expect(t.lines.join('')).toContain('signin.refused');
    expect(t.lines.join('')).not.toContain('someone@example.com');
  });

  it('refuses when the reservation cannot be read', async () => {
    const t = setup(
      undefined,
      vi.fn(async () => {
        throw new Error('could not read someone@example.com');
      }),
    );
    const failure = await t.run(signUp('PreSignUp_SignUp')).catch((error) => error);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).not.toContain('@');
    expect(t.lines.join('')).not.toContain('someone@example.com');
  });

  it('refuses a password sign-up with no address', async () => {
    await expect(setup().run(event('PreSignUp_SignUp', {}))).rejects.toThrow();
  });

  it.each(['PreSignUp_ExternalProvider', 'PreSignUp_AdminCreateUser'])(
    'does nothing for %s',
    async (source) => {
      const t = setup(
        undefined,
        vi.fn(async () => 'user-9'),
      );
      const input = signUp(source);
      expect(await t.run(input)).toBe(input);
      expect(t.reservedBy).not.toHaveBeenCalled();
      expect(t.createIfAbsent).not.toHaveBeenCalled();
    },
  );
});
