// Contract tests for the function Cognito calls, with sign-up open and closed
// (docs/specs/014-production/contracts/sign-up.md "The service"). The real people store runs over
// a stand-in table that knows only the permit; the integration tests prove the store itself
// against DynamoDB Local.
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetCommand, PutCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { createHash } from 'node:crypto';
import type { PostConfirmationTriggerEvent, PreSignUpTriggerEvent } from 'aws-lambda';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPeopleStore } from '../../src/data/people.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createPostConfirmationHandler } from '../../src/triggers/post-confirmation/handler.ts';

const REFUSED = 'Sign-up is not open yet.';
const EMAIL = 'ada.lovelace@example.com';
const NAME = 'Ada Lovelace';
const ID = 'loginwithamazon_amzn1.account.MADEUP';
const HASH = createHash('sha256').update(EMAIL).digest('hex');
const NOW = new Date('2027-01-15T12:00:00.000Z');

type Item = Record<string, unknown>;

/** A table that holds permits. "broken" makes calls fail, repeating what was asked. */
function fakeTable() {
  const items = new Map<string, Item>();
  const state = { broken: undefined as 'reading' | 'writing' | 'both' | undefined, reads: 0 };
  async function send(command: unknown): Promise<unknown> {
    const doing = command instanceof GetCommand ? 'reading' : 'writing';
    if (state.broken === doing || state.broken === 'both') {
      throw new Error(
        `The table failed on ${JSON.stringify((command as GetCommand).input)} for ${EMAIL}`,
      );
    }
    if (command instanceof GetCommand) {
      state.reads += 1;
      return { Item: items.get(String(command.input.Key?.pk)) };
    }
    if (command instanceof PutCommand) {
      const { Item, ConditionExpression, ExpressionAttributeValues: values } = command.input;
      const held = items.get(String(Item?.pk));
      const stale =
        !held ||
        held.usedAt !== undefined ||
        held.expiresAt !== values?.[':read'] ||
        Number(held.expiresAt) <= Number(values?.[':now']);
      if (ConditionExpression !== undefined && stale) {
        throw new ConditionalCheckFailedException({ message: 'Refused.', $metadata: {} });
      }
      items.set(String(Item?.pk), Item as Item);
      return {};
    }
    throw new Error('Unknown command.');
  }
  return { client: { send } as unknown as DynamoDBDocumentClient, items, state };
}

function world(signUp: string | undefined) {
  const table = fakeTable();
  let time = NOW;
  const store = createPeopleStore({ client: table.client, tableName: 'people', now: () => time });
  const createIfAbsent = vi.fn(async () => true);
  const reservedBy = vi.fn(async (): Promise<string | undefined> => undefined);
  const lines: string[] = [];
  const handler = createPostConfirmationHandler({
    signUp,
    createIfAbsent,
    reservedBy,
    usePermit: store.usePermit,
    loggerFor: (correlationId) =>
      createLogger({
        functionName: 'post-confirmation',
        correlationId,
        write: (line) => lines.push(line),
      }),
  });
  return {
    store,
    createIfAbsent,
    reservedBy,
    lines,
    table,
    wait: (minutes: number) => {
      time = new Date(NOW.getTime() + minutes * 60_000);
    },
    run: <Event extends PreSignUpTriggerEvent | PostConfirmationTriggerEvent>(event: Event) =>
      handler(event, { awsRequestId: 'request-1' }),
  };
}

const attributes: Record<string, Record<string, string>> = {
  PreSignUp_ExternalProvider: { 'custom:provider_email': EMAIL, name: NAME },
  PreSignUp_SignUp: { email: EMAIL, name: NAME },
  PreSignUp_AdminCreateUser: { email: EMAIL },
  PostConfirmation_ConfirmSignUp: { sub: 'user-1', email: EMAIL },
  PostConfirmation_ConfirmForgotPassword: { sub: 'user-1', email: EMAIL },
};

const event = (triggerSource: string, userAttributes = attributes[triggerSource]) =>
  ({
    triggerSource,
    // A provider's username only before a provider's account is made.
    userName: triggerSource === 'PreSignUp_ExternalProvider' ? ID : 'user-1',
    request: { userAttributes },
  }) as unknown as PreSignUpTriggerEvent | PostConfirmationTriggerEvent;

/** The person's own details, which no line and no error may hold. */
const PRIVATE = [EMAIL, NAME, ID, HASH, 'Ada', 'amzn1'];

async function refusal(run: Promise<unknown>) {
  const error = await run.then(
    () => undefined,
    (caught: unknown) => caught as Error,
  );
  expect(error).toBeInstanceOf(Error);
  return error as Error;
}

/** The level each reason is logged at (contracts/sign-up.md "The service"). */
const LEVELS = { closed: 'info', check_failed: 'error' };

/** Refused with the fixed words and one line, neither of them about the person or the fault. */
async function expectRefused(
  t: ReturnType<typeof world>,
  run: Promise<unknown>,
  reason: keyof typeof LEVELS = 'closed',
) {
  const error = await refusal(run);
  expect(error.message).toBe(REFUSED);
  expect(error.cause).toBeUndefined();
  expect(t.lines).toHaveLength(1);
  // Every field is named, so that nothing of the error, not even its name, can slip in.
  expect(JSON.parse(t.lines[0]!)).toEqual({
    time: expect.any(String),
    level: LEVELS[reason],
    function: 'post-confirmation',
    correlationId: 'request-1',
    event: 'signup.refused',
    reason,
  });
  const said = `${t.lines.join('')}${error.message}${error.stack ?? ''}`;
  for (const value of [...PRIVATE, 'The table failed']) expect(said).not.toContain(value);
}

// A missing or unknown setting counts as closed (ADR 0029).
describe.each([
  ['closed', 'closed'],
  ['missing', undefined],
  ['empty', ''],
  ['unknown', 'invited'],
  ['misspelled', 'Open'],
])('with sign-up %s', (_name, signUp) => {
  describe('a new account from Amazon', () => {
    const attempt = () => event('PreSignUp_ExternalProvider');

    it('is refused without a permit', async () => {
      const t = world(signUp);
      await expectRefused(t, t.run(attempt()));
    });

    it('is let through once with a valid permit, which is then used', async () => {
      const t = world(signUp);
      await t.store.allowSignUp(EMAIL);
      const input = attempt();
      expect(await t.run(input)).toBe(input);
      expect(t.lines).toEqual([]);
      expect([...t.table.items.values()]).toEqual([
        expect.objectContaining({ usedAt: NOW.toISOString() }),
      ]);
      await expectRefused(t, t.run(attempt()));
    });

    it('is refused when the permit has expired but is still stored', async () => {
      const t = world(signUp);
      await t.store.allowSignUp(EMAIL);
      t.wait(15);
      await expectRefused(t, t.run(attempt()));
    });

    it.each(['reading', 'writing'] as const)(
      'is refused, as a failed check, when the table fails on %s the permit',
      async (doing) => {
        const t = world(signUp);
        await t.store.allowSignUp(EMAIL);
        t.table.state.broken = doing;
        await expectRefused(t, t.run(attempt()), 'check_failed');
      },
    );

    // Amazon's address arrives as "custom:provider_email". "email" is not it.
    it.each<[string, Record<string, string>]>([
      ['no address', { name: NAME }],
      ['an empty address', { 'custom:provider_email': '' }],
      ['the address only as "email"', { email: EMAIL }],
    ])('is refused with %s, even with a permit', async (_what, userAttributes) => {
      const t = world(signUp);
      await t.store.allowSignUp(EMAIL);
      await expectRefused(t, t.run(event('PreSignUp_ExternalProvider', userAttributes)));
    });
  });

  it('refuses a password sign-up, permit or not, without using the permit', async () => {
    const t = world(signUp);
    await t.store.allowSignUp(EMAIL);
    await expectRefused(t, t.run(event('PreSignUp_SignUp')));
    expect(t.table.state.reads).toBe(0);
    expect([...t.table.items.values()][0]).not.toHaveProperty('usedAt');
  });

  // The browser chooses a password sign-up's attributes, so it can send Amazon's too.
  it("refuses a password sign-up that names a permitted address as Amazon's", async () => {
    const t = world(signUp);
    await t.store.allowSignUp(EMAIL);
    await expectRefused(
      t,
      t.run(event('PreSignUp_SignUp', { email: EMAIL, 'custom:provider_email': EMAIL })),
    );
    expect([...t.table.items.values()][0]).not.toHaveProperty('usedAt');
  });

  it('refuses a password sign-up when the table fails', async () => {
    const t = world(signUp);
    t.table.state.broken = 'both';
    await expectRefused(t, t.run(event('PreSignUp_SignUp')));
  });

  it("lets the owner's command make an account", async () => {
    const t = world(signUp);
    const input = event('PreSignUp_AdminCreateUser');
    expect(await t.run(input)).toBe(input);
    expect(t.lines).toEqual([]);
    expect(t.table.state.reads).toBe(0);
  });

  it('records a confirmed address as before, and nothing after a password reset', async () => {
    const t = world(signUp);
    await t.run(event('PostConfirmation_ConfirmForgotPassword'));
    expect(t.createIfAbsent).not.toHaveBeenCalled();
    await t.run(event('PostConfirmation_ConfirmSignUp'));
    expect(t.createIfAbsent).toHaveBeenCalledWith({ userId: 'user-1', email: EMAIL });
  });
});

describe('with sign-up open', () => {
  it.each(Object.keys(attributes))('lets %s through and reads no permit', async (source) => {
    const t = world('open');
    const input = event(source);
    expect(await t.run(input)).toBe(input);
    expect(t.table.state.reads).toBe(0);
    expect(t.lines.join('')).not.toContain('signup.refused');
  });

  it('does not use a permit that happens to be there', async () => {
    const t = world('open');
    await t.store.allowSignUp(EMAIL);
    await t.run(event('PreSignUp_ExternalProvider'));
    expect([...t.table.items.values()][0]).not.toHaveProperty('usedAt');
  });

  it('still refuses a password sign-up with a reserved address', async () => {
    const t = world('open');
    t.reservedBy.mockResolvedValue('user-9');
    const error = await refusal(t.run(event('PreSignUp_SignUp')));
    expect(error.message).toContain('Continue with Amazon');
  });
});

// The deployed function reads its setting from "SIGN_UP". These attempts need no table.
describe('the deployed function', () => {
  const load = async (signUp: string | undefined) => {
    vi.resetModules();
    vi.stubEnv('PEOPLE_TABLE_NAME', 'people');
    vi.stubEnv('SIGN_UP', signUp);
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const { handler } = await import('../../src/triggers/post-confirmation/handler.ts');
    return (source: string) => handler(event(source), { awsRequestId: 'request-1' });
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([['closed'], [undefined], ['invited']])('is closed when SIGN_UP is %s', async (value) => {
    const run = await load(value);
    await expect(run('PreSignUp_SignUp')).rejects.toThrow(REFUSED);
  });

  it('is open when SIGN_UP is "open"', async () => {
    const run = await load('open');
    await expect(run('PreSignUp_ExternalProvider')).resolves.toBeDefined();
  });
});
