# ADR 0019: Roles in the database, open sign-up, and look-only support sessions

- **Status**: Accepted (approved by the owner on 2026-12-08)
- **Date**: 2026-12-08
- **Detail**: [research](../../specs/004-roles-and-admin/research.md)

## Context

Sign-up is limited to addresses the owner approves by command. The school wants anyone to
sign up and an administrator to approve them, with roles, and support staff who can see what
a member sees.

## Decision

- Sign-up is open. A new account has no access until approved. This replaces the
  approved-address check of ADR 0004.
- Status and roles are stored in DynamoDB and read on every protected request. Abilities per
  role are fixed in code.
- Support uses a server-side, 30-minute, look-only session that never shows note text.

## Consequences

- One extra read on each protected request.
- A role change applies at once, although sign-in tokens last 60 minutes.
- Strangers can create accounts and can use up the day's verification emails.

## Alternatives

Cognito groups for roles; keeping the approved list as well as a queue; support signing in as
the member.
