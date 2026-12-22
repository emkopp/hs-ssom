# ADR 0027: Separating production from dev in one AWS project

- **Status**: Accepted (approved by the owner on 2026-12-22). It changes the accepted limits of
  [ADR 0011](0011-infrastructure-foundations.md)
- **Date**: 2026-12-22
- **Detail**: [access contract](../../specs/014-production/contracts/access.md), research R2, R4, and R5

## Context

Both environments share one AWS project. Pull requests read the shared bootstrap's state and can read any user pool's
provider secret. Dev's release role can change every HTTP API in the Region and some CloudFront settings, because their
IDs are random. Constitution II.5 wants a plan on every pull request, and the owner wants production's stored settings
out of their reach.

## Decision

1. Production's boundary, roles, and certificate come from `infra/bootstrap/prod`, with a state that no CI role can
   read. One module writes the rules for both environments.
2. Rights are limited by name, then by tag. For what neither covers, a policy that **denies** by ID stands between
   each environment's CI roles and the other environment. The IDs stay in production's bootstrap state.
3. Pull requests plan production from an empty state, with stand-ins for its secrets. The plan against the real state
   is made in the release and shown before approval. The owner confirmed that this is what II.5 asks for.
4. What AWS does not let us rule out is listed in the access contract. The owner accepts it before the first release.

## Consequences

- A pull request shows that production's configuration works, not what it would change. A replacement is seen only in
  the release, where the guard refuses it.
- The fence around production exists only after its first release and one more bootstrap run.
- After a dev rebuild, the owner runs production's bootstrap again.
- The separation is proven in two parts: real attempts by dev's roles, with only what they can find themselves, and
  AWS's policy simulator on the owner's computer for the rest. So the IDs still go nowhere else (research R15).
- Shared limits remain: 50 sign-in emails a day, request rates, and a spend limit that pauses the project.

## Alternatives

A second AWS project (the owner decided on one); production's roles in the shared bootstrap; limits by tag alone, which
dev's right to set tags could undo; no plan of production on pull requests, which needs a constitution amendment.
