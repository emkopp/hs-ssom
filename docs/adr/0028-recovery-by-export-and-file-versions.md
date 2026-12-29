# ADR 0028: Recovery by table export and file versions

- **Status**: Accepted (approved by the owner on 2026-12-22). Changed on 2026-12-29, with the owner's approval, for
  [spec 015](../specs/015-open-sign-up/spec.md): no way to close the site is built, and points 5 to 7
- **Date**: 2026-12-22
- **Detail**: research R12 and R13, [restore](../specs/014-production/contracts/commands.md#restore)

## Context

The owner wants people, courses, and files back as they were at any time in the last 30 days, together, with nothing
kept beyond 35 days. DynamoDB restores a backup only into a **new** table, which would be made outside OpenTofu (II.1).
The files bucket keeps no old versions.

## Decision

1. Production's files bucket keeps old versions for 31 days. Its two tables keep continuous backups for 31 days.
2. An owner command exports both tables as they were at the chosen time into a private recovery bucket, compares them
   with the present, and writes the differences into the existing tables. It brings back old file versions by copying.
3. Nobody gains access by a restore unless the owner says so for that person. Items that expire by themselves, such as
   support sessions, are never brought back.
4. The state before the restore stays in the same history. The way back is a second restore, for 30 days.
5. `people import` on production adds records that are new and have no role, never approved ones. The person gives their
   name and then waits for approval.
6. A restore writes back nothing about a person who gets no record.
7. After each restore the owner runs `people without-account`. It shows the records whose sign-in account is gone, which
   are people who were deleted, and deletes those that the owner confirms. No list of deleted people is kept.

## Consequences

- No AWS resource is made or changed outside a release, so the constitution needs no change for it.
- We own and must test a command that can change all of production's data. It asks for production's name, and it is
  practised once before the spec is closed.
- An export can be up to a minute off, and is not exact for saves made at that moment.
- Nobody should use the site during a restore, and nothing stops them. The owner chooses a quiet hour and tells the
  administrators and teachers. A save made meanwhile is reported and not overwritten.
- What someone deletes on production is really gone only after about a month. Dev is unchanged.

## Alternatives

Restoring to new tables and importing them (needs an amendment); AWS Backup (a new service, and also new tables); daily
copies (not any time); Cognito's own one-day recovery (accounts are outside the spec's scope).
