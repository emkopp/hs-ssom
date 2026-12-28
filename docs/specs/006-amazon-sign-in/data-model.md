# Data Model: Sign In with Amazon

No new table or index. Two new kinds of item in the existing people table (spec 004), and
two new change record actions.

## Person (unchanged)

`PERSON#<userId>` / `PROFILE`, as in spec 004. `userId` is the account's permanent ID in
Cognito. For someone who joined with Amazon it is the federated profile's ID; for a linked
person it stays the password account's ID.

A person who joins with Amazon is created only after their address is proven, with status
`new`, or `waiting` when Amazon's name passes the existing name rules.

## Address reservation (new)

Says that an address belongs to an account with no password.

| Field | Value |
|-------|-------|
| `pk` | `ADDRESS#<SHA-256 of the normalized address>` |
| `sk` | `RESERVED` |
| `userId` | The person's ID |
| `createdAt` | Time |

- Written in the same transaction as the person record, only if it does not exist.
- Never written for password accounts, linked or not.
- Normalizing is the existing `normalizeEmail`.

## Link request (new)

Remembers, for 10 minutes, which Amazon sign-in asked to be linked.

| Field | Value |
|-------|-------|
| `pk` | `LINK#<SHA-256 of the link token>` |
| `sk` | `LINK` |
| `providerUserId` | Amazon's ID for the person |
| `providerUsername` | The federated profile's username |
| `email` | The address Amazon gave, normalized |
| `expiresAt` | Seconds; the table's TTL removes it later |
| `usedBy` | The ID of the account it was linked to, once used |

- The token is 32 random bytes. Only its hash is stored.
- Refused when missing, past `expiresAt` (checked in code, because TTL is not immediate), or
  used by another account.
- Using it again for the same account succeeds and changes nothing (V.1).

## Change record (extended)

Two new actions, with the person as their own actor:

| Action | Shown as | When |
|--------|----------|------|
| `joined-with-provider` | Joined with Amazon | The person record is created |
| `link-provider` | Connected Amazon sign-in | Amazon is linked to a password account |

`before` and `after` hold the same standing: neither changes status, roles, or placements.

## In Cognito

| Attribute | Filled from | Use |
|-----------|-------------|-----|
| `custom:provider_email` (new) | Amazon `email` | Shown to the person, then proven (research R3) or matched (R2) |
| `name` | Amazon `name` | A new person's name |
| `identities` | Cognito | Provider name and Amazon's ID |

## States of an Amazon sign-in with no person record

| State | When | What the person can do |
|-------|------|------------------------|
| `password` | A confirmed password account has this address | Sign in with the password and connect |
| `taken` | The address is reserved by another account | Nothing here; sign in as before |
| `code` | Otherwise | Prove the address with a code |
| `no-email` | Amazon gave no address | Nothing; use email sign-up |

None of these has any access.
