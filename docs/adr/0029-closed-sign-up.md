# ADR 0029: Closed sign-up and the owner's way in

- **Status**: Accepted (approved by the owner on 2026-12-22). It limits
  [ADR 0019](0019-roles-approval-and-support-sessions.md) and [ADR 0021](0021-sign-in-with-amazon.md) on production. Since 2026-12-29, sign-up on production is open
  ([spec 015](../specs/015-open-sign-up/spec.md)). Closed stays as the way back
- **Date**: 2026-12-22
- **Detail**: [sign-up contract](../specs/014-production/contracts/sign-up.md), research R10 and R11

## Context

Production is public, but until spec 015 only the owner may have an account. No name or address of a stranger may be
kept, in logs either. The owner signs in both with a password and with Amazon, and Amazon sends details before the site
can refuse.

## Decision

1. Each environment has one setting, open or closed. Production was closed until spec 015 opened it, and can be closed
   again by the same setting.
2. Closed means: Cognito makes accounts only for administrators; the function before sign-up refuses new accounts from
   Amazon, before they are made, with a fixed text and without logging the person; and the pages say so.
3. The owner's account is made by a command. For Amazon, a command lets one new account with one address in, once,
   within 15 minutes. It is then connected with the password, as on dev.
4. A missing or unknown setting counts as closed.

## Consequences

- Opening and closing is one setting. The alarm for sign-up records follows it.
- Someone refused by Amazon's way leaves a network address in AWS's own activity record, and no name or address as far
  as AWS documents. A trial confirms it before the spec is closed.
- For 15 minutes, another Amazon account that shows the owner's address could be let in instead. It would have no
  rights, and the owner would notice.

## Alternatives

Hiding the buttons only; leaving Amazon out of production; deleting strangers' accounts just after they are made;
opening sign-up for a few minutes for the owner.
