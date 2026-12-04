# ADR 0015: People sign in only through Cognito's pages

- **Status**: Accepted (approved by the owner on 2026-12-01)
- **Date**: 2026-11-30

## Context

The web client must not let its tokens change a user's email address, because the approved
list is checked only at sign-up. The client's OAuth scopes (`openid email`) do not allow
that. Cognito also has a second way in: signing in by calling its API. If a client's
allowed API flows are left empty, Cognito turns on API sign-in, and AWS describes
`aws.cognito.signin.user.admin`, the scope for changing one's own account, as authorizing
those self-service operations. That API sign-in tokens carry it is from general knowledge;
the pages checked do not say so.

## Decision

The client's only API flow is refreshing a token (`ALLOW_REFRESH_TOKEN_AUTH`). Passwords are
entered only on Cognito's managed login pages.

## Consequences

- Browser tests (Playwright) sign in through the pages, as people do.
- The load test (k6) cannot get a token by sending a password to the API. It will need a
  token from a browser sign-in. Settle this when the load test is written (T107).
  Update, 2026-12-04: load testing was removed (constitution 2.0.0), so this is moot.
- **Not yet proven**: that managed login sign-in works with only this flow. The AWS pages
  checked do not say. Confirm it with the first sign-in after release (T070).

## Alternatives

Also allowing password sign-in through the API: simpler load testing, but any user could get
a token that changes their email address.
