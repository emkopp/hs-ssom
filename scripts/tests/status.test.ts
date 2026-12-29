// "npm run status" writes what dev currently is to a Git-ignored file on this computer.
// These tests use stand-ins for every command and file: nothing real is run.
import { runtimeConfigSchema } from '@hs-ssom/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Deps {
  env: Record<string, string | undefined>;
  run(command: string, args: string[]): { status: number | null; stdout: string };
  writeFile(path: string, text: string): void;
  now(): Date;
  log(line: string): void;
}

interface StatusModule {
  STATUS_FILE: string;
  WEB_CONFIG: string;
  parseEnvironment(args: string[]): 'dev' | 'prod';
  writeStatus(deps: Deps, environment?: 'dev' | 'prod'): void;
}

// A variable keeps the typecheck passing until the module exists.
const load = async () => {
  const path = '../status.ts';
  return (await import(/* @vite-ignore */ path)) as StatusModule;
};

const outputs = {
  region: { value: 'us-east-2' },
  sign_up: { value: 'open' },
  site_url: { value: 'https://site.example' },
  auth_domain: { value: 'https://example.auth.us-east-2.amazoncognito.com' },
  user_pool_id: { value: 'us-east-2_Example' },
  client_id: { value: 'example-client' },
  distribution_id: { value: 'EXAMPLEDIST' },
  web_bucket: { value: 'example-web-bucket' },
  assigned_url: { value: 'https://assigned.example' },
  domain_url: { value: 'https://own.example' },
  domain_target: { value: 'target.example' },
};

const release = [
  { status: 'completed', conclusion: 'success', headSha: 'abcdef1234567', updatedAt: 'then' },
];

type Result = { status: number | null; stdout?: string };

function setup(options: { env?: Deps['env']; results?: Record<string, Result> } = {}) {
  const written = new Map<string, string>();
  const commands: string[] = [];
  const logs: string[] = [];
  const results: Record<string, Result> = {
    tofu: { status: 0, stdout: JSON.stringify(outputs) },
    git: { status: 0, stdout: '1234abc Add a thing\n' },
    gh: { status: 0, stdout: JSON.stringify(release) },
    ...options.results,
  };
  const deps: Deps = {
    env: { AWS_PROFILE: 'example', ...options.env },
    run(command, args) {
      commands.push([command, ...args].join(' '));
      const result = results[command] ?? { status: 1 };
      return { status: result.status, stdout: result.stdout ?? '' };
    },
    writeFile: (path, text) => written.set(path, text),
    now: () => new Date('2026-01-02T03:04:05Z'),
    log: (line) => logs.push(line),
  };
  return { deps, written, commands, logs };
}

async function run(options: Parameters<typeof setup>[0] = {}) {
  const module = await load();
  const t = setup(options);
  module.writeStatus(t.deps);
  return { ...t, status: t.written.get(module.STATUS_FILE) ?? '', module };
}

describe('the status file', () => {
  it('has a name that Git ignores', async () => {
    const { STATUS_FILE } = await load();
    const ignored = readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8');
    expect(STATUS_FILE.endsWith('.local.md')).toBe(true);
    expect(ignored).toMatch(/^\*\.local\.md$/m);
  });

  it('shows when it was written, and every current dev value', async () => {
    const t = await run();
    expect(t.status).toContain('2026-01-02T03:04:05');
    expect(t.status).toContain('Deployed');
    for (const { value } of Object.values(outputs)) expect(t.status).toContain(value);
  });

  it('names the main address, the assigned address, and the record target', async () => {
    const t = await run();
    expect(t.status).toContain('| Site address | `https://site.example` |');
    expect(t.status).toContain('| Assigned address | `https://assigned.example` |');
    expect(t.status).toContain('| Own domain address | `https://own.example` |');
    expect(t.status).toContain('| Domain record target | `target.example` |');
  });

  it('leaves the own domain out while dev uses none', async () => {
    const none = { ...outputs, domain_url: { value: '' } };
    const t = await run({ results: { tofu: { status: 0, stdout: JSON.stringify(none) } } });
    expect(t.status).not.toContain('Own domain address');
  });

  it("shows this checkout's commit and the latest release", async () => {
    const t = await run();
    expect(t.status).toContain('1234abc Add a thing');
    expect(t.status).toMatch(/success.*abcdef1/);
  });

  it('leaves out any output it does not know, which could be secret', async () => {
    const t = await run({
      results: {
        tofu: {
          status: 0,
          stdout: JSON.stringify({ ...outputs, other: { value: 'do-not-write' } }),
        },
      },
    });
    expect(t.status).not.toContain('do-not-write');
  });

  it('also updates the settings that local development uses', async () => {
    const t = await run();
    const config = JSON.parse(t.written.get(t.module.WEB_CONFIG) ?? '') as unknown;
    expect(runtimeConfigSchema.parse(config).clientId).toBe('example-client');
    expect(runtimeConfigSchema.parse(config).signUp).toBe('open');
    expect(runtimeConfigSchema.parse(config).environment).toBe('dev');
    expect(t.status).toContain('`npm run dev` reads it');
    // Nothing is left to set by hand.
    expect(t.status).not.toContain('$env:AUTH_');
  });

  it('says dev is not deployed after a teardown, and writes no local settings', async () => {
    const t = await run({ results: { tofu: { status: 0, stdout: '{}' } } });
    expect(t.status).toContain('Not deployed');
    expect(t.written.has(t.module.WEB_CONFIG)).toBe(false);
  });

  it('is still written without the GitHub command', async () => {
    const t = await run({ results: { gh: { status: null } } });
    expect(t.status).toContain('Deployed');
    expect(t.status).toMatch(/release.*not read/i);
  });

  it('keeps the old files when dev cannot be read', async () => {
    const module = await load();
    const t = setup({ results: { tofu: { status: 1 } } });
    expect(() => module.writeStatus(t.deps)).toThrow(/aws login/);
    expect(t.written.size).toBe(0);
  });

  it('only reads', async () => {
    const t = await run();
    expect(t.commands.map((line) => line.split(' ').slice(0, 3).join(' ')).sort()).toEqual([
      'gh run list',
      'git log -1',
      'tofu -chdir=infra/envs/dev output',
    ]);
  });

  it.each([{ CI: 'true' }, { GITHUB_ACTIONS: 'true' }, { AWS_PROFILE: undefined }])(
    'refuses with %j, and runs nothing',
    async (env) => {
      const module = await load();
      const t = setup({ env });
      expect(() => module.writeStatus(t.deps)).toThrow(/CI|AWS_PROFILE/);
      expect(t.commands).toEqual([]);
    },
  );

  it('works for dev and prod, and nothing else', async () => {
    const { parseEnvironment } = await load();
    expect(parseEnvironment(['dev'])).toBe('dev');
    expect(parseEnvironment(['prod'])).toBe('prod');
    for (const args of [[], ['local'], ['dev', 'x'], ['prod', 'x']]) {
      expect(() => parseEnvironment(args)).toThrow(/dev/);
    }
  });
});

describe('the status of production', () => {
  async function runProd(options: Parameters<typeof setup>[0] = {}) {
    const module = await load();
    const t = setup(options);
    module.writeStatus(t.deps, 'prod');
    return { ...t, status: t.written.get('prod-status.local.md') ?? '' };
  }

  it('goes to a file of its own, which Git ignores', async () => {
    const t = await runProd();
    expect([...t.written.keys()]).toEqual(['prod-status.local.md']);
    const ignored = readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8');
    expect(ignored).toMatch(/^\*\.local\.md$/m);
    expect(t.status).toContain('# prod status');
    expect(t.status).toContain('npm run status -- prod');
    for (const { value } of Object.values(outputs)) expect(t.status).toContain(value);
  });

  it("leaves the local web app's settings alone, and says nothing about them", async () => {
    const t = await runProd();
    expect(t.written.has('apps/web/public/config.json')).toBe(false);
    expect(t.status).not.toContain('config.json');
  });

  it("reads production's outputs and its own releases", async () => {
    const t = await runProd();
    expect(t.commands).toContain('tofu -chdir=infra/envs/prod output -json');
    const gh = t.commands.find((line) => line.startsWith('gh '));
    expect(gh).toContain('--workflow release-prod.yml');
    expect(t.commands.join('\n')).not.toContain('envs/dev');
  });

  // A manual run's commit is main's newest, not the version that was released.
  it('does not name a commit as the released one', async () => {
    const t = await runProd();
    expect(t.status).toContain('Latest release: success');
    expect(t.status).not.toContain('abcdef1');
  });

  it('keeps production out of what it prints', async () => {
    const t = await runProd();
    for (const { value } of Object.values(outputs)) {
      expect(t.logs.join('\n')).not.toContain(value);
    }
  });

  it('says so when it cannot be read', async () => {
    const module = await load();
    const t = setup({ results: { tofu: { status: 1 } } });
    expect(() => module.writeStatus(t.deps, 'prod')).toThrow(/prod.*Nothing was changed/s);
    expect(t.written.size).toBe(0);
  });
});
