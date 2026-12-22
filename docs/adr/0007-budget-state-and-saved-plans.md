# ADR 0007: Budget, OpenTofu state, saved plans, and previews

- **Status**: Accepted (approved by the owner on 2026-11-28)
- **Date**: 2026-11-28
- **Detail**: research R10 and R11;
  [operations contract](../../specs/001-walking-skeleton/contracts/operations.md)

## Context

The budget must exist first, state must be remote and locked, the repository is public, and
a human must approve what is applied.

## Decision

- A monthly USD 1 budget that excludes credits and refunds, with actual and forecast alerts.
  (Since [spec 014](../../specs/014-production/plan.md) the amount is USD 5, for both
  environments.)
- One bootstrap root in which everything depends on the budget. It starts with local state,
  then moves state to S3. S3 native locking, with no lock table.
- Saved release plans are kept in the private state bucket, not as public CI artifacts.
- Pull requests preview `dev`, and also `infra/bootstrap` when it changes, using a
  read-only role without a state lock. `prod` is only validated until it is deployed.

## Consequences

- The approved plan is the one applied.
- Bootstrap changes can be reviewed before merge.
- Code on a pull request from this repository could read bootstrap state, including the
  alert email. Public logs could reveal setup resource names and permissions. Forks get no
  AWS access.
- There is no bootstrap preview before first-time setup.
- Forecast alerts need billing history before they are useful.

## Alternatives

A budget that includes credits; a DynamoDB lock table; public plan artifacts; previewing
bootstrap changes only on the owner's machine.
