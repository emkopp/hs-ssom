# ADR 0005: HTTP API behind the site's address

- **Status**: Accepted (approved by the owner on 2026-11-28)
- **Date**: 2026-11-28
- **Detail**: research R4

## Context

The constitution allows an HTTP API or a Lambda Function URL. The web app needs a protected
API with limited code.

## Decision

An API Gateway HTTP API with a JWT authorizer requiring the `openid` scope, reached through
CloudFront at `/api/*`. The API also checks `token_use = access`. A CloudFront Function
rewrites page paths to `index.html`.

## Consequences

- One HTTPS origin, so no CORS setup.
- The gateway rejects unauthenticated calls before Lambda runs and can throttle.
- The gateway's own address stays reachable but needs the same token.
- HTTP APIs have no gateway X-Ray tracing.

## Alternatives

A Function URL (more token and throttling code); a REST API (more cost, unused features);
CloudFront error pages for page paths (would also rewrite API errors).
