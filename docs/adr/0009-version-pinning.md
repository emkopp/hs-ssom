# ADR 0009: Version pinning

- **Status**: Accepted (confirmed by the owner on 2026-11-28; amended the same day at the
  owner's request to remove the waiting period for tools)
- **Date**: 2026-11-28

## Context

The constitution requires pinned provider and module versions (II.4). Several packages had
releases only days or hours old, and a required tool had a recent supply-chain compromise.

## Decision

- Pin exact versions of npm packages, tools, providers, and images. Pin images by digest and
  GitHub Actions by commit.
- Developer tools (Node.js within major version 24, OpenTofu, tflint, Trivy, k6, and the
  container runtime): use the newest stable release, with no minimum age. Check published
  security advisories when choosing a version.
- npm packages, providers, container images, and GitHub Actions: choose the newest stable
  release that is at least 7 days old. For npm, install with `--before` so the same cutoff
  covers indirect dependencies.
- Hold TypeScript at 6.0.x until `typescript-eslint` supports 7.

## Consequences

- Tools get fixes sooner, but have no waiting period in which a malicious release could be
  noticed. Download them from official sources and verify them where possible.
- For the other dependencies, the waiting period reduces exposure to a freshly published
  malicious release. It does not remove that risk.
- Updates are manual. An urgent security fix may justify a newer release of a dependency
  that has the waiting period; record why.

## Alternatives

Always take the latest release; version ranges with only a lock file; an automated update
service.
