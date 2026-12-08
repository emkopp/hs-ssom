// The owner command for people (specs/004-roles-and-admin/research.md R3). Everything it
// touches is faked: these tests reach neither AWS nor a database.
import { describe, expect, it, vi } from 'vitest';
import type { Person } from '../../apps/api/src/data/people.ts';
import { parseCommand, runPeople, type Deps } from '../people.ts';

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

function setup(over: Partial<Deps> = {}) {
  const store = {
    createIfAbsent: vi.fn(async ({ userId }: { userId: string }) => userId !== 'has-record'),
    findByEmail: vi.fn(async (): Promise<Person | undefined> => person()),
    makeAdministrator: vi.fn(async () => true),
    listByStatus: vi.fn<(status: string) => Promise<Person[]>>(async () => []),
  };
  const lines: string[] = [];
  const deps: Deps = {
    env: { AWS_PROFILE: 'a-profile' },
    isTTY: true,
    openStore: vi.fn(() => store),
    confirmedAccounts: vi.fn(async () => [
      { userId: 'has-record', email: 'a@example.com' },
      { userId: 'without-record', email: 'b@example.com' },
    ]),
    log: (line) => lines.push(line),
    ...over,
  };
  return { deps, store, lines };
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
  ])('reads %j', (args, command) => {
    expect(parseCommand(args)).toEqual(command);
  });

  it.each([
    [[]],
    [['dev']],
    [['prod', 'import']],
    [['dev', 'import', 'a@b.co']],
    [['dev', 'make-admin']],
    [['dev', 'make-admin', 'not-an-address']],
    [['dev', 'show', 'a@b.co', 'extra']],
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
