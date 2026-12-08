# Research: Approval Queue, Roles, and Admin Section

Based on the current code and general knowledge of the AWS services. AWS documentation tools
were not available while planning, so the items under [Unproven](#unproven) are checked
during implementation.

## R1: Where status and roles live

- **Decision**: in a DynamoDB table, read on every protected request. Sign-in tokens only say
  who is calling.
- **Why**: a change must apply within a minute (SC-004). An access token lasts 60 minutes.
- **Rejected**: Cognito groups (stay in the token until it is renewed; no queue, placement,
  or records); a cached copy in each function (delays revocation).

## R2: How the application learns of a new person

- **Decision**: a Cognito *post confirmation* trigger (a function Cognito calls after an
  address is verified) writes the person's record, with the address, once.
- **Why**: the access token has no email address, and this trigger runs only for verified
  addresses. It also runs after a password reset, which the function ignores.
- **Rejected**: the web app sending the ID token (more token handling, and the record would
  depend on the browser); reading Cognito from the API (wider permissions on every request).
- **Failure**: the account is still confirmed if the function fails. An alarm reports it, and
  the owner's import command adds the missing record.

## R3: Accounts that already exist, and the first administrator

- **Decision**: an owner-only command, `npm run people`, with `import` (every confirmed
  account without a record becomes an approved guest) and `make-admin <address>`.
- **Why**: agents and CI cannot read or write user data (II.6, the CI deny policy), and no
  address goes in the repository (FR-015).
- **Consequence**: the first release only records people. Access is enforced by the second,
  after the owner has run the command, so nobody is locked out.

## R4: Where access rules live

- **Decision**: one table of roles and abilities in `packages/shared`, used by the API to
  decide and by the web app to choose what to show.
- **Why**: FR-010 fixes abilities per release, and one source keeps screen and service equal.

## R5: Impersonation

- **Decision**: a server-side session record for the support user, with a 30-minute end. The
  browser never says whom to act as. While it exists, the service answers with the target's
  view, refuses every change except ending the session, and returns no note text.
- **Why**: no tokens for another person, no password, and one place enforces look-only.
- **Rejected**: a header naming the target (easy to misuse); issuing tokens as the member.
- **Consequence**: the session applies to all of that support user's tabs.

## R6: Safe changes

- **Decision**: each change is one DynamoDB transaction: the person (only if its version is
  unchanged), a change record, the request's idempotency key, and, when an administrator is
  added or removed, an administrator counter that may not reach zero.
- **Why**: covers simultaneous decisions, retries (V.1), and the last administrator.
- **Note**: written with conditional `PutItem`, so the existing role boundary needs no change.

## R7: Open sign-up

- **Decision**: remove the pre sign-up check. No CAPTCHA or web firewall.
- **Why**: a web firewall has a monthly charge.
- **Risk to accept**: anyone can make accounts. Cognito's built-in sender has a low daily
  limit, so someone could use it up and stop verification and password reset emails for that
  day. Nothing gives them access. Before prod, revisit with a verified email sender.

## R8: The approved-address table

- **Decision**: stop using it, and keep it. Removing a table needs the owner's release
  override (ADR 0016); it costs nothing meanwhile.

## Unproven

| ID | Item | Checked by |
|----|------|-----------|
| U1 | The post confirmation event carries the account ID and address | Release A, then a new sign-up |
| U2 | CI needs no new permission (new table, indexes, functions, trigger) | Release A's plan and apply |
| U3 | Alarm metrics stay within the free 10 after the swap | Alarm list and the month's cost |
| U4 | Reserved concurrency for two new functions fits the account's limit | Release B's apply |
| U5 | The daily verification email limit, as currently published | Documentation, before release B |

## Checked limits

Checked 2026-12-08.

- Cognito's built-in sender: 50 emails a day per AWS account, not adjustable, resetting at
  09:00 UTC ([Cognito quotas](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html)).
- CloudWatch's free allowance: 10 alarm metrics (standard resolution) and 10 custom metrics
  ([CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/), read through a search
  summary).
