// Turns the "claims" (facts) of an already verified sign-in token into the caller's
// identity. Checking the signature happens first: API Gateway does it in AWS, and
// src/local/auth.ts does it locally. Only a verified token may be passed in here.
import type { Identity } from './app.ts';

export function identityFromClaims(claims: unknown): Identity | null {
  if (typeof claims !== 'object' || claims === null) return null;
  const { sub, username, token_use: tokenUse } = claims as Record<string, unknown>;
  // An ID token describes the user to the web app. Only an access token may call the API.
  if (tokenUse !== 'access') return null;
  // "sub" is the user's permanent ID. It owns the notes.
  if (typeof sub !== 'string' || sub === '') return null;
  return { userId: sub, ...(typeof username === 'string' && username ? { username } : {}) };
}
