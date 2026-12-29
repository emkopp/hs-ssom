// Tests for how code gets delivered. Each group loads its own module when it runs, so one
// missing module does not fail the other groups. The module paths are held in variables so
// the typecheck passes before a later task creates the file.
//
//   bundling            scripts/build.ts                      (T019)
//   page-path rewrite   infra/modules/web/path-rewrite.js     (T027)
//   web publishing      scripts/publish-web.ts                (T034)
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

interface BuildModule {
  createZip(files: { name: string; data: Buffer }[]): Buffer;
  assertAllowedInputs(inputs: string[]): void;
  bundleFunction(options: {
    name: string;
    entry: string;
    outDir: string;
    root: string;
  }): Promise<{ zipPath: string; sha256: string }>;
}

interface PublishModule {
  planUploads(
    files: string[],
    options: { includeConfig: boolean },
  ): { file: string; cacheControl: string }[];
  /** Returns undefined while no sign-in outputs exist yet. */
  buildRuntimeConfig(
    outputs: Record<string, { value: unknown }>,
    environment: 'dev' | 'prod',
  ): Record<string, string> | undefined;
  publishWeb(options: {
    environment: 'dev' | 'prod';
    distDir: string;
    files: string[];
    outputs: Record<string, { value: unknown }>;
    writeConfig(text: string): string;
    aws(args: string[]): number;
    log(line: string): void;
  }): void;
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Reads the first file out of a zip: enough to check what the bundler produced. */
function firstZipEntry(zip: Buffer): { name: string; text: string } {
  expect(zip.readUInt32LE(0)).toBe(0x04034b50);
  const size = zip.readUInt32LE(18);
  const nameLength = zip.readUInt16LE(26);
  const start = 30 + nameLength + zip.readUInt16LE(28);
  return {
    name: zip.subarray(30, 30 + nameLength).toString(),
    text: inflateRawSync(zip.subarray(start, start + size)).toString(),
  };
}

describe('bundling', () => {
  const modulePath = '../build.ts';
  const load = async () => (await import(/* @vite-ignore */ modulePath)) as BuildModule;
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'hs-build-'));
    mkdirSync(join(root, 'apps/api/src/local'), { recursive: true });
    mkdirSync(join(root, 'apps/api/src/routes'), { recursive: true });
    writeFileSync(
      join(root, 'apps/api/src/local/auth.ts'),
      'export const bypass = "local-only";\n',
    );
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const writeEntry = (source: string) => {
    const entry = join(root, 'apps/api/src/routes/entry.ts');
    writeFileSync(entry, source);
    return entry;
  };
  const bundle = async (entry: string) =>
    (await load()).bundleFunction({ name: 'notes', entry, outDir: join(root, 'out'), root });

  it.each([
    'apps/api/src/local/auth.ts',
    'apps\\api\\src\\local\\server.ts',
    '../../apps/api/src/local/auth.ts',
    'node_modules/some-package/build/addon.node',
  ])('refuses the bundle input %s', async (input) => {
    const { assertAllowedInputs } = await load();
    expect(() => assertAllowedInputs(['apps/api/src/lib/app.ts', input])).toThrow();
  });

  it('accepts ordinary inputs, including names that only resemble the local folder', async () => {
    const { assertAllowedInputs } = await load();
    expect(() =>
      assertAllowedInputs(['apps/api/src/lib/app.ts', 'apps/api/src/localization/en.ts']),
    ).not.toThrow();
  });

  it('fails, and writes no zip, when a function imports local-only code', async () => {
    const entry = writeEntry(
      'import { bypass } from "../local/auth.ts";\nexport const handler = () => bypass;\n',
    );
    await expect(bundle(entry)).rejects.toThrow(/local/);
    expect(() => readFileSync(join(root, 'out/notes.zip'))).toThrow();
  });

  it('produces a zip holding one ES module, index.mjs', async () => {
    const result = await bundle(writeEntry('export const handler = () => "bundled-ok";\n'));
    const entry = firstZipEntry(readFileSync(result.zipPath));
    expect(entry.name).toBe('index.mjs');
    expect(entry.text).toContain('bundled-ok');
    expect(entry.text).toContain('export');
  });

  it('produces identical bytes from identical source', async () => {
    const entry = writeEntry('export const handler = () => 1;\n');
    const first = await bundle(entry);
    const firstBytes = readFileSync(first.zipPath);
    const second = await bundle(entry);
    expect(readFileSync(second.zipPath).equals(firstBytes)).toBe(true);
    expect(second.sha256).toBe(first.sha256);
  });

  it('writes a zip with fixed timestamps', async () => {
    const { createZip } = await load();
    const zip = createZip([{ name: 'index.mjs', data: Buffer.from('x') }]);
    // Time and date fields of the first local file header: 00:00 on 1 January 1980.
    expect([zip.readUInt16LE(10), zip.readUInt16LE(12)]).toEqual([0, 0x21]);
  });
});

describe('page-path rewrite (CloudFront Function)', () => {
  // CloudFront Functions cannot use import or export, so the file is evaluated as plain
  // script and its handler function is taken from it.
  function rewrite(uri: string): string {
    const source = readFileSync(join(repoRoot, 'infra/modules/web/path-rewrite.js'), 'utf8');
    const handler = new Function(`${source}\nreturn handler;`)() as (event: {
      request: { uri: string };
    }) => { uri: string };
    return handler({ request: { uri } }).uri;
  }

  it.each(['/', '/notes', '/notes/', '/auth/callback', '/no-such-page', '/v1.2/notes'])(
    'serves the app for the page path %s',
    (uri) => {
      expect(rewrite(uri)).toBe('/index.html');
    },
  );

  it.each([
    '/index.html',
    '/config.json',
    '/assets/index-abc123.js',
    '/favicon.ico',
    '/manifest.webmanifest',
    '/icons/app-192.png',
  ])('leaves the file path %s alone', (uri) => {
    expect(rewrite(uri)).toBe(uri);
  });

  it.each(['/api', '/api/notes', '/api/notes/123'])('never rewrites the API path %s', (uri) => {
    expect(rewrite(uri)).toBe(uri);
  });

  // OpenTofu uploads this file byte for byte. Windows line endings in a checkout would
  // differ from the release made on Linux, and show as a change in every plan.
  it('has the same line endings on every computer', () => {
    const source = readFileSync(join(repoRoot, 'infra/modules/web/path-rewrite.js'), 'utf8');
    expect(source.includes('\r')).toBe(false);
  });
});

// docs/specs/002-custom-domain, contracts/domain.md, "Address behavior at stage main". The HTTP to
// HTTPS redirects in that table are CloudFront settings, so they are not tested here.
describe('redirect to the main address (CloudFront Function)', () => {
  const MAIN = 'dev.hs-ssom.org';
  const ASSIGNED = 'assigned.example.net';
  type Query = Record<string, { value: string; multiValue?: { value: string }[] }>;
  interface Answer {
    uri?: string;
    statusCode?: number;
    headers?: { location?: { value: string } };
  }

  // infra/modules/web/main.tf puts the MAIN_HOST line ahead of the file.
  function run(mainHost: string | undefined, host: string, uri: string, querystring: Query = {}) {
    const file = readFileSync(join(repoRoot, 'infra/modules/web/path-rewrite.js'), 'utf8');
    const line = mainHost === undefined ? '' : `var MAIN_HOST = ${JSON.stringify(mainHost)};\n`;
    const handler = new Function(`${line}${file}\nreturn handler;`)() as (event: {
      request: { uri: string; querystring: Query; headers: { host: { value: string } } };
    }) => Answer;
    return handler({ request: { uri, querystring, headers: { host: { value: host } } } });
  }

  it.each(['/', '/notes', '/auth/callback', '/config.json', '/assets/index-abc123.js'])(
    'sends %s on the assigned address to the same path on the main address, for now only',
    (uri) => {
      const answer = run(MAIN, ASSIGNED, uri);
      expect(answer.statusCode).toBe(302);
      expect(answer.headers?.location?.value).toBe(`https://${MAIN}${uri}`);
    },
  );

  it.each<[string, Query, string]>([
    ['one parameter', { a: { value: '1' } }, '?a=1'],
    ['two parameters', { a: { value: '1' }, b: { value: '2' } }, '?a=1&b=2'],
    [
      'a repeated parameter',
      { tag: { value: 'x', multiValue: [{ value: 'x' }, { value: 'y' }] } },
      '?tag=x&tag=y',
    ],
    ['a parameter without a value', { flag: { value: '' }, a: { value: '1' } }, '?flag&a=1'],
    ['an encoded value, left as it is', { q: { value: 'a%20b%26c' } }, '?q=a%20b%26c'],
  ])('keeps the query string: %s', (_case, query, expected) => {
    expect(run(MAIN, ASSIGNED, '/notes', query).headers?.location?.value).toBe(
      `https://${MAIN}/notes${expected}`,
    );
  });

  it('does not redirect the main address, and still serves the app there', () => {
    const answer = run(MAIN, MAIN, '/notes');
    expect(answer.statusCode).toBeUndefined();
    expect(answer.uri).toBe('/index.html');
  });

  it.each(['/api', '/api/notes'])('never redirects the API path %s', (uri) => {
    const answer = run(MAIN, ASSIGNED, uri);
    expect(answer.statusCode).toBeUndefined();
    expect(answer.uri).toBe(uri);
  });

  // Stages "none" and "attached".
  it.each([
    ['empty', ''],
    ['missing', undefined],
  ])('redirects no address while the main host is %s', (_case, mainHost) => {
    for (const host of [ASSIGNED, MAIN]) {
      const answer = run(mainHost, host, '/notes');
      expect(answer.statusCode).toBeUndefined();
      expect(answer.uri).toBe('/index.html');
    }
  });

  it('is given the main host by OpenTofu only when the domain is the main address', () => {
    const web = readFileSync(join(repoRoot, 'infra/modules/web/main.tf'), 'utf8');
    expect(web).toContain(
      'var MAIN_HOST = ${jsonencode(var.domain_is_main ? var.domain.name : "")};',
    );
    expect(web).toContain('file("${path.module}/path-rewrite.js")');
  });
});

describe('web publishing', () => {
  const modulePath = '../publish-web.ts';
  const load = async () => (await import(/* @vite-ignore */ modulePath)) as PublishModule;
  const built = ['index.html', 'assets/index-abc123.js', 'favicon.ico', 'assets/app-def456.css'];

  it('uploads index.html last, with config.json before it', async () => {
    const order = (await load())
      .planUploads(built, { includeConfig: true })
      .map((upload) => upload.file);
    expect(order.at(-1)).toBe('index.html');
    expect(order.at(-2)).toBe('config.json');
    expect([...order].sort()).toEqual([...built, 'config.json'].sort());
  });

  it('caches hashed assets for a long time, and never index.html or config.json', async () => {
    const cache = new Map(
      (await load())
        .planUploads(built, { includeConfig: true })
        .map((u) => [u.file, u.cacheControl] as const),
    );
    expect(cache.get('assets/index-abc123.js')).toBe('public, max-age=31536000, immutable');
    expect(cache.get('index.html')).toBe('no-cache');
    expect(cache.get('config.json')).toBe('no-store');
    expect(cache.get('favicon.ico')).toBe('no-cache');
  });

  it('publishes config.json once, even if the build folder holds a local copy', async () => {
    const order = (await load())
      .planUploads([...built, 'config.json'], { includeConfig: true })
      .map((u) => u.file);
    expect(order.filter((file) => file === 'config.json')).toHaveLength(1);
  });

  it('refuses a build without index.html', async () => {
    const { planUploads } = await load();
    expect(() => planUploads(['assets/index-abc123.js'], { includeConfig: true })).toThrow(
      /index\.html/,
    );
  });

  const outputs = {
    region: { value: 'us-east-2' },
    user_pool_id: { value: 'example-pool' },
    client_id: { value: 'example-client' },
    auth_domain: { value: 'https://example.auth.us-east-2.amazoncognito.com' },
    sign_up: { value: 'open' },
    web_bucket: { value: 'not-for-the-browser' },
  };

  it('builds config.json from OpenTofu outputs, with public values only', async () => {
    expect((await load()).buildRuntimeConfig(outputs, 'dev')).toEqual({
      region: 'us-east-2',
      userPoolId: 'example-pool',
      clientId: 'example-client',
      authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
      signUp: 'open',
      environment: 'dev',
    });
  });

  // The plan needs no new OpenTofu output: the release says which copy it is publishing.
  it.each(['dev', 'prod'] as const)('says that the site is %s, from the argument', async (name) => {
    expect((await load()).buildRuntimeConfig(outputs, name)).toMatchObject({ environment: name });
  });

  it('says that sign-up is closed where the environment says so', async () => {
    const { buildRuntimeConfig } = await load();
    expect(buildRuntimeConfig({ ...outputs, sign_up: { value: 'closed' } }, 'dev')).toMatchObject({
      signUp: 'closed',
    });
  });

  it('refuses a sign-up that is neither open nor closed', async () => {
    const { buildRuntimeConfig } = await load();
    expect(() =>
      buildRuntimeConfig({ ...outputs, sign_up: { value: 'invited' } }, 'dev'),
    ).toThrow();
  });

  it('refuses a sign-in address that is not HTTPS', async () => {
    const { buildRuntimeConfig } = await load();
    expect(() =>
      buildRuntimeConfig({ ...outputs, auth_domain: { value: 'http://example.com' } }, 'dev'),
    ).toThrow();
  });

  // Before the sign-in service exists (User Story 1), there is nothing to publish.
  it('builds nothing while none of the sign-in outputs exist', async () => {
    const { buildRuntimeConfig } = await load();
    const { region, web_bucket } = outputs;
    expect(buildRuntimeConfig({ region, web_bucket }, 'dev')).toBeUndefined();
    expect(buildRuntimeConfig({}, 'prod')).toBeUndefined();
  });

  it.each(['user_pool_id', 'client_id', 'auth_domain', 'region', 'sign_up'] as const)(
    'refuses a half-configured release that is missing %s',
    async (name) => {
      const { buildRuntimeConfig } = await load();
      const partial: Record<string, { value: unknown }> = { ...outputs };
      delete partial[name];
      expect(() => buildRuntimeConfig(partial, 'dev')).toThrow();
    },
  );

  it('leaves config.json out when there is no configuration, even a local copy', async () => {
    const order = (await load())
      .planUploads([...built, 'config.json'], { includeConfig: false })
      .map((upload) => upload.file);
    expect(order).not.toContain('config.json');
    expect(order.at(-1)).toBe('index.html');
  });

  // A browser refuses a font or picture that is served as the wrong kind of file.
  it.each([
    ['assets/dove-abc123.svg', 'image/svg+xml', 'public, max-age=31536000, immutable'],
    ['assets/montserrat-abc123.woff2', 'font/woff2', 'public, max-age=31536000, immutable'],
    ['favicon.svg', 'image/svg+xml', 'no-cache'],
    ['licenses/montserrat-OFL.txt', 'text/plain; charset=utf-8', 'no-cache'],
    ['manifest.webmanifest', 'application/manifest+json', 'no-cache'],
    ['icons/app-192.png', 'image/png', 'no-cache'],
  ])('uploads %s as %s', async (file, contentType, cacheControl) => {
    const commands: string[][] = [];
    (await load()).publishWeb({
      environment: 'dev',
      distDir: '/build',
      files: ['index.html', file],
      outputs: { web_bucket: { value: 'example-web' }, distribution_id: { value: 'EXAMPLE' } },
      writeConfig: () => '/tmp/config.json',
      aws: (args) => {
        commands.push(args);
        return 0;
      },
      log: () => {},
    });
    const upload = commands.find((args) => args[2] === `/build/${file}`) ?? [];
    expect(upload[upload.indexOf('--content-type') + 1]).toBe(contentType);
    expect(upload[upload.indexOf('--cache-control') + 1]).toBe(cacheControl);
  });
});
