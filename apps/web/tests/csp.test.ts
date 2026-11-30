// The site's Content Security Policy forbids evaluating text as code. Zod can try to do
// that to speed up validation, which the browser would block and report.
//
// Zod decides this when a schema is created, so the setting must be loaded before any
// module that creates one. The imports below keep that order, as main.tsx does.
import '../src/lib/csp.ts';
import { runtimeConfigSchema } from '@hs-ssom/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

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
      }).success,
    ).toBe(true);
    expect(z.object({ name: z.string() }).safeParse({ name: 'x' }).success).toBe(true);
    expect(blocked).not.toHaveBeenCalled();
  });
});
