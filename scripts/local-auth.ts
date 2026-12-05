// The local API's sign-in settings, taken from the web app's config.json, so that the two
// always use the same user pool. "npm run status -- dev" writes that file.
import { runtimeConfigSchema } from '@hs-ssom/shared';
import { WEB_CONFIG } from './status.ts';

type Env = Record<string, string | undefined>;

/**
 * The environment to start the local API with. Settings already in it win. `configText`
 * is undefined when there is no config.json.
 */
export function localAuthEnv(
  env: Env,
  configText: string | undefined,
): { env: Env; warning?: string } {
  if (env.AUTH_ISSUER || env.AUTH_CLIENT_ID || configText === undefined) return { env };

  let parsed: unknown;
  try {
    parsed = JSON.parse(configText);
  } catch {
    parsed = undefined;
  }
  const config = runtimeConfigSchema.safeParse(parsed);
  if (!config.success) {
    return { env, warning: `${WEB_CONFIG} is not valid, so local sign-in is not set up.` };
  }

  const { region, userPoolId, clientId } = config.data;
  return {
    env: {
      ...env,
      AUTH_ISSUER: `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`,
      AUTH_CLIENT_ID: clientId,
    },
  };
}
