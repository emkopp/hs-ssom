# ADR 0004: Browser tokens and approved-email enforcement

- **Status**: Accepted (approved by the owner on 2026-11-28). Amended by
  [ADR 0031](0031-keeping-a-sign-in-on-a-device.md) for a person who asks to stay signed in on a device
- **Date**: 2026-11-28
- **Detail**: research R3 and R7;
  [sign-in contract](../specs/001-walking-skeleton/contracts/web-and-auth.md)

## Context

A single-page app must keep users signed in across a refresh, and only approved email
addresses may create accounts, even if the sign-up page is bypassed.

## Decision

- Authorization code flow with PKCE through `oidc-client-ts`, with no client secret.
- Tokens in `sessionStorage`. Access and ID tokens last 60 minutes, refresh 7 days.
- A Cognito pre sign-up function checks the approved list. The app client cannot change a
  user's email.

## Consequences

- Closing the tab clears the tokens.
- Script injected into the page could read them. Text-only rendering, a strict Content
  Security Policy, and no third-party scripts reduce this risk.
- Sign-out revokes the refresh token, but a copied access token works until it expires.

## Alternatives

AWS Amplify client libraries; `localStorage`; server-side sessions with cookies.
