// The function Cognito calls after an address is verified. It writes the person's record.
import type { PostConfirmationTriggerEvent } from 'aws-lambda';
import { describe, expect, it, vi } from 'vitest';
import { createLogger } from '../../src/lib/logger.ts';
import { createPostConfirmationHandler } from '../../src/triggers/post-confirmation/handler.ts';

const event = (
  triggerSource: string,
  userAttributes: Record<string, string> = { sub: 'user-1', email: 'someone@example.com' },
) => ({ triggerSource, request: { userAttributes } }) as unknown as PostConfirmationTriggerEvent;

function setup(createIfAbsent = vi.fn(async () => true)) {
  const lines: string[] = [];
  const handler = createPostConfirmationHandler({
    createIfAbsent,
    loggerFor: (correlationId) =>
      createLogger({
        functionName: 'post-confirmation',
        correlationId,
        write: (line) => lines.push(line),
      }),
  });
  const run = (input: PostConfirmationTriggerEvent) =>
    handler(input, { awsRequestId: 'request-1' });
  return { run, createIfAbsent, lines };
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
