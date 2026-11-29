# ADR 0012: Bootstrap script and release automation

- **Status**: Accepted (confirmed by the owner on 2026-11-29)
- **Date**: 2026-11-29
- **Builds on**: [ADR 0007](0007-budget-state-and-saved-plans.md)

## Context

Writing the bootstrap script, publishing script, and workflows required choices that the
plan did not cover.

## Decision

- **Explicit bootstrap mode** (`first-time` or `update`), not guessed from what is on
  disk.
- **Bootstrap refuses** CI, non-interactive use, extra `TF_*` settings, long-lived access
  keys, and Git-ignored OpenTofu files that would be applied without review. It applies
  only the saved plan that was shown.
- **Shared checks** live in one reusable workflow, so pull requests and releases run the
  same ones.
- **Saved release**: the plan and build are one archive in the private state bucket. The
  plan job passes its checksum directly to the release job, which verifies it before use.
- **Role identifiers and settings are GitHub secrets**; the deploy role only as a `dev`
  environment secret.
- **Jobs with AWS access install packages without install scripts**, and caches are off.
- **Trivy** is downloaded as an exact binary and checked against a checksum, instead of
  using its GitHub Action.
- **Publishing uses the AWS CLI**, copying files one at a time. It never deletes.

## Consequences

- The release applies the plan that was shown, with the build it was made from.
- The checksum is only as trustworthy as the plan job that produced it.
- Old web files collect in the bucket until teardown.
- Publishing needs the AWS CLI, which the workflow expects the GitHub runner to provide.
- Code on a pull request from this repository still runs with the read-only plan role.

## Alternatives

Detecting the mode automatically; public workflow artifacts for plans; planning again at
release time; the Trivy action; the AWS SDK for uploads; `s3 sync --delete`.
