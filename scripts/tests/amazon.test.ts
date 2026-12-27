// "npm run amazon:addresses" and "npm run amazon:credentials", the owner's two steps for
// signing in with Amazon (docs/amazon-sign-in.md). These tests use stand-ins for every
// question, command, and AWS call: nothing real is run. Every value here is made up.
import { describe, expect, it } from 'vitest';

interface Deps {
  env: Record<string, string | undefined>;
  isTTY: boolean;
  ask(question: string): Promise<string>;
  askHidden(question: string): Promise<string>;
  run(command: string, args: string[]): { status: number | null; stdout: string };
  exists(name: string): Promise<boolean>;
  put(name: string, value: string): Promise<void>;
  log(line: string): void;
}

interface AmazonModule {
  parseCommand(args: string[]): 'addresses' | 'credentials';
  parseEnvironment(args: string[]): 'dev' | 'prod';
  showAddresses(deps: Deps, environment?: 'dev' | 'prod'): void;
  storeCredentials(deps: Deps, environment?: 'dev' | 'prod'): Promise<void>;
}

// A variable keeps the typecheck passing until the module exists.
const load = async () => {
  const path = '../amazon.ts';
  return (await import(/* @vite-ignore */ path)) as AmazonModule;
};

const ID = 'made-up-client-id';
const SECRET = 'made-up-client-secret';
const NAMES = ['/hs-ssom/dev/amazon/client-id', '/hs-ssom/dev/amazon/client-secret'];
const AUTH = 'https://example.auth.us-east-2.amazoncognito.com';

interface Options {
  env?: Deps['env'];
  isTTY?: boolean;
  typed?: string[];
  missing?: string[];
  failPut?: boolean;
  outputs?: unknown;
  status?: number;
  /** What is typed when asked for production's name. */
  named?: string;
}

function setup(options: Options = {}) {
  const stored = new Map<string, string>();
  const shown: string[] = [];
  const asked: string[] = [];
  const ran: string[] = [];
  const typed = [...(options.typed ?? [ID, SECRET])];
  const questions: string[] = [];
  const checked: string[] = [];
  const deps: Deps = {
    env: { AWS_PROFILE: 'example', ...options.env },
    isTTY: options.isTTY ?? true,
    async ask(question) {
      questions.push(question);
      return options.named ?? 'prod';
    },
    async askHidden(question) {
      asked.push(question);
      return typed.shift() ?? '';
    },
    run(command, args) {
      ran.push([command, ...args].join(' '));
      const outputs = options.outputs ?? { auth_domain: { value: AUTH } };
      return { status: options.status ?? 0, stdout: JSON.stringify(outputs) };
    },
    exists: async (name) => {
      checked.push(name);
      return !(options.missing ?? []).includes(name);
    },
    async put(name, value) {
      if (options.failPut) {
        throw Object.assign(new Error(`rejected ${value}`), { name: 'AccessDeniedException' });
      }
      stored.set(name, value);
    },
    log: (line) => shown.push(line),
  };
  return { deps, stored, shown, asked, ran, questions, checked };
}

describe('the command line', () => {
  it('accepts only the two commands, so a secret is never typed there', async () => {
    const { parseCommand } = await load();

    expect(parseCommand(['addresses'])).toBe('addresses');
    expect(parseCommand(['credentials'])).toBe('credentials');
    for (const args of [[], ['other'], ['credentials', SECRET]]) {
      expect(() => parseCommand(args)).toThrow(/amazon:addresses/);
      expect(() => parseCommand(args)).not.toThrow(new RegExp(SECRET));
    }
  });
});

describe('amazon:credentials', () => {
  it('stores both values and prints neither', async () => {
    const { storeCredentials } = await load();
    const { deps, stored, shown, asked } = setup();

    await storeCredentials(deps);

    expect([...stored]).toEqual([
      [NAMES[0], ID],
      [NAMES[1], SECRET],
    ]);
    expect(shown.join('\n')).toContain('Stored');
    for (const line of [...shown, ...asked]) {
      expect(line).not.toContain(ID);
      expect(line).not.toContain(SECRET);
    }
  });

  it('removes the spaces and line end that pasting can add', async () => {
    const { storeCredentials } = await load();
    const { deps, stored } = setup({ typed: [`  ${ID} `, `${SECRET}\r`] });

    await storeCredentials(deps);

    expect([...stored.values()]).toEqual([ID, SECRET]);
  });

  it.each([
    ['nothing', ['', SECRET]],
    ['no secret', [ID, '']],
    ['a space inside', [ID, 'two words']],
    ['the placeholder', [ID, 'not-set']],
    ['the same value twice', [ID, ID]],
  ])('stores nothing when given %s', async (_, typed) => {
    const { storeCredentials } = await load();
    const { deps, stored } = setup({ typed });

    await expect(storeCredentials(deps)).rejects.toThrow(/Nothing was stored/);
    expect(stored.size).toBe(0);
  });

  it('does not repeat what was typed when saving fails', async () => {
    const { storeCredentials } = await load();
    const { deps, shown } = setup({ failPut: true });

    const error = await storeCredentials(deps).catch((caught: Error) => caught);

    expect(error).toBeInstanceOf(Error);
    const said = `${(error as Error).message}\n${shown.join('\n')}`;
    expect(said).toContain('AccessDeniedException');
    expect(said).not.toContain(ID);
    expect(said).not.toContain(SECRET);
    expect((error as Error).cause).toBeUndefined();
  });

  it('asks nothing until both entries exist', async () => {
    const { storeCredentials } = await load();
    const { deps, asked } = setup({ missing: [NAMES[1] as string] });

    await expect(storeCredentials(deps)).rejects.toThrow(/does not exist/);
    expect(asked).toEqual([]);
  });

  it.each([
    ['in CI', { env: { CI: 'true' } }],
    ['without a terminal', { isTTY: false }],
    ['without an AWS profile', { env: { AWS_PROFILE: undefined } }],
  ])('refuses to run %s', async (_, options) => {
    const { storeCredentials } = await load();
    const { deps, stored, asked } = setup(options);

    await expect(storeCredentials(deps)).rejects.toThrow();
    expect(asked).toEqual([]);
    expect(stored.size).toBe(0);
  });
});

describe('amazon:addresses', () => {
  it('prints the two addresses that Amazon asks for, reading only', async () => {
    const { showAddresses } = await load();
    const { deps, shown, ran, stored } = setup();

    showAddresses(deps);

    const said = shown.join('\n');
    expect(said).toContain(`Allowed Origins:      ${AUTH}`);
    expect(said).toContain(`Allowed Return URLs:  ${AUTH}/oauth2/idpresponse`);
    expect(ran).toEqual(['tofu -chdir=infra/envs/dev output -json']);
    expect(stored.size).toBe(0);
  });

  it.each([
    ['dev cannot be read', { status: 1 }],
    ['dev is not deployed', { outputs: {} }],
  ])('says so when %s', async (_, options) => {
    const { showAddresses } = await load();
    const { deps, shown } = setup(options);

    expect(() => showAddresses(deps)).toThrow(/Nothing was changed/);
    expect(shown).toEqual([]);
  });

  it('refuses to run in CI, whose logs are public', async () => {
    const { showAddresses } = await load();
    const { deps, shown, ran } = setup({ env: { GITHUB_ACTIONS: 'true' } });

    expect(() => showAddresses(deps)).toThrow(/never in CI/);
    expect(ran).toEqual([]);
    expect(shown).toEqual([]);
  });
});

// Names follow the environment, and production's need its name typed (FR-031).
describe('production', () => {
  const PROD = ['/hs-ssom/prod/amazon/client-id', '/hs-ssom/prod/amazon/client-secret'];

  it('is named after the command, and dev is meant when nothing is', async () => {
    const { parseCommand, parseEnvironment } = await load();
    for (const command of ['addresses', 'credentials'] as const) {
      expect(parseEnvironment([command])).toBe('dev');
      expect(parseEnvironment([command, 'dev'])).toBe('dev');
      expect(parseEnvironment([command, 'prod'])).toBe('prod');
      expect(parseCommand([command, 'prod'])).toBe(command);
    }
    for (const args of [
      ['credentials', 'local'],
      ['credentials', 'prod', SECRET],
    ]) {
      expect(() => parseCommand(args)).toThrow(/amazon:addresses/);
      expect(() => parseCommand(args)).not.toThrow(new RegExp(SECRET));
    }
  });

  it("prints production's addresses without asking anything", async () => {
    const { showAddresses } = await load();
    const { deps, shown, ran, questions } = setup({ isTTY: false });
    showAddresses(deps, 'prod');
    expect(ran).toEqual(['tofu -chdir=infra/envs/prod output -json']);
    expect(shown.join('\n')).toContain(AUTH);
    expect(questions).toEqual([]);
  });

  it('stores the values under production, after its name was typed', async () => {
    const { storeCredentials } = await load();
    const { deps, stored, shown, questions, checked } = setup();
    await storeCredentials(deps, 'prod');
    expect(checked).toEqual(PROD);
    expect([...stored.keys()]).toEqual(PROD);
    expect(questions).toHaveLength(1);
    expect(questions[0]).toContain('"prod"');
    expect(shown.join('\n')).toMatch(/Amazon ID and secret/);
    expect(shown.join('\n')).not.toContain(SECRET);
  });

  it.each(['', 'yes', 'dev'])('stores and asks for nothing when "%s" is typed', async (named) => {
    const { storeCredentials } = await load();
    const { deps, stored, asked } = setup({ named });
    await expect(storeCredentials(deps, 'prod')).rejects.toThrow(/Nothing was changed/);
    expect(asked).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it.each([
    ['in CI', { env: { CI: 'true' } }],
    ['without a keyboard', { isTTY: false }],
  ])('refuses %s, and asks nothing', async (_case, options) => {
    const { storeCredentials } = await load();
    const { deps, stored, questions } = setup(options);
    await expect(storeCredentials(deps, 'prod')).rejects.toThrow();
    expect(questions).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('dev asks for no name', async () => {
    const { storeCredentials } = await load();
    const { deps, questions } = setup();
    await storeCredentials(deps);
    expect(questions).toEqual([]);
  });
});
