// The owner's approved-email command (contracts/operations.md "npm run emails"). The real
// command changes data in AWS, so agents never run it (constitution II.6). These tests
// give it a made-up table.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

interface Entry {
  email: string;
  addedAt: string;
}

interface Store {
  isApproved(email: string): Promise<boolean>;
  add(email: string): Promise<Entry>;
  remove(email: string): Promise<boolean>;
  list(): Promise<Entry[]>;
}

type Command =
  | { action: 'add' | 'remove'; environment: 'dev'; email: string }
  | { action: 'list'; environment: 'dev' };

interface EmailsModule {
  parseCommand(args: string[]): Command;
  runEmails(
    args: string[],
    deps: {
      env: Record<string, string | undefined>;
      isTTY: boolean;
      openStore(tableName: string): Store;
      log(line: string): void;
    },
  ): Promise<void>;
}

// A variable keeps the typecheck passing until T059 creates the script.
async function load(): Promise<EmailsModule> {
  const modulePath = '../emails.ts';
  return (await import(/* @vite-ignore */ modulePath)) as EmailsModule;
}

function fakes(
  options: {
    env?: Record<string, string | undefined>;
    isTTY?: boolean;
    entries?: Entry[];
    removed?: boolean;
  } = {},
) {
  const store = {
    isApproved: vi.fn(async () => false),
    add: vi.fn(async (email: string) => ({ email, addedAt: '2026-11-30T12:00:00.000Z' })),
    remove: vi.fn(async () => options.removed ?? true),
    list: vi.fn(async () => options.entries ?? []),
  };
  const openStore = vi.fn<(tableName: string) => Store>(() => store);
  const lines: string[] = [];
  return {
    store,
    openStore,
    output: () => lines.join('\n'),
    deps: {
      env: options.env ?? { AWS_PROFILE: 'example-profile' },
      isTTY: options.isTTY ?? true,
      openStore,
      log: (line: string) => void lines.push(line),
    },
  };
}

describe('command input', () => {
  it.each(['add', 'remove'] as const)('reads "%s dev <address>"', async (action) => {
    const { parseCommand } = await load();
    expect(parseCommand([action, 'dev', 'person@example.com'])).toEqual({
      action,
      environment: 'dev',
      email: 'person@example.com',
    });
  });

  it('reads "list dev"', async () => {
    const { parseCommand } = await load();
    expect(parseCommand(['list', 'dev'])).toEqual({ action: 'list', environment: 'dev' });
  });

  it('trims and lower-cases the address', async () => {
    const { parseCommand } = await load();
    expect(parseCommand(['add', 'dev', '  Person.Name+tag@Example.COM '])).toMatchObject({
      email: 'person.name+tag@example.com',
    });
  });

  it.each([
    [[]],
    [['add']],
    [['add', 'dev']],
    [['remove', 'dev']],
    [['list']],
    [['list', 'dev', 'person@example.com']],
    [['add', 'dev', 'one@example.com', 'two@example.com']],
    [['delete', 'dev', 'person@example.com']],
    [['ADD', 'dev', 'person@example.com']],
    [['add', 'person@example.com', 'dev']],
  ])('shows how to use the command for %j', async (args) => {
    const { parseCommand } = await load();
    expect(() => parseCommand(args)).toThrow(/usage:/i);
  });

  it.each([
    '',
    '   ',
    'person',
    'person@',
    '@example.com',
    'person@example',
    'per son@example.com',
    'a@b@example.com',
    'one@example.com,two@example.com',
    'Person <person@example.com>',
  ])('refuses the address %j', async (address) => {
    const { parseCommand } = await load();
    expect(() => parseCommand(['add', 'dev', address])).toThrow(/not an email address|usage:/i);
  });
});

describe('environment checks', () => {
  // Only dev is deployed in this feature.
  it.each(['prod', 'local', 'Dev', 'dev ', '--dev'])('refuses the environment %j', async (name) => {
    const { parseCommand } = await load();
    expect(() => parseCommand(['list', name])).toThrow(/usage:/i);
  });

  // Pipeline logs are public, and "list" prints addresses.
  it.each(['CI', 'GITHUB_ACTIONS'])('refuses to run when %s is set', async (name) => {
    const { runEmails } = await load();
    const t = fakes({ env: { AWS_PROFILE: 'example-profile', [name]: 'true' } });
    await expect(runEmails(['list', 'dev'], t.deps)).rejects.toThrow(/never in CI/i);
    expect(t.openStore).not.toHaveBeenCalled();
  });

  // The owner runs it by hand. This also stops the output being sent into a file.
  it.each([
    ['list', 'dev'],
    ['add', 'dev', 'person@example.com'],
    ['remove', 'dev', 'person@example.com'],
  ])('refuses "%s" without an interactive terminal', async (...args) => {
    const { runEmails } = await load();
    const t = fakes({ isTTY: false });
    await expect(runEmails(args, t.deps)).rejects.toThrow(/interactive terminal/i);
    expect(t.openStore).not.toHaveBeenCalled();
  });

  // So the command never falls back to whichever AWS sign-in happens to be the default.
  it('requires AWS_PROFILE', async () => {
    const { runEmails } = await load();
    const t = fakes({ env: {} });
    await expect(runEmails(['list', 'dev'], t.deps)).rejects.toThrow(/AWS_PROFILE/);
    expect(t.openStore).not.toHaveBeenCalled();
  });

  it('checks the input before opening the table', async () => {
    const { runEmails } = await load();
    const t = fakes();
    await expect(runEmails(['add', 'dev', 'nonsense'], t.deps)).rejects.toThrow();
    expect(t.openStore).not.toHaveBeenCalled();
  });

  it('uses the dev table', async () => {
    const { runEmails } = await load();
    const t = fakes();
    await runEmails(['list', 'dev'], t.deps);
    expect(t.openStore).toHaveBeenCalledExactlyOnceWith('hs-ssom-dev-approved-emails');
  });
});

describe('running a command', () => {
  it('adds the normalized address and says so', async () => {
    const { runEmails } = await load();
    const t = fakes();
    await runEmails(['add', 'dev', ' Person@Example.com'], t.deps);
    expect(t.store.add).toHaveBeenCalledExactlyOnceWith('person@example.com');
    expect(t.output()).toMatch(/added person@example\.com/i);
    expect(t.store.remove).not.toHaveBeenCalled();
  });

  it('removes an address, and warns that an existing account stays', async () => {
    const { runEmails } = await load();
    const t = fakes();
    await runEmails(['remove', 'dev', 'person@example.com'], t.deps);
    expect(t.store.remove).toHaveBeenCalledExactlyOnceWith('person@example.com');
    expect(t.output()).toMatch(/removed person@example\.com/i);
    // The list is checked only at sign-up, so removal does not lock anyone out.
    expect(t.output()).toMatch(/account.*(still|not deleted)/i);
  });

  it('says when the address to remove was not listed', async () => {
    const { runEmails } = await load();
    const t = fakes({ removed: false });
    await runEmails(['remove', 'dev', 'person@example.com'], t.deps);
    expect(t.output()).toMatch(/was not on the list/i);
  });

  it('lists each address with the time it was added', async () => {
    const { runEmails } = await load();
    const t = fakes({
      entries: [
        { email: 'a@example.com', addedAt: '2026-11-30T12:00:00.000Z' },
        { email: 'b@example.com', addedAt: '2026-12-01T08:30:00.000Z' },
      ],
    });
    await runEmails(['list', 'dev'], t.deps);
    expect(t.output()).toMatch(/a@example\.com\s+2026-11-30T12:00:00\.000Z/);
    expect(t.output()).toMatch(/b@example\.com\s+2026-12-01T08:30:00\.000Z/);
  });

  it('says when the list is empty', async () => {
    const { runEmails } = await load();
    const t = fakes();
    await runEmails(['list', 'dev'], t.deps);
    expect(t.output()).toMatch(/no approved addresses/i);
  });

  it('explains a missing table', async () => {
    const { runEmails } = await load();
    const t = fakes();
    t.store.list.mockRejectedValueOnce(
      Object.assign(new Error('Requested resource not found'), {
        name: 'ResourceNotFoundException',
      }),
    );
    await expect(runEmails(['list', 'dev'], t.deps)).rejects.toThrow(
      /table .*hs-ssom-dev-approved-emails.*(release|Region)/is,
    );
  });

  it('passes other errors on', async () => {
    const { runEmails } = await load();
    const t = fakes();
    t.store.list.mockRejectedValueOnce(new Error('sign-in expired'));
    await expect(runEmails(['list', 'dev'], t.deps)).rejects.toThrow('sign-in expired');
  });
});

// Addresses are personal data. They are shown to the owner and written nowhere else.
describe('no log files', () => {
  it.each(['../emails.ts', '../../apps/api/src/data/approved-emails.ts'])(
    '%s does not use the file system',
    (path) => {
      const source = readFileSync(new URL(path, import.meta.url), 'utf8');
      expect(source).not.toMatch(/['"](node:)?fs(\/promises)?['"]/);
    },
  );
});
