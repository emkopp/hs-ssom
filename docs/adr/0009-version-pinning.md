# ADR 0009: Version pinning

- **Status**: Accepted (confirmed by the owner on 2026-11-28)
- **Date**: 2026-11-28

## Context

The constitution requires pinned provider and module versions (II.4). Several packages had
releases only days or hours old, and a required tool had a recent supply-chain compromise.

## Decision

- Pin exact versions of npm packages, tools, providers, and images. Pin images by digest and
  GitHub Actions by commit.
- Choose the newest stable release that is at least 7 days old. For npm, install with
  `--before` so the same cutoff covers indirect dependencies.
- Hold TypeScript at 6.0.x until `typescript-eslint` supports 7.

## Consequences

- Less exposure to a freshly published malicious release. It does not remove that risk.
- Updates are manual. An urgent security fix may justify a newer release; record why.

## Alternatives

Always take the latest release; version ranges with only a lock file; an automated update
service.
