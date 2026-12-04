# ADR 0016: The owner overrides the data guard by starting a release by hand

- **Status**: Accepted (approved by the owner on 2026-12-04)
- **Date**: 2026-12-03

## Context

A release stops if its plan would delete or replace the user pool or a table, unless the
owner starts it with an explicit override
([operations contract](../../specs/001-walking-skeleton/contracts/operations.md)). A release
started by a push takes no input.

## Decision

- `release.yml` can also be started by hand (`workflow_dispatch`) with one box,
  `allow_data_replacement`, off by default.
- The box counts only if the repository owner both started the run and is running it, and
  only on the first attempt. A re-run needs a new start by hand.
- Only `main` is planned or released. The AWS role trust and the `dev` environment also
  refuse other branches.
- The guard runs before the plan is saved, so a stopped release never asks for approval.
- It covers `aws_cognito_user_pool` and `aws_dynamodb_table`, including a resource dropped
  from state while being replaced.

## Consequences

- An overridden release still needs approval in the `dev` environment.
- Anyone with write access can start a release of `main` by hand, without the override.
- The guard does not catch data lost in other ways, such as an in-place change, a deleted
  Parameter Store entry, or the local teardown command.
- It does not lift deletion protection. Where that is on (prod), the apply still fails.
- Pull request previews are not guarded, because a pull request has no way to override.

## Alternatives

- A word in the commit message: anyone who writes the commit could set it, and it stays in
  history.
- A repository variable: it stays on until someone remembers to turn it off.
