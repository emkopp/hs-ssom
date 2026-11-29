// Runtime configuration that the web app loads from /config.json, as described in
// specs/001-walking-skeleton/contracts/web-and-auth.md. It holds public values only, so
// unknown keys are rejected to stop anything else being published by accident.
import { z } from 'zod';

export const runtimeConfigSchema = z.strictObject({
  region: z.string().min(1),
  userPoolId: z.string().min(1),
  clientId: z.string().min(1),
  authDomain: z.url({ protocol: /^https$/ }),
});

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;
