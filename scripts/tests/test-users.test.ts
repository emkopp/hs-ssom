// "npm run test-users" stores the two test users' sign-in details in Parameter Store.
// These tests use stand-ins for every question, file, and AWS call: nothing real is run.
// Every address and password here is made up.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readTestUsers } from '../../tests/e2e/test-users.ts';

interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  ask(question: string): Promise<string>;
  askHidden(question: string): Promise<string>;
  readFile(path: string): string | undefined;
  writeFile(path: string, text: string): void;
  exists(name: string): Promise<boolean>;
  put(name: string, value: string): Promise<void>;
  log(line: string): void;
}

interface UsersModule {
  ADDRESS_FILE: string;
  parseEnvironment(args: string[]): 'dev';
  setTestUsers(deps: Deps): Promise<void>;
}

// A variable keeps the typecheck passing until the module exists.
const load = async () => {
  const path = '../test-users.ts';
  return (await import(/* @vite-ignore */ path)) as UsersModule;
};

const PASSWORD = 'made-up "password" 1%';
const OTHER = 'another made-up password';
const saved = JSON.stringify({ '1': 'one@example.com', '2': 'two@example.com' });
const NAMES = ['/hs-ssom/dev/test-users/1', '/hs-ssom/dev/test-users/2'];

interface Options {
  env?: Deps['env'];
  isTTY?: boolean;
  file?: string | undefined;
  answers?: string[];
  /** Answers to the hidden questions, in order. */
  secrets?: string[];
  missing?: string[];
  failPut?: boolean;
}

function setup(options: Options = {}) {
  const stored = new Map<string, string>();
  const files = new Map<string, string>();
  const shown: string[] = [];
  const asked: string[] = [];
  const answers = [...(options.answers ?? [])];
  const secrets = [...(options.secrets ?? [PASSWORD, PASSWORD, ''])];
  const file = 'file' in options ? options.file : saved;
  const deps: Deps = {
    env: { AWS_PROFILE: 'example', ...options.env },
    isTTY: options.isTTY ?? true,
    async ask(question) {
      asked.push(question);
      return answers.shift() ?? '';
    },
    async askHidden(question) {
      asked.push(question);
      return secrets.shift() ?? '';
    },
    readFile: () => file,
    writeFile: (path, text) => files.set(path, text),
    exists: async (name) => !(options.missing ?? []).includes(name),
    async put(name, value) {
      if (options.failPut) {
        throw Object.assign(new Error(`rejected ${value}`), { name: 'AccessDeniedException' });
      }
      stored.set(name, value);
    },
    log: (line) => shown.push(line),
  };
  const start = async () => (await load()).setTestUsers(deps);
  return { deps, start, stored, files, shown, asked };
}

/** Reads the entries back the way the end-to-end tests do. */
const readBack = (stored: Map<string, string>) =>
  readTestUsers({ readParameter: async (name) => stored.get(name), hideInLogs: undefined });

describe('storing the test users', () => {
  it('stores both in the form the end-to-end tests read', async () => {
    const t = setup();
    await t.start();
    expect([...t.stored.keys()]).toEqual(NAMES);
    expect(await readBack(t.stored)).toEqual([
      { email: 'one@example.com', password: PASSWORD },
      { email: 'two@example.com', password: PASSWORD },
    ]);
  });

  it('can give the second user a different password, asked for twice', async () => {
    const t = setup({ secrets: [PASSWORD, PASSWORD, OTHER, OTHER] });
    await t.start();
    expect((await readBack(t.stored))[1].password).toBe(OTHER);
  });

  it('asks for addresses once, then remembers them in a file Git ignores', async () => {
    const { ADDRESS_FILE } = await load();
    const ignored = readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8');
    expect(ADDRESS_FILE.endsWith('.local.json')).toBe(true);
    expect(ignored).toMatch(/^\*\.local\.json$/m);

    const t = setup({ file: undefined, answers: [' One@Example.com ', 'two@example.com'] });
    await t.start();
    expect(JSON.parse(t.files.get(ADDRESS_FILE) ?? '')).toEqual({
      '1': 'one@example.com',
      '2': 'two@example.com',
    });
  });

  it('never shows or saves a password', async () => {
    const t = setup({ file: undefined, answers: ['one@example.com', 'two@example.com'] });
    await t.start();
    const visible = [...t.shown, ...t.asked, ...t.files.values()].join('\n');
    expect(visible).not.toContain(PASSWORD);
  });

  it.each([
    ['too short', ['short', 'short'], /12/],
    ['typed differently the second time', [PASSWORD, OTHER], /match/],
    ['starting with a space', [` ${PASSWORD}`, ` ${PASSWORD}`], /space/],
    ['bad for the second user', [PASSWORD, PASSWORD, 'short'], /12/],
  ])('stores nothing when a password is %s', async (_case, secrets, message) => {
    const t = setup({ secrets });
    await expect(t.start()).rejects.toThrow(message);
    expect(t.stored.size).toBe(0);
  });

  it.each([
    ['not an address', ['nobody', 'two@example.com'], /address/],
    ['the same twice', ['one@example.com', 'ONE@example.com'], /different/],
  ])('refuses addresses that are %s', async (_case, answers, message) => {
    const t = setup({ file: undefined, answers });
    await expect(t.start()).rejects.toThrow(message);
    expect(t.stored.size).toBe(0);
    expect(t.files.size).toBe(0);
  });

  it('refuses a damaged address file', async () => {
    const t = setup({ file: '{not json' });
    await expect(t.start()).rejects.toThrow(/test-users\.local\.json/);
    expect(t.stored.size).toBe(0);
  });

  // Creating an entry by hand would make the next release fail: OpenTofu creates them.
  it('writes only entries that already exist, and asks for no password otherwise', async () => {
    const t = setup({ missing: [NAMES[1] as string] });
    await expect(t.start()).rejects.toThrow(/release|rebuild/);
    expect(t.stored.size).toBe(0);
    expect(t.asked).toEqual([]);
  });

  it('does not repeat what AWS says when saving fails', async () => {
    const t = setup({ failPut: true });
    const error = await t.start().then(
      () => new Error('did not fail'),
      (reason: Error) => reason,
    );
    expect(error.message).toContain('AccessDeniedException');
    expect(error.message).not.toContain(PASSWORD);
    expect(error.cause).toBeUndefined();
  });

  it.each([
    ['in CI', { env: { CI: 'true' } }, /CI/],
    ['without a terminal', { isTTY: false }, /terminal/],
    ['without an AWS profile', { env: { AWS_PROFILE: undefined } }, /AWS_PROFILE/],
  ])('refuses %s', async (_case, options, message) => {
    const t = setup(options);
    await expect(t.start()).rejects.toThrow(message);
    expect(t.asked).toEqual([]);
  });

  it('works for dev only', async () => {
    const { parseEnvironment } = await load();
    expect(parseEnvironment(['dev'])).toBe('dev');
    for (const args of [[], ['prod'], ['dev', 'password']]) {
      expect(() => parseEnvironment(args)).toThrow(/dev/);
    }
  });
});

// Production has no test users (FR-026, FR-032).
describe('production', () => {
  it('is refused before anything is read, asked, or stored', async () => {
    const t = setup({ file: undefined });
    const read: string[] = [];
    t.deps.readFile = (path) => {
      read.push(path);
      return undefined;
    };
    t.deps.exists = async (name) => {
      read.push(name);
      return true;
    };
    const { runTestUsers } = (await load()) as unknown as {
      runTestUsers(args: string[], deps: Deps): Promise<void>;
    };
    await expect(runTestUsers(['prod'], t.deps)).rejects.toThrow(
      /This command never runs on prod$/,
    );
    expect(read).toEqual([]);
    expect(t.asked).toEqual([]);
    expect(t.stored.size).toBe(0);
  });
});
