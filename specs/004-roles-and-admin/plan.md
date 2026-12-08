# Implementation Plan: Approval Queue, Roles, and Admin Section

**Branch**: `004-roles-and-admin` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

## Summary

Keep each person's status and roles in a new table that the API reads on every protected
request. Sign-up opens to anyone; a new account waits for an administrator. Add an admin
section, classes and year levels, and look-only support sessions. Delivered in five releases.
The owner approved [ADR 0019](../../docs/adr/0019-roles-approval-and-support-sessions.md)
and the [text changes](contracts/pages-and-text.md) on 2026-12-08.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js 24, React 19; OpenTofu 1.13

**Primary Dependencies**: existing ones only (Hono, Zod, AWS SDK, TanStack Router and Query)

**Storage**: one new DynamoDB table ([data model](data-model.md))

**Testing**: Vitest (unit, web, contract, integration on DynamoDB Local), Playwright

**Target Platform**: dev only

**Project Type**: web application in the existing monorepo

**Performance Goals**: access changes apply within 1 minute; the access check adds one read

**Constraints**: cost before credits at most USD 1 a month; no new service; CI never reads or
writes user data

**Scale/Scope**: tens to hundreds of people

## Constitution Check

| Rule | Result |
|------|--------|
| I. Cost | Pass: [cost impact](#cost-impact). Nothing always-on |
| II. Infrastructure as code | Pass: all in OpenTofu. People commands are owner-only |
| III. Fixed stack | Pass: no new framework, database, or service |
| IV. DynamoDB | Pass: patterns in the spec; keys and indexes in the data model; no `Scan` |
| V. Resilience | Pass: idempotent transactions, alarms, failure modes below |
| VI. Security | Pass: server-side checks on every route; per-function permissions |
| VII. Testing | Pass: [test strategy](#test-strategy) |
| VIII. Workflow | Pass: ADR 0019 and text approved 2026-12-08 |
| IX. Plan contents | Pass: all ten sections below |

Re-checked after design: unchanged.

New conventions (VIII.7): a *post confirmation trigger* is a function Cognito calls after an
address is verified. A *global secondary index* is a second way to query a table. An
*optimistic lock* writes only if the item's version is the one that was read.

## Project Structure

```text
specs/004-roles-and-admin/   # plan, research, data-model, quickstart, contracts/
packages/shared/src/         # people.ts, access.ts (roles and abilities), error codes
apps/api/src/
├── data/people.ts
├── lib/                     # access check used by every route group
├── routes/me/, routes/admin/
└── triggers/post-confirmation/
apps/web/src/features/       # account/, admin/, support/
scripts/people.ts            # owner only
infra/modules/data|auth|api|monitoring/
```

## Releases

| Release | Delivers | Owner step after |
|---------|----------|------------------|
| A | Table, post confirmation trigger, `people` command, `GET /api/me`. Nothing enforced | Import accounts; make the first administrator |
| B (story 1) | Access check, account page, queue, open sign-up | Approve a test sign-up |
| C (story 2) | Roles, suspension, member list, change records | Quickstart |
| D (story 3) | Classes, years, placements | Quickstart |
| E (story 4) | Support sessions | Quickstart |

Release B MUST NOT be merged until release A's import has run, or existing members lose
access.

## Access patterns

[Spec](spec.md#access-patterns), mapped in the [data model](data-model.md#access-patterns).

## Data model

[Data model](data-model.md): table `people`; indexes `byQueue`, `byStatus`, `byEmail`.

## API contract

[API](contracts/api.md) and [roles and abilities](contracts/access.md).

## Infra changes

| Module | Change |
|--------|--------|
| `data` | `people` table with three indexes and time-to-live; deletion protection as the other tables |
| `auth` | Add the post confirmation function (A); remove the pre sign-up function (B) |
| `api` | `people` (A) and `admin` (B) functions, routes, invoke permissions; notes gets the table name |
| `monitoring` | Swap the sign-up alarm (B) |

| Function | Memory | Timeout | Reserved concurrency | Why |
|----------|--------|---------|----------------------|-----|
| `people` | 256 MB | 5 s | 10 | Same as notes: the smallest that keeps cold starts short |
| `admin` | 256 MB | 5 s | 5 | Few administrators |
| `post-confirmation` | 256 MB | 5 s | none | Cognito waits at most 5 seconds |

`infra/bootstrap` needs no change (to be proven, U2). The approved-address table stays
([research R8](research.md#r8-the-approved-address-table)). The release guard already
protects the new table.

## IAM changes

| Role | Permissions |
|------|-------------|
| post-confirmation | `PutItem` on `people` |
| people | `GetItem`, `PutItem` on `people` |
| admin | `GetItem`, `Query`, `PutItem`, `DeleteItem` on `people` and its indexes |
| notes (added) | `GetItem` on `people` |

All within the existing permissions boundary. No wildcard actions. No function can change
Cognito users.

## Observability

- The same structured logs, correlation IDs, and tracing. Logs carry account IDs, never
  names or addresses (FR-021).
- Release B replaces the sign-up alarm (2 metrics) with `sign-up-record-errors` (the new
  function's errors) and `people-failures` (a `PeopleOperationFailure` metric from the
  `people` and `admin` functions). The total stays at the free 10.
- A failed access check in notes counts as a note failure. The API 5xx alarm covers crashes.

## Cost impact

| Scenario | Expected added cost per month |
|----------|-------------------------------|
| Idle | USD 0: on-demand table, no always-on part |
| Light load (spec volumes) | Under USD 0.10: a few thousand reads and writes, function time, log lines |

Estimates from general pricing knowledge, not a fresh price check. Alarm metrics stay at 10.
Open sign-up lets strangers add requests; the API's existing rate limit and the functions'
concurrency caps bound the load.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| People table unavailable or throttled | Access is refused with a retry message; never allowed by default |
| Cold start | One more small read; same function size as today |
| Concurrency reached | `429`; the web app offers a retry |
| Two administrators decide at once | Version check; the second gets `conflict` and sees the result |
| Trigger fails | Alarm; the account has no access until the import command adds it |
| Many fake sign-ups | No access gained; queue is paged; daily email limit may be used up ([R7](research.md#r7-open-sign-up)) |
| Member list at thousands | Filtering on one query slows; revisit the indexes |

## Test strategy

- **Unit**: abilities for every role and status (SC-003), state changes, last administrator.
- **Contract**: every route against the shared schemas, including each refusal.
- **Integration** (DynamoDB Local): transactions, simultaneous changes, retries, indexes.
- **Web**: pages per status and ability; the session banner.
- **Release browser tests**: the two test users are imported guests: notes still work and
  `/api/admin` refuses them. No administrator test user, because pull request code can read
  test passwords (ADR 0014) and an administrator can read people's details. Admin screens are
  tested locally and by the owner.
- Local development: the local server creates a record for its signed-in user, and a
  local-only command makes it an administrator.

## Rollback

- A, C, D, E: revert and release. Records stay and are ignored.
- B: do not revert it whole. That removes the access check, so waiting and declined accounts
  could use notes. To stop new sign-ups, release only the old approved-address check again,
  and fix other faults forward.
- After a teardown, people records are lost: run `import` and `make-admin` again. The test
  users must be approved before a release's browser tests can pass.

## Complexity Tracking

None.
