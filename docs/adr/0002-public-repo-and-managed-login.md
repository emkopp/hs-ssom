# ADR 0002: Public repository and Cognito managed login

- **Status**: Accepted (owner's decisions)
- **Date**: 2026-11-28

## Context

The project needs enforced merge checks and a human release step. GitHub's documentation
limits required reviewers on Free, Pro, and Team plans to public repositories. The spec also
asked that sign-up not reveal existing accounts, which Cognito does when email is the
username.

## Decision

1. Host the code in a public GitHub repository on the Free plan.
2. Use Cognito managed login pages with email as the username.

## Consequences

- Code, specs, pull requests, and CI logs are public. Private values must stay out of them.
- Sign-up may reveal that an approved address is already registered. The spec was updated.
  Sign-in and password reset still do not reveal it.
- Much less sign-in code, and passwords never pass through application code.

## Alternatives

- Private repository on a paid plan, or private and free with weaker release control.
- Custom sign-in pages with a hidden random username.
