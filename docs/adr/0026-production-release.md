# ADR 0026: How production is released

- **Status**: Accepted (approved by the owner on 2026-12-22)
- **Date**: 2026-12-22
- **Detail**: [release contract](../../specs/014-production/contracts/release.md), research R3 and R5 to R8

## Context

Dev is released on every merge, can skip its browser tests, prints its plan in public, and has an override for losing
data ([ADR 0016](0016-owner-override-for-releases-that-lose-data.md)). Production must change only when the owner
decides, and only to what dev fully tested. Saved bundles expire after 7 days.

## Decision

1. A workflow of its own, started only by the owner, by hand, for one commit of `main`.
2. GitHub's record of the dev release is the proof: checks and browser tests both succeeded in the same attempt.
3. Dev keeps the bundle it tested. Production runs that bundle, and keeps for good each one it has released.
4. The plan is made in the environment `prod-plan`, saved privately, and read by the owner. Applying waits for approval
   in the environment `prod`, which administrators cannot bypass. Both exist before the roles that trust them.
5. The guard has no override, and also refuses switching off backups, file versions, or deletion protection.
6. Putting back a version is the same release with an older commit. A number that only goes up refuses versions that
   can no longer run.

## Consequences

- An emergency fix needs a full dev run first. Putting back the previous version does not.
- A `[fast ci]` version can be released to production only after a full run, which is possible while it is the newest.
- A wanted change that replaces a protected resource needs a change of the guard by pull request.
- The kept bundles cost about USD 0.02 a month.

## Alternatives

One workflow for both environments; building again at release; a Git tag as the trigger; GitHub's artifact storage.
