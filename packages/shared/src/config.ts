// Runtime configuration that the web app loads from /config.json, as described in
// docs/specs/001-walking-skeleton/contracts/web-and-auth.md. It holds public values only, so
// unknown keys are rejected to stop anything else being published by accident.
import { z } from 'zod';

/**
 * Whether people may make their own accounts (docs/specs/014-production/contracts/sign-up.md). The
 * service enforces it; this only tells the pages what to show.
 */
export const signUpSchema = z.enum(['open', 'closed']);

export type SignUp = z.infer<typeof signUpSchema>;

/**
 * Which copy of the site this is (docs/specs/015-open-sign-up/plan.md, D1). One build runs in
 * both, so the pages learn it at run time. It changes only what they show.
 */
export const environmentSchema = z.enum(['dev', 'prod']);

export type Environment = z.infer<typeof environmentSchema>;

export const runtimeConfigSchema = z.strictObject({
  region: z.string().min(1),
  userPoolId: z.string().min(1),
  clientId: z.string().min(1),
  authDomain: z.url({ protocol: /^https$/ }),
  signUp: signUpSchema,
  environment: environmentSchema,
});

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;
