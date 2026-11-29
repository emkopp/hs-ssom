// Loads /config.json at run time, so one build works in every environment.
import { runtimeConfigSchema, type RuntimeConfig } from '@hs-ssom/shared';
import { queryOptions } from '@tanstack/react-query';

export class ConfigError extends Error {
  override name = 'ConfigError';
  /** "missing": the file could not be fetched. "invalid": it is not a valid configuration. */
  readonly reason: 'missing' | 'invalid';

  constructor(reason: 'missing' | 'invalid') {
    super(`Runtime configuration is ${reason}.`);
    this.reason = reason;
  }
}

export async function loadRuntimeConfig(fetchFn: typeof fetch = fetch): Promise<RuntimeConfig> {
  let response: Response;
  try {
    response = await fetchFn('/config.json', { cache: 'no-store' });
  } catch {
    throw new ConfigError('missing');
  }
  if (!response.ok) throw new ConfigError('missing');

  // The error deliberately leaves out the file's contents.
  const body: unknown = await response.json().catch(() => undefined);
  const parsed = runtimeConfigSchema.safeParse(body);
  if (!parsed.success) throw new ConfigError('invalid');
  return parsed.data;
}

// TanStack Query keeps the result: the configuration is fetched once per page load.
export const runtimeConfigQuery = queryOptions({
  queryKey: ['runtime-config'],
  queryFn: () => loadRuntimeConfig(),
  staleTime: Infinity,
  gcTime: Infinity,
  retry: false,
});
