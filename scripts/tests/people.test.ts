// The owner command for people (docs/specs/004-roles-and-admin/research.md R3). Everything it
// touches is faked: these tests reach neither AWS nor a database.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { Traces } from '../../apps/api/src/data/person-delete.ts';
import type { Person } from '../../apps/api/src/data/people.ts';
import { findBucket } from '../owner.ts';
import { createOwnerAccounts, parseCommand, runPeople, type Deps } from '../people.ts';
import { amazonAccount, connectedTo, fakeAccounts, passwordAccount } from './fake-accounts.ts';

const person = (over: Partial<Person> = {}): Person => ({
  userId: 'user-1',
  email: 'someone@example.com',
  status: 'approved',
  roles: ['guest'],
  placements: [],
  createdAt: '2026-12-08T12:00:00.000Z',
  version: 1,
  ...over,
});

type FoundAccount = NonNullable<
  Awaited<ReturnType<Awaited<ReturnType<Deps['ownerAccounts']>>['find']>>
>;
const account = (over: Partial<FoundAccount> = {}): FoundAccount => ({
  userId: 'user-1',
  passwordWorks: true,
  verified: true,
  ...over,
});

const NOTHING: Traces = {
  records: 0,
  history: 0,
  completions: 0,
  pictures: 0,
  profileLinks: 0,
  classes: 0,
  views: 0,
  requests: 0,
  notes: 0,
  reservations: 0,
  permits: 0,
  links: 0,
  listed: 0,
};

function setup(over: Partial<Deps> = {}) {
  const store = {
    createIfAbsent: vi.fn(async ({ userId }: { userId: string }) => userId !== 'has-record'),
    get: vi.fn<(userId: string) => Promise<Person | undefined>>(async () => undefined),
    findByEmail: vi.fn(async (): Promise<Person | undefined> => person()),
    makeAdministrator: vi.fn(async () => true),
    listByStatus: vi.fn<(status: string) => Promise<Person[]>>(async () => []),
    allByEmail: vi.fn(async (): Promise<Person[]> => [person()]),
    retire: vi.fn(async () => true),
    allowSignUp: vi.fn(async () => undefined),
    permitValid: vi.fn(async () => false),
  };
  const lines: string[] = [];
  const accounts = {
    find: vi.fn(async (): Promise<FoundAccount | undefined> => account()),
    create: vi.fn(async () => ({ userId: 'user-1' })),
    verify: vi.fn(async () => undefined),
    exists: vi.fn<(userId: string) => Promise<boolean>>(async () => false),
  };
  const pool = fakeAccounts([passwordAccount('user-1', 'someone@example.com')]);
  const deletion = {
    look: vi.fn<(userIds: string[], email: string) => Promise<Traces>>(async () => ({
      ...NOTHING,
    })),
    close: vi.fn<(userId: string) => Promise<void>>(async () => undefined),
    erase: vi.fn(async () => undefined),
  };
  const deps: Deps = {
    env: { AWS_PROFILE: 'a-profile' },
    isTTY: true,
    ask: vi.fn(async () => 'prod'),
    ownerAccounts: vi.fn(async () => accounts),
    openDeletion: vi.fn(async () => deletion),
    sleep: vi.fn(async () => undefined),
    personAccounts: vi.fn(async () => pool.accounts),
    openStore: vi.fn(() => store),
    confirmedAccounts: vi.fn(async () => [
      { userId: 'has-record', email: 'a@example.com' },
      { userId: 'without-record', email: 'b@example.com' },
    ]),
    log: (line) => lines.push(line),
    ...over,
  };
  return { deps, store, accounts, lines, pool, deletion };
}

describe('the command line', () => {
  it.each([
    [['dev', 'import'], { target: 'dev', action: 'import' }],
    [
      ['dev', 'make-admin', ' Some.One@Example.com '],
      { target: 'dev', action: 'make-admin', email: 'some.one@example.com' },
    ],
    [['dev', 'show', 'a@b.co'], { target: 'dev', action: 'show', email: 'a@b.co' }],
    [['local', 'make-admin'], { target: 'local', action: 'make-admin' }],
    [['prod', 'import'], { target: 'prod', action: 'import' }],
    [['dev', 'delete', ' A@B.co '], { target: 'dev', action: 'delete', email: 'a@b.co' }],
    [['prod', 'delete', 'a@b.co'], { target: 'prod', action: 'delete', email: 'a@b.co' }],
    [['dev', 'without-account'], { target: 'dev', action: 'without-account' }],
    [['prod', 'without-account'], { target: 'prod', action: 'without-account' }],
    [['prod', 'show', 'a@b.co'], { target: 'prod', action: 'show', email: 'a@b.co' }],
    [['prod', 'make-admin', 'a@b.co'], { target: 'prod', action: 'make-admin', email: 'a@b.co' }],
    [
      ['prod', 'create-owner', ' A@B.co '],
      { target: 'prod', action: 'create-owner', email: 'a@b.co' },
    ],
    [
      ['prod', 'allow-amazon', 'a@b.co'],
      { target: 'prod', action: 'allow-amazon', email: 'a@b.co' },
    ],
  ])('reads %j', (args, command) => {
    expect(parseCommand(args)).toEqual(command);
  });

  it.each([
    [[]],
    [['dev']],
    [['prod', 'import', 'a@b.co']],
    [['prod', 'create-owner']],
    [['prod', 'allow-amazon']],
    [['dev', 'create-owner', 'a@b.co']],
    [['dev', 'allow-amazon', 'a@b.co']],
    [['local', 'import']],
    [['dev', 'import', 'a@b.co']],
    [['dev', 'make-admin']],
    [['dev', 'make-admin', 'not-an-address']],
    [['dev', 'show', 'a@b.co', 'extra']],
    [['dev', 'delete']],
    [['local', 'delete', 'a@b.co']],
    [['local', 'without-account']],
    [['prod', 'without-account', 'a@b.co']],
    [['local', 'import']],
  ])('refuses %j', (args) => {
    expect(() => parseCommand(args)).toThrow(/Usage|email/);
  });
});

describe('safety', () => {
  it.each<[string, Partial<Deps>]>([
    ['in CI', { env: { AWS_PROFILE: 'p', CI: 'true' } }],
    ['in GitHub Actions', { env: { AWS_PROFILE: 'p', GITHUB_ACTIONS: 'true' } }],
    ['without a terminal', { isTTY: false }],
    ['without a profile', { env: {} }],
  ])('touches nothing %s', async (_name, over) => {
    const t = setup(over);
    await expect(runPeople(['dev', 'import'], t.deps)).rejects.toThrow();
    expect(t.deps.openStore).not.toHaveBeenCalled();
    expect(t.deps.confirmedAccounts).not.toHaveBeenCalled();
  });
});

describe('import', () => {
  it('adds confirmed accounts as approved guests, counting only the new ones', async () => {
    const t = setup();
    await runPeople(['dev', 'import'], t.deps);
    expect(t.deps.openStore).toHaveBeenCalledWith('dev');
    expect(t.store.createIfAbsent).toHaveBeenCalledWith({
      userId: 'without-record',
      email: 'b@example.com',
      status: 'approved',
      roles: ['guest'],
    });
    expect(t.lines).toEqual(['Added 1 of 2 confirmed accounts. The others had a record.']);
  });
});

describe('before the table exists', () => {
  it('says so in plain words', async () => {
    const t = setup();
    t.store.createIfAbsent.mockRejectedValue(
      Object.assign(new Error('Requested resource not found'), {
        name: 'ResourceNotFoundException',
      }),
    );
    await expect(runPeople(['dev', 'import'], t.deps)).rejects.toThrow(/after the release/);
  });
});

describe('make-admin', () => {
  it('makes the person an administrator, once', async () => {
    const t = setup();
    await runPeople(['dev', 'make-admin', 'someone@example.com'], t.deps);
    expect(t.store.makeAdministrator).toHaveBeenCalledWith('user-1', 'owner');
    t.store.makeAdministrator.mockResolvedValue(false);
    await runPeople(['dev', 'make-admin', 'someone@example.com'], t.deps);
    expect(t.lines.at(-1)).toBe('someone@example.com is already an administrator.');
  });

  it('says so when there is no record', async () => {
    const t = setup();
    t.store.findByEmail.mockResolvedValue(undefined);
    await expect(runPeople(['dev', 'make-admin', 'x@example.com'], t.deps)).rejects.toThrow(
      /import/,
    );
    expect(t.store.makeAdministrator).not.toHaveBeenCalled();
  });
});

describe('show', () => {
  it("prints the person's record", async () => {
    const t = setup();
    await runPeople(['dev', 'show', 'someone@example.com'], t.deps);
    expect(t.lines.join('\n')).toContain('approved');
    expect(t.lines.join('\n')).toContain('guest');
  });
});

describe('local', () => {
  it('makes the people the local server recorded administrators, with no AWS sign-in', async () => {
    const t = setup({ env: {}, isTTY: false });
    t.store.listByStatus.mockImplementation(async (status) =>
      status === 'new'
        ? [
            person({ userId: 'mine', email: 'mine@local.invalid', status: 'new', roles: [] }),
            person({ userId: 'from-a-test', email: 't@example.com', status: 'new', roles: [] }),
          ]
        : [],
    );
    await runPeople(['local', 'make-admin'], t.deps);
    expect(t.deps.openStore).toHaveBeenCalledWith('local');
    expect(t.store.makeAdministrator).toHaveBeenCalledTimes(1);
    expect(t.store.makeAdministrator).toHaveBeenCalledWith('mine', 'owner');
  });

  it('says what to do when nobody has signed in', async () => {
    const t = setup();
    await expect(runPeople(['local', 'make-admin'], t.deps)).rejects.toThrow(/sign in/i);
  });
});

// Production (docs/specs/014-production/contracts/commands.md). "a@b.co" is a made-up address.
const ADDRESS = 'a@b.co';
const CHANGES: [string, string[]][] = [
  ['create-owner', ['prod', 'create-owner', ADDRESS]],
  ['make-admin', ['prod', 'make-admin', ADDRESS]],
  ['allow-amazon', ['prod', 'allow-amazon', ADDRESS]],
  ['import', ['prod', 'import']],
  ['delete', ['prod', 'delete', ADDRESS]],
];
type Setup = ReturnType<typeof setup>;
const wrote = (t: Setup) =>
  [
    t.accounts.create,
    t.accounts.verify,
    t.store.createIfAbsent,
    t.store.makeAdministrator,
    t.store.retire,
    t.store.allowSignUp,
    t.deletion.close,
    t.deletion.erase,
  ].some((one) => one.mock.calls.length > 0) || t.pool.changes.length > 0;

describe.each(CHANGES)('prod %s changes production', (_name, args) => {
  it('asks for "prod" once, after saying what it will do', async () => {
    const t = setup();
    const events: string[] = [];
    t.deps.log = () => events.push('log');
    t.deps.ask = vi.fn(async (question) => {
      events.push('ask');
      expect(question).toContain('"prod"');
      return 'prod';
    });
    await runPeople(args, t.deps);
    expect(t.deps.ask).toHaveBeenCalledTimes(1);
    expect(events.indexOf('log')).toBeGreaterThanOrEqual(0);
    expect(events.indexOf('log')).toBeLessThan(events.indexOf('ask'));
  });

  it.each(['', 'yes', 'dev'])('writes nothing when "%s" is typed', async (typed) => {
    const t = setup({ ask: vi.fn(async () => typed) });
    t.accounts.find.mockResolvedValue(args[1] === 'create-owner' ? undefined : account());
    await expect(runPeople(args, t.deps)).rejects.toThrow(/Nothing was changed/);
    expect(wrote(t)).toBe(false);
  });

  it.each<[string, Partial<Deps>]>([
    ['in CI', { env: { AWS_PROFILE: 'p', CI: 'true' } }],
    ['without a keyboard', { isTTY: false }],
    ['without a profile', { env: {} }],
  ])('reaches nothing %s', async (_case, over) => {
    const t = setup(over);
    await expect(runPeople(args, t.deps)).rejects.toThrow();
    expect(t.deps.openStore).not.toHaveBeenCalled();
    expect(t.deps.ownerAccounts).not.toHaveBeenCalled();
    expect(t.deps.confirmedAccounts).not.toHaveBeenCalled();
    expect(t.deps.ask).not.toHaveBeenCalled();
  });
});

describe('prod import', () => {
  it('adds accounts as new, with no role, so that the site asks for a name', async () => {
    const t = setup();
    await runPeople(['prod', 'import'], t.deps);
    expect(t.deps.openStore).toHaveBeenCalledWith('prod');
    expect(t.deps.confirmedAccounts).toHaveBeenCalledWith('prod');
    expect(t.store.createIfAbsent).toHaveBeenCalledTimes(2);
    for (const [added] of t.store.createIfAbsent.mock.calls) {
      expect(added).toMatchObject({ status: 'new', roles: [] });
    }
  });
});

describe('prod show', () => {
  it('shows the record and whether a permit is valid, and asks nothing', async () => {
    const t = setup();
    await runPeople(['prod', 'show', ADDRESS], t.deps);
    expect(t.lines.join('\n')).toContain('approved');
    expect(t.lines.join('\n')).toMatch(/permit: none/i);
    t.store.permitValid.mockResolvedValue(true);
    await runPeople(['prod', 'show', ADDRESS], t.deps);
    expect(t.lines.join('\n')).toMatch(/permit: valid/i);
    expect(t.deps.ask).not.toHaveBeenCalled();
    expect(wrote(t)).toBe(false);
  });

  it('dev says nothing of permits', async () => {
    const t = setup();
    await runPeople(['dev', 'show', ADDRESS], t.deps);
    expect(t.lines.join('\n')).not.toMatch(/permit/i);
    expect(t.store.permitValid).not.toHaveBeenCalled();
  });
});

describe('prod create-owner', () => {
  /** A stand-in that remembers, so that a second run finds what the first one did. */
  function world(older: Person[] = []) {
    const t = setup();
    const state = {
      account: undefined as FoundAccount | undefined,
      records: new Map(older.map((one) => [one.userId, one])),
    };
    const failAt = { step: '' };
    const step = (name: string) => {
      if (failAt.step !== name) return;
      failAt.step = '';
      throw new Error(`stopped at ${name}`);
    };
    t.accounts.find.mockImplementation(async () => state.account);
    t.accounts.create.mockImplementation(async () => {
      step('account');
      state.account = account({ userId: 'new-account', passwordWorks: false });
      return { userId: 'new-account' };
    });
    t.store.allByEmail.mockImplementation(async () => [...state.records.values()]);
    t.store.retire.mockImplementation(async (...args: unknown[]) => {
      step('retire');
      const found = state.records.get(args[0] as string)!;
      if (found.status === 'suspended' && found.roles.length === 0) return false;
      state.records.set(found.userId, { ...found, status: 'suspended', roles: [] });
      return true;
    });
    t.store.createIfAbsent.mockImplementation(async (added: { userId: string }) => {
      step('record');
      if (state.records.has(added.userId)) return false;
      state.records.set(added.userId, person({ ...(added as Partial<Person>) }));
      return true;
    });
    return { ...t, state, failAt };
  }
  const older = () => [
    person({ userId: 'old-account', status: 'approved', roles: ['administrator'] }),
  ];
  const args = ['prod', 'create-owner', ADDRESS];

  it('makes the account, then a waiting record with no role', async () => {
    const t = world();
    await runPeople(args, t.deps);
    expect(t.accounts.create).toHaveBeenCalledExactlyOnceWith(ADDRESS);
    expect(t.store.createIfAbsent).toHaveBeenCalledWith({
      userId: 'new-account',
      email: ADDRESS,
      status: 'waiting',
      roles: [],
    });
    expect(t.store.makeAdministrator).not.toHaveBeenCalled();
  });

  it('run again, changes nothing', async () => {
    const t = world();
    await runPeople(args, t.deps);
    await runPeople(args, t.deps);
    expect(t.accounts.create).toHaveBeenCalledTimes(1);
    expect(t.accounts.verify).not.toHaveBeenCalled();
    expect(t.state.records.size).toBe(1);
  });

  it.each(['account', 'retire', 'record'])(
    'run again after a stop at "%s", does what is missing',
    async (name) => {
      const t = world(older());
      t.failAt.step = name;
      await expect(runPeople(args, t.deps)).rejects.toThrow(/stopped/);
      await runPeople(args, t.deps);
      expect(t.state.account?.userId).toBe('new-account');
      expect(t.state.records.get('old-account')).toMatchObject({ status: 'suspended', roles: [] });
      expect(t.state.records.get('new-account')).toMatchObject({ status: 'waiting', roles: [] });
      expect(t.state.records.size).toBe(2);
    },
  );

  it('leaves alone a record whose account is still there', async () => {
    const t = world(older());
    t.accounts.exists.mockResolvedValue(true);
    await runPeople(args, t.deps);
    expect(t.store.retire).not.toHaveBeenCalled();
  });

  it('marks the address of an account as verified when it is not', async () => {
    const t = setup();
    t.accounts.find.mockResolvedValue(account({ verified: false }));
    await runPeople(args, t.deps);
    expect(t.accounts.verify).toHaveBeenCalledExactlyOnceWith(ADDRESS);
    expect(t.accounts.create).not.toHaveBeenCalled();
  });
});

describe('prod allow-amazon', () => {
  const args = ['prod', 'allow-amazon', ADDRESS];

  it('writes a permit for a person with a record and a working password', async () => {
    const t = setup();
    await runPeople(args, t.deps);
    expect(t.store.allowSignUp).toHaveBeenCalledExactlyOnceWith(ADDRESS);
    expect(t.lines.join('\n')).toMatch(/15 minutes/);
  });

  it.each<[string, FoundAccount | undefined, Person[]]>([
    ['there is no account', undefined, [person()]],
    ['the password is still the emailed one', account({ passwordWorks: false }), [person()]],
    ['there is no record', account(), []],
    ["the record is another account's", account({ userId: 'other' }), [person()]],
  ])('refuses when %s, and asks nothing', async (_case, found, records) => {
    const t = setup();
    t.accounts.find.mockResolvedValue(found);
    t.store.allByEmail.mockResolvedValue(records);
    await expect(runPeople(args, t.deps)).rejects.toThrow(/Refused/);
    expect(t.deps.ask).not.toHaveBeenCalled();
    expect(t.store.allowSignUp).not.toHaveBeenCalled();
  });
});

describe("Cognito's account for the owner", () => {
  type Sent = { name: string; input: Record<string, unknown> };
  function cognito(answers: Record<string, unknown>) {
    const sent: Sent[] = [];
    const client = {
      async send(command: { constructor: { name: string }; input: object }) {
        const name = command.constructor.name.replace(/Command$/, '');
        sent.push({ name, input: command.input as Record<string, unknown> });
        const answer = answers[name];
        if (answer instanceof Error) throw answer;
        return answer ?? {};
      },
    };
    return { sent, accounts: createOwnerAccounts(client as never, 'pool') };
  }
  const attributes = [
    { Name: 'sub', Value: 'the-sub' },
    { Name: 'email_verified', Value: 'true' },
  ];

  it('is made with the address verified, and emails a temporary password', async () => {
    const t = cognito({ AdminCreateUser: { User: { Attributes: attributes } } });
    expect(await t.accounts.create(ADDRESS)).toEqual({ userId: 'the-sub' });
    expect(t.sent).toEqual([
      {
        name: 'AdminCreateUser',
        input: {
          UserPoolId: 'pool',
          Username: ADDRESS,
          UserAttributes: [
            { Name: 'email', Value: ADDRESS },
            { Name: 'email_verified', Value: 'true' },
          ],
          DesiredDeliveryMediums: ['EMAIL'],
        },
      },
    ]);
  });

  it.each([
    ['CONFIRMED', true, true],
    ['CONFIRMED', false, false],
    ['FORCE_CHANGE_PASSWORD', true, false],
    ['RESET_REQUIRED', true, false],
  ])('with the status %s, enabled %s, has a working password: %s', async (status, on, works) => {
    const t = cognito({
      AdminGetUser: { UserStatus: status, Enabled: on, UserAttributes: attributes },
    });
    expect(await t.accounts.find(ADDRESS)).toEqual({
      userId: 'the-sub',
      passwordWorks: works,
      verified: true,
    });
  });

  it('is nothing when there is none', async () => {
    const missing = Object.assign(new Error('x'), { name: 'UserNotFoundException' });
    expect(await cognito({ AdminGetUser: missing }).accounts.find(ADDRESS)).toBeUndefined();
  });

  it('is looked up by its ID, to tell whether it is gone', async () => {
    const gone = cognito({ ListUsers: { Users: [] } });
    expect(await gone.accounts.exists('abc-1')).toBe(false);
    expect(gone.sent[0]?.input).toMatchObject({ Filter: 'sub = "abc-1"' });
    expect(await cognito({ ListUsers: { Users: [{}] } }).accounts.exists('abc-1')).toBe(true);
  });
});

// Addresses are personal data: they are shown in the terminal and written to no file.
describe('files', () => {
  it('the command has no way to write one', () => {
    const source = readFileSync(new URL('../people.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/node:fs|writeFile|appendFile|createWriteStream/);
  });
});

// docs/specs/015-open-sign-up/contracts/deleting-a-person.md.
const HERS = 'ada@example.com';

/** A stand-in for the tables and the user pool, which remembers what was done to them. */
function deletionWorld(records: Person[], accounts: Parameters<typeof fakeAccounts>[0]) {
  const t = setup();
  const people = new Map(records.map((one) => [one.userId, one]));
  const pool = fakeAccounts(accounts);
  const done: string[] = [];
  t.deps.personAccounts = vi.fn(async () => pool.accounts);
  t.store.get.mockImplementation(async (userId) => people.get(userId));
  t.store.allByEmail.mockImplementation(async (...args: unknown[]) =>
    [...people.values()].filter((one) => one.email === args[0]),
  );
  t.store.listByStatus.mockImplementation(async (status) =>
    [...people.values()].filter((one) => one.status === status),
  );
  t.deletion.look.mockImplementation(async (userIds) => {
    const held = userIds.filter((id) => people.has(id)).length;
    return { ...NOTHING, records: held, history: held, notes: held };
  });
  t.deletion.close.mockImplementation(async (userId) => {
    done.push(`close ${userId}`);
    people.set(userId, { ...people.get(userId)!, status: 'suspended', roles: [] });
  });
  t.deletion.erase.mockImplementation((async (targets: { userId: string; record: boolean }[]) => {
    done.push(`erase ${targets.map((one) => one.userId).join(' ')}`);
    for (const { userId, record } of targets) if (record) people.delete(userId);
  }) as never);
  for (const change of ['disconnect', 'delete'] as const) {
    const real = pool.accounts[change].bind(pool.accounts);
    pool.accounts[change] = async (which: never) => {
      done.push(change);
      await real(which);
    };
  }
  return { ...t, people, pool, done };
}

const hers = (over: Partial<Person> = {}) =>
  person({ userId: 'hers', email: HERS, name: 'Ada', ...over });
const connected = () => passwordAccount('hers', HERS, { identities: connectedTo('amzn-hers') });

describe.each([
  ['dev', 'delete'],
  ['prod', 'prod'],
])('%s delete', (target, word) => {
  const args = [target, 'delete', HERS];

  it('shows everything, asks, and removes it in the order that can be run again', async () => {
    const t = deletionWorld([hers()], [connected()]);
    t.deps.ask = vi.fn(async (question) => {
      expect(question).toContain(`"${word}"`);
      expect(t.done).toEqual([]);
      return word;
    });
    await runPeople(args, t.deps);
    expect(t.done).toEqual(['close hers', 'disconnect', 'delete', 'erase hers']);
    expect(t.people.size).toBe(0);
    expect(t.pool.left()).toEqual([]);
    const said = t.lines.join('\n');
    expect(said).toContain(`Account: password and Amazon; ${HERS}`);
    expect(said).toContain('name: Ada; status: approved; roles: guest; classes: 0');
    expect(said).toContain('History entries: 1. Notes: 1.');
    expect(said).toContain('Removed: 1 sign-in account, 1 record, 1 history entry, 1 note.');
    expect(t.lines.at(-1)).toBe('Nothing is left.');
  });

  it('waits 15 seconds after closing, once, before anything is erased', async () => {
    const t = deletionWorld([hers()], [connected()]);
    t.deps.ask = vi.fn(async () => word);
    t.deps.sleep = vi.fn(async (milliseconds) => void t.done.push(`wait ${milliseconds}`));
    await runPeople(args, t.deps);
    expect(t.done).toEqual(['close hers', 'wait 15000', 'disconnect', 'delete', 'erase hers']);
  });

  it('counts a picture and profile links by themselves', async () => {
    const t = deletionWorld([hers()], [connected()]);
    t.deletion.look.mockImplementation(async (userIds) => {
      const held = userIds.filter((id) => t.people.has(id)).length;
      return { ...NOTHING, records: held, pictures: held, profileLinks: held };
    });
    t.deps.ask = vi.fn(async () => word);
    await runPeople(args, t.deps);
    const said = t.lines.join('\n');
    expect(said).toContain('Also: 1 picture, 1 set of profile links.');
    expect(said).toContain('1 record, 1 picture, 1 set of profile links.');
  });

  it('counts class memberships by themselves before asking, and as removed', async () => {
    const t = deletionWorld([hers()], [connected()]);
    // Closing the record already takes the person out, so the count is from before it.
    let closed = false;
    t.deletion.close.mockImplementation(async () => {
      closed = true;
    });
    t.deletion.look.mockImplementation(async (userIds) => {
      const held = userIds.filter((id) => t.people.has(id)).length;
      return { ...NOTHING, records: held, classes: closed ? 0 : held * 2 };
    });
    t.deps.ask = vi.fn(async () => word);
    await runPeople(args, t.deps);
    const said = t.lines.join('\n');
    expect(said).toContain('Also: 2 class memberships.');
    expect(said).toContain('1 record, 2 class memberships.');
  });

  it('counts completions by themselves before asking, and as removed', async () => {
    const t = deletionWorld([hers()], [connected()]);
    t.deletion.look.mockImplementation(async (userIds) => {
      const held = userIds.filter((id) => t.people.has(id)).length;
      return { ...NOTHING, records: held, history: held, completions: held * 2 };
    });
    t.deps.ask = vi.fn(async () => word);
    await runPeople(args, t.deps);
    const said = t.lines.join('\n');
    expect(said).toContain('Also: 2 completion entries');
    expect(said).toContain('1 history entry, 2 completion entries.');
  });

  it('asks about completions that are kept with no record and no account', async () => {
    const t = deletionWorld([], []);
    let left = 1;
    t.deletion.look.mockImplementation(async () => ({ ...NOTHING, completions: left }));
    t.deletion.erase.mockImplementation(async () => {
      left = 0;
    });
    t.deps.ask = vi.fn(async () => word);
    await runPeople(args, t.deps);
    expect(t.lines.join('\n')).toContain('Also: 1 completion entry.');
    expect(t.lines.at(-1)).toBe('Nothing is left.');
  });

  it.each(['', 'yes', 'no', word === 'prod' ? 'delete' : 'prod'])(
    'changes nothing when "%s" is typed',
    async (typed) => {
      const t = deletionWorld([hers()], [connected()]);
      t.deps.ask = vi.fn(async () => typed);
      await expect(runPeople(args, t.deps)).rejects.toThrow(/Nothing was changed/);
      expect(t.done).toEqual([]);
    },
  );

  it.each<[string, Partial<Deps>]>([
    ['in CI', { env: { AWS_PROFILE: 'p', CI: 'true' } }],
    ['without a terminal', { isTTY: false }],
  ])('reaches nothing %s', async (_case, over) => {
    const t = deletionWorld([hers()], [connected()]);
    await expect(runPeople(args, { ...t.deps, ...over })).rejects.toThrow();
    expect(t.deps.openStore).not.toHaveBeenCalled();
    expect(t.deps.personAccounts).not.toHaveBeenCalled();
    expect(t.done).toEqual([]);
  });

  it.each([
    ['administrator', 'approved'],
    ['support', 'approved'],
    ['administrator', 'suspended'],
  ] as const)('refuses someone who is %s and %s, and asks nothing', async (role, status) => {
    const t = deletionWorld([hers({ roles: [role], status })], [connected()]);
    await expect(runPeople(args, t.deps)).rejects.toThrow(
      `Refused: take the role ${role} away on the site first.`,
    );
    expect(t.deps.ask).not.toHaveBeenCalled();
    expect(t.done).toEqual([]);
  });

  it('says when there is nothing, and asks nothing', async () => {
    const t = deletionWorld([], []);
    await runPeople(args, t.deps);
    expect(t.lines).toEqual([`Nothing is kept about ${HERS}.`]);
    expect(t.deps.ask).not.toHaveBeenCalled();
  });
});

describe('delete', () => {
  const args = ['dev', 'delete', HERS];
  const agreed = (t: ReturnType<typeof deletionWorld>) => {
    t.deps.ask = vi.fn(async () => 'delete');
    return t;
  };

  it('names the account of someone else that shows the address, and leaves it', async () => {
    const t = agreed(
      deletionWorld(
        [hers(), person({ userId: 'other', email: 'grace@example.com' })],
        [
          passwordAccount('hers', HERS),
          passwordAccount('other', 'grace@example.com', { providerEmail: HERS }),
        ],
      ),
    );
    await runPeople(args, t.deps);
    expect(t.lines.join('\n')).toContain('Not touched: the account of grace@example.com');
    expect(t.pool.left()).toEqual(['other']);
    expect([...t.people.keys()]).toEqual(['other']);
  });

  it('takes an Amazon account, and one that was never finished', async () => {
    const t = agreed(
      deletionWorld(
        [hers()],
        [amazonAccount('hers', HERS), passwordAccount('new', HERS, { status: 'unconfirmed' })],
      ),
    );
    await runPeople(args, t.deps);
    expect(t.pool.left()).toEqual([]);
    expect(t.lines.join('\n')).toContain(`Account: unfinished; ${HERS}`);
    // First what only an account leads to, then, after the accounts, everything.
    expect(t.deletion.erase.mock.calls).toEqual([
      [[{ userId: 'new', record: false }], HERS],
      [
        [
          { userId: 'hers', record: true },
          { userId: 'new', record: false },
        ],
        HERS,
      ],
    ]);
    expect(t.done).toEqual(['close hers', 'erase new', 'delete', 'delete', 'erase hers new']);
    expect(t.lines.at(-1)).toBe('Nothing is left.');
  });

  it.each([
    [
      'an account with no record',
      [],
      passwordAccount('new', HERS, { status: 'unconfirmed' }),
      [{ userId: 'new', record: false }],
    ],
    [
      'an account whose record has another address',
      [person({ userId: 'moved', email: 'other@example.com' })],
      passwordAccount('moved', HERS),
      [{ userId: 'moved', record: true }],
    ],
  ])('erases what only %s leads to before it deletes it', async (_what, records, account, only) => {
    const t = agreed(deletionWorld(records, [account]));
    const remove = t.pool.accounts.delete;
    t.pool.accounts.delete = async () => {
      throw new Error('stopped');
    };
    await expect(runPeople(args, t.deps)).rejects.toThrow('stopped');
    expect(t.deletion.erase).toHaveBeenCalledExactlyOnceWith(only, HERS);
    expect(t.pool.left()).toEqual([account.username]);

    // A new run finds the account, and finishes.
    t.pool.accounts.delete = remove;
    await runPeople(args, t.deps);
    expect(t.pool.left()).toEqual([]);
    expect(t.people.size).toBe(0);
    expect(t.lines.at(-1)).toBe('Nothing is left.');
  });

  it('says what is left, and fails, when a record stays', async () => {
    const t = agreed(deletionWorld([hers()], [passwordAccount('hers', HERS)]));
    t.deletion.erase.mockResolvedValue(undefined);
    await expect(runPeople(args, t.deps)).rejects.toThrow(/Still there: 1 record, 1 history/);
    expect(t.lines.join('\n')).not.toContain('Nothing is left.');
  });

  it('says where profile links are that were saved while it ran', async () => {
    const t = agreed(deletionWorld([hers()], [passwordAccount('hers', HERS)]));
    t.deletion.look.mockImplementation(async (userIds) => ({
      ...NOTHING,
      records: userIds.filter((id) => t.people.has(id)).length,
      profileLinks: 1,
    }));
    await expect(runPeople(args, t.deps)).rejects.toThrow('Still there: 1 set of profile links');
    expect(t.lines.join('\n')).toMatch(/will not find them.*sort key LINKS under: PERSON#hers\./);
  });

  it('says nothing of the kind while the record is still there', async () => {
    const t = agreed(deletionWorld([hers()], [passwordAccount('hers', HERS)]));
    t.deletion.look.mockResolvedValue({ ...NOTHING, records: 1, profileLinks: 1 });
    t.deletion.erase.mockResolvedValue(undefined);
    await expect(runPeople(args, t.deps)).rejects.toThrow('Still there');
    expect(t.lines.join('\n')).not.toContain('will not find them');
  });

  it('reports an account that was made with the address meanwhile, and keeps it', async () => {
    const t = agreed(deletionWorld([hers()], [passwordAccount('hers', HERS)]));
    const erase = t.deletion.erase.getMockImplementation()!;
    t.deletion.erase.mockImplementation((async (...given: []) => {
      await erase(...given);
      t.pool.accounts.list = async () => [passwordAccount('later', HERS)];
      t.pool.accounts.get = async (name) =>
        name === 'later' ? passwordAccount('later', HERS) : undefined;
    }) as never);
    await expect(runPeople(args, t.deps)).rejects.toThrow(/Still there: 1 sign-in account/);
    expect(t.pool.changes).toEqual(['delete hers']);
  });

  it('is finished by running it again after the accounts are gone', async () => {
    const t = agreed(deletionWorld([hers({ status: 'suspended', roles: [] })], []));
    await runPeople(args, t.deps);
    expect(t.people.size).toBe(0);
    expect(t.lines.at(-1)).toBe('Nothing is left.');
  });
});

describe.each(['dev', 'prod'])('%s without-account', (target) => {
  const args = [target, 'without-account'];
  const gone = (over: Partial<Person> = {}) => hers({ userId: 'gone', ...over });
  /** A record whose account is gone, and someone else who now has the same address. */
  const world = (records: Person[] = [gone()]) =>
    deletionWorld(
      [...records, person({ userId: 'here', email: HERS, status: 'new', roles: [] })],
      [passwordAccount('here', HERS)],
    );
  const answering = (t: ReturnType<typeof world>, answer: string) => {
    t.deps.ask = vi.fn(async (question) => (question.includes('"prod"') ? 'prod' : answer));
    return t;
  };

  it('waits for each person, after closing and before erasing', async () => {
    const t = answering(world([gone(), gone({ userId: 'gone-2' })]), 'yes');
    t.deps.sleep = vi.fn(async (milliseconds) => void t.done.push(`wait ${milliseconds}`));
    await runPeople(args, t.deps);
    expect(t.done).toEqual([
      'close gone',
      'wait 15000',
      'erase gone',
      'close gone-2',
      'wait 15000',
      'erase gone-2',
    ]);
  });

  it('deletes by ID what is confirmed, and no account', async () => {
    const t = answering(world(), 'yes');
    await runPeople(args, t.deps);
    expect(t.done).toEqual(['close gone', 'erase gone']);
    expect(t.deletion.erase).toHaveBeenCalledWith([{ userId: 'gone', record: true }], HERS);
    expect([...t.people.keys()]).toEqual(['here']);
    expect(t.pool.changes).toEqual([]);
    expect(t.lines.at(-1)).toBe('Records with no account that are left: 0.');
    // Production is named once, before the question about each record.
    expect(t.deps.ask).toHaveBeenCalledTimes(target === 'prod' ? 2 : 1);
  });

  it.each(['', 'no', 'y', 'prod'])('keeps a record when "%s" is answered', async (answer) => {
    const t = answering(world(), answer);
    await runPeople(args, t.deps);
    expect(t.done).toEqual([]);
    expect(t.lines.at(-1)).toBe('Records with no account that are left: 1.');
  });

  it('shows staff, and does not delete them', async () => {
    const t = answering(world([gone({ roles: ['support'] })]), 'yes');
    await runPeople(args, t.deps);
    expect(t.lines.join('\n')).toContain('Take the role away on the site first.');
    expect(t.done).toEqual([]);
    expect(t.lines.at(-1)).toBe('Records with no account that are left: 1.');
  });

  it.each(['new', 'waiting', 'approved', 'declined', 'suspended'] as const)(
    'looks at records that are %s',
    async (status) => {
      const t = answering(world([gone({ status })]), 'yes');
      await runPeople(args, t.deps);
      expect(t.people.has('gone')).toBe(false);
    },
  );

  it('asks for an account by itself when the list does not have it', async () => {
    const t = answering(world([]), 'yes');
    t.pool.accounts.list = async () => [];
    await runPeople(args, t.deps);
    expect(t.lines).toEqual(['Every record has an account.']);
    expect(t.deps.ask).not.toHaveBeenCalled();
  });

  it('fails when a deletion leaves something', async () => {
    const t = answering(world(), 'yes');
    t.deletion.erase.mockResolvedValue(undefined);
    await expect(runPeople(args, t.deps)).rejects.toThrow(/did not finish/);
  });
});

describe('prod without-account, not confirmed', () => {
  it('changes nothing when production is not named', async () => {
    const t = deletionWorld([hers({ userId: 'gone' })], []);
    t.deps.ask = vi.fn(async () => 'yes');
    await expect(runPeople(['prod', 'without-account'], t.deps)).rejects.toThrow(
      /Nothing was changed/,
    );
    expect(t.done).toEqual([]);
  });
});

describe('finding a bucket', () => {
  const holding = (...names: string[]) => ({
    send: vi.fn(async () => ({ Buckets: names.map((Name) => ({ Name })) })),
  });

  it('gives the one whose name begins so, or nothing, and never chooses', async () => {
    const prefix = 'hs-ssom-prod-shared-';
    expect(await findBucket(holding(`${prefix}1`), prefix)).toBe(`${prefix}1`);
    expect(await findBucket(holding(), prefix)).toBeUndefined();
    await expect(findBucket(holding(`${prefix}1`, `${prefix}2`), prefix)).rejects.toThrow(
      /one bucket/,
    );
  });
});
