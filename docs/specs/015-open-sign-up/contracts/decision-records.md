# Text for the Decision Records

On 2026-12-29 the owner approved what these three records need, and then the exact text below. Each
is written into its record by the pull request named, and not before. The dates marked (date) are the days of approval.

Approved on: 2026-12-29, in the owner's words: "yes, approve all three and build steps 1 and 2 to dev".

## ADR 0028, with pull request 1

**Status** becomes:

> Accepted (approved by the owner on 2026-12-22). Changed on (date), with the owner's approval, for
> [spec 015](../specs/015-open-sign-up/spec.md): no way to close the site is built, and points 5 to 7

**Decision**, point 5 becomes, and 6 and 7 are new:

> 5. `people import` on production adds records that are new and have no role, never approved ones. The person gives their
>    name and then waits for approval.
> 6. A restore writes back nothing about a person who gets no record.
> 7. After each restore the owner runs `people without-account`. It shows the records whose sign-in account is gone, which
>    are people who were deleted, and deletes those that the owner confirms. No list of deleted people is kept.

**Consequences**, "Nobody may use the site during a restore. Spec 015 must add a way to close it." becomes:

> - Nobody should use the site during a restore, and nothing stops them. The owner chooses a quiet hour and tells the
>   administrators and teachers. A save made meanwhile is reported and not overwritten.

## ADR 0031, with pull request 2

**Status** gets, at its end:

> **Changed on (date)**, with the owner's approval, for [spec 015](../specs/015-open-sign-up/spec.md): on production,
> administrators and support staff are not offered to stay signed in

**Decision**, a new point after 14:

> 15. On production, the pages do not offer administrators and support staff to keep their sign-in, and stop keeping one when
>     its owner has become staff and opens the site. This is a rule of the pages. Cognito's 7 days are one setting for
>     everyone, so it protects against a lost phone, not against a staff member who wants to get around it. Dev is unchanged.

**Before Production**: the second sentence, and the start of the third, become:

> [Spec 015](../specs/015-open-sign-up/spec.md#staying-signed-in-for-staff) decided about administrators and support staff:
> not on production. A stronger way needs its own spec and record, which also decides on:

## ADR 0029, with the opening

**Status** gets, at its end:

> Since (date), sign-up on production is open ([spec 015](../specs/015-open-sign-up/spec.md)). Closed stays as the way back

**Decision**, point 1 becomes:

> 1. Each environment has one setting, open or closed. Production was closed until spec 015 opened it, and can be closed
>    again by the same setting.

**Consequences**, the first point becomes:

> - Opening and closing is one setting. The alarm for sign-up records follows it.
