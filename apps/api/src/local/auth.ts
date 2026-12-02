// LOCAL ONLY. The build refuses to put anything in this folder into a Lambda bundle.
//
// Locally there is no API Gateway, so the server checks sign-in tokens itself, applying
// the same rules the gateway does in AWS: signature, issuer, time limits, app client, and
// the "openid" scope. It uses Hono's built-in JWKS code. A "JWKS" is the list of public
// keys a sign-in service publishes so that others can check its signatures.
//
// There is no way to skip the check.
import { verifyWithJwks } from 'hono/jwt';
import type { webcrypto } from 'node:crypto';
import type { Authenticate } from '../lib/app.ts';
import { identityFromClaims } from '../lib/identity.ts';

export type LocalAuthOptions = {
  issuer: string;
  clientId: string;
} & ({ jwksUri: string; keys?: never } | { keys: webcrypto.JsonWebKey[]; jwksUri?: never });

export function createLocalAuthenticate(options: LocalAuthOptions): Authenticate {
  return async (c) => {
    const token = /^Bearer (\S+)$/i.exec(c.req.header('authorization') ?? '')?.[1];
    if (!token) return null;

    let claims;
    try {
      claims = await verifyWithJwks(token, {
        ...(options.jwksUri !== undefined
          ? { jwks_uri: options.jwksUri }
          : { keys: options.keys as NonNullable<Parameters<typeof verifyWithJwks>[1]['keys']> }),
        verification: { iss: options.issuer },
        // Only the public-key method Cognito uses. This refuses unsigned tokens and tokens
        // signed with a shared secret.
        allowedAlgorithms: ['RS256'],
      });
    } catch (error) {
      // Hono's names for a bad token all start with "Jwt". Anything else, such as being
      // unable to fetch the keys, is a failure of the server and must not look like one
      // of the caller. The error is not passed on: its message can contain the token.
      if (error instanceof Error && error.name.startsWith('Jwt')) return null;
      throw error;
    }

    // Hono checks the expiry time only when a token has one, so require it.
    if (typeof claims.exp !== 'number') return null;
    if (claims.client_id !== options.clientId) return null;
    if (typeof claims.scope !== 'string' || !claims.scope.split(' ').includes('openid')) {
      return null;
    }
    return identityFromClaims(claims);
  };
}
