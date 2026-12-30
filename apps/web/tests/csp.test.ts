// The site's Content Security Policy forbids evaluating text as code. Zod can try to do
// that to speed up validation, which the browser would block and report.
//
// Zod decides this when a schema is created, so the setting must be loaded before any
// module that creates one. The imports below keep that order, as main.tsx does.
import '../src/lib/csp.ts';
import { runtimeConfigSchema } from '@hs-ssom/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { PDF_SETTINGS } from '../src/features/courses/pdf-settings.ts';

afterEach(() => vi.unstubAllGlobals());

describe('Content Security Policy compatibility', () => {
  it('validates without ever creating code from text', () => {
    const blocked = vi.fn(function () {
      throw new EvalError('blocked by Content Security Policy');
    });
    vi.stubGlobal('Function', blocked);

    expect(z.config().jitless).toBe(true);
    expect(
      runtimeConfigSchema.safeParse({
        region: 'us-east-2',
        userPoolId: 'example-pool',
        clientId: 'example-client',
        authDomain: 'https://example.auth.us-east-2.amazoncognito.com',
        signUp: 'open',
        environment: 'dev',
      }).success,
    ).toBe(true);
    expect(z.object({ name: z.string() }).safeParse({ name: 'x' }).success).toBe(true);
    expect(blocked).not.toHaveBeenCalled();
  });
});

// The rules themselves are written in OpenTofu. These checks keep them, the PDF reader, and
// the course pages in step (docs/specs/005-course-management, ADR 0020).
const infra = import.meta.glob<string>('../../../infra/{modules/web,envs/*}/main.tf', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const read = (path: string) => infra[`../../../infra/${path}/main.tf`] ?? '';
const sources = import.meta.glob<string>('../src/features/{courses,teach}/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('the security rules for course documents', () => {
  const web = read('modules/web');
  const rules = web.slice(web.indexOf('content_security_policy = join'), web.indexOf('"base-uri'));

  it('are read by these checks', () => {
    expect(web).toContain('content_security_policy = join');
    expect(read('envs/dev')).toContain('module "web"');
    expect(read('envs/prod')).toContain('module "web"');
  });

  it('let workers, and connections to the files bucket, come only from where they should', () => {
    expect(rules).toContain(`"worker-src 'self'"`);
    expect(rules).toMatch(
      /"connect-src \$\{join\(" ", concat\(\["'self'"\], var\.auth_origins, var\.files_origins\)\)\}"/,
    );
  });

  it('still allow no inline code, styles, or addresses made in the browser', () => {
    expect(rules).toContain(`"default-src 'none'"`);
    expect(rules).toContain(`"script-src 'self'"`);
    expect(rules).toContain(`"style-src 'self'"`);
    expect(rules).toContain(`"font-src 'self'"`);
    expect(rules).not.toMatch(/unsafe-|blob:|data:|\*/);
  });

  // docs/specs/010-teach-and-weeks/contracts/api.md "Security headers" (FR-029, ADR 0025).
  it('let pictures come only from the site and its two private buckets', () => {
    expect(rules).toContain(
      `"img-src \${join(" ", concat(["'self'"], var.files_origins, var.shared_origins))}"`,
    );
  });

  // ADR 0032: people's pictures are shown from their bucket, and nothing else reaches it.
  it('name the bucket of shared content for pictures only', () => {
    expect(rules.match(/var\.shared_origins/g)).toHaveLength(1);
    for (const environment of ['dev', 'prod']) {
      expect(read(`envs/${environment}`)).toContain('shared_origins = [module.data.shared_origin]');
    }
  });

  it("let only YouTube's privacy-enhanced player appear in a page, and run none of its code", () => {
    expect(rules).toContain('"frame-src https://www.youtube-nocookie.com"');
    expect(rules.match(/youtube/g)).toHaveLength(1);
    expect(web).toMatch(/referrer_policy = "no-referrer"/);
    expect(web).toContain(`"frame-ancestors 'none'"`);
  });

  it('name no other address than these and the sign-in service', () => {
    expect(rules.replace('https://www.youtube-nocookie.com', '')).not.toMatch(/https?:\/\//);
    for (const environment of ['dev', 'prod']) {
      const main = read(`envs/${environment}`);
      expect(main).toContain('files_origins = [module.data.files_origin]');
    }
  });

  it('is matched by the PDF reader: shapes for fonts, no WebAssembly, no fetching in the worker', () => {
    expect(PDF_SETTINGS).toEqual({ disableFontFace: true, useWasm: false, useWorkerFetch: false });
  });

  it('is not got around by the course pages', () => {
    const files = Object.keys(sources);
    for (const part of ['courses', 'teach']) {
      expect(files.filter((file) => file.includes(`/${part}/`)).length).toBeGreaterThan(5);
    }
    const using = (pattern: RegExp) => files.filter((file) => pattern.test(sources[file] ?? ''));
    expect(
      using(/createObjectURL|new Function\(|eval\(|\.innerHTML|dangerouslySetInnerHTML/),
    ).toEqual([]);
    expect(using(/<iframe|<object|<embed/)).toEqual(['../src/features/courses/video.tsx']);
  });
});
