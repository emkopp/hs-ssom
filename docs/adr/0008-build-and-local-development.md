# ADR 0008: Build and local development

- **Status**: Accepted (approved by the owner on 2026-11-28)
- **Date**: 2026-11-28
- **Detail**: research R12

## Context

The constitution requires workspaces, esbuild, Vite, Hono on Node, and DynamoDB Local. The
remaining tool and sign-in choices are open.

## Decision

npm workspaces; Node 24 locally and on Lambda; DynamoDB Local in a container. Local sign-in
uses the dev Cognito pool, and the local server verifies tokens with Hono's JWKS
middleware. Automated tests use a throwaway test key.

## Consequences

- No sign-in bypass exists in code that ships to Lambda.
- Local sign-in works only after the dev user pool exists.
- A container runtime is needed.

## Alternatives

pnpm; a fake local sign-in.
