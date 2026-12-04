# Implementation Plan: Walking Skeleton

**Branch**: `001-walking-skeleton` | **Date**: 2026-11-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-walking-skeleton/spec.md`

## Summary

A signed-in user adds, lists, and deletes private notes. A React single-page app is served
from a private S3 bucket through CloudFront. CloudFront also forwards `/api/*` to an API
Gateway HTTP API, which checks the Cognito token and calls one Hono function that uses
DynamoDB. A pre sign-up function enforces the approved email list. OpenTofu defines
everything; GitHub Actions releases `dev` after a merge and the owner's approval.

```text
Browser ──HTTPS──> CloudFront ──/*──────> S3 (private, web files)
   │                   └────/api/*──> HTTP API (JWT check) ──> Lambda notes ──> DynamoDB notes
   └──HTTPS──> Cognito managed login ──> Lambda pre-signup ──> DynamoDB approved-emails

EventBridge Scheduler ──> Lambda probe ──> checks pages
Logs and metrics ──> CloudWatch alarms ──> SNS email
```

Design reasons are in [research.md](research.md); decisions are recorded in
[docs/adr](../../docs/adr/).

## Technical Context

**Language/Version**: TypeScript (strict); Node.js 24 locally and `nodejs24.x` on Lambda;
OpenTofu 1.12 or later (HCL)

**Primary Dependencies**: React, Vite, TanStack Router, TanStack Query, `oidc-client-ts`,
Hono, Zod, AWS SDK for JavaScript v3, `uuid`, esbuild. Exact versions are pinned in the
first task.

**Storage**: DynamoDB on-demand, two tables

**Testing**: Vitest, DynamoDB Local, contract tests, Playwright, k6, tflint, Trivy

**Target Platform**: current desktop and mobile browsers; AWS us-east-2

**Project Type**: web application in an npm workspaces monorepo

**Performance Goals**: with 10 concurrent users, 95% of note actions within 2 seconds and
under 1% failures; first action after idle within 5 seconds

**Constraints**: USD 0 paid; USD 1 or less per month before credits; HTTPS only; no always-on
resources; all regional resources in us-east-2; no long-lived keys

**Scale/Scope**: up to 10 monthly users, about 100 notes each; 3 pages plus ready-made
sign-in pages

## Constitution Check

Checked against version 1.4.0. The first checks, before research and after design, used
1.2.0. The changes since then are VIII.8 (concise README files) and owner-applied
[later bootstrap changes](contracts/operations.md#later-bootstrap-changes-owner) in II.5.

| Rules | Result | How |
|-------|--------|-----|
| I.1–I.3 | Pass | Cost impact below; none of the restricted resources |
| I.4–I.5 | Pass | Budget first from bootstrap; one-command teardown |
| II.1–II.4 | Pass | All AWS resources in OpenTofu; separate state; pinned and locked |
| II.5–II.6 | Pass by design | Pipeline in contracts, with dev and changed-bootstrap previews; owner-only local steps |
| III.1–III.4 | Pass | Stated stack, HTTP API, Cognito, GitHub OIDC |
| III.5 | Pass | SNS, X-Ray, and EventBridge Scheduler approved in [ADR 0001](../../docs/adr/0001-supporting-aws-services.md) |
| IV.1–IV.7 | Pass | Patterns precede design; no GSI, Scan, or PartiQL in request paths. Two tables instead of one (IV.2 SHOULD), for readability and narrower access |
| V.1 | Pass | Create uses a key; for delete, the note ID is the idempotency key |
| V.2–V.5 | Pass | See Observability and Scaling; tracing starts at Lambda |
| V.6 | Pass by design | k6 for add, list, and delete |
| VI.1–VI.5 | Pass | See IAM changes; two wildcard resources justified |
| VII.1–VII.5 | Pass by design | See Test strategy |
| VIII | Pass | Owner decided repository and sign-in pages; decisions in `docs/adr/`; concise README |
| IX.1–IX.3, IX.5–IX.6 | Pass | Layout below; `prod` defined, not deployed |
| IX.4 | Pass, provisional | Memory values must be confirmed by measurement before done |
| IX.7 | Pass | All ten sections below |

**Gate**: passed, with no violations. "Pass by design" means nothing has been built or
tested.

## Project Structure

### Documentation (this feature)

```text
specs/001-walking-skeleton/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.openapi.yaml
│   ├── web-and-auth.md
│   └── operations.md
└── tasks.md            # created by /speckit-tasks
docs/adr/
```

### Source Code (repository root)

```text
apps/
├── web/                  # React + Vite; src/{routes,features/notes,auth,lib}
│   └── tests/
└── api/
    ├── src/
    │   ├── routes/notes/     # route group: Hono app and Lambda entry
    │   ├── triggers/pre-signup/
    │   ├── jobs/probe/
    │   ├── data/             # DynamoDB access
    │   ├── lib/              # logger, errors, metrics
    │   └── local/            # Node server and local token check; never bundled
    └── tests/{unit,contract,integration}/
packages/shared/          # Zod schemas and types
tests/{e2e,load}/         # Playwright, k6
infra/
├── bootstrap/
├── modules/{data,auth,api,web,monitoring}/
└── envs/{dev,prod}/
scripts/                  # build, publish, destroy, rebuild, emails
└── tests/                # unit tests for scripts
.github/workflows/        # checks (shared), pr, release
```

**Structure Decision**: the IX.1 monorepo using npm workspaces. `prod` calls the same
modules, is validated in CI, and is not planned or applied in this feature.

### Delivery order

1. Workspaces, shared schemas, local checks, CI checks without AWS.
2. Owner first-time setup: repository, budget, state, CI identity. Settle V1–V4 early.
3. Thinnest deployed path: a placeholder page through CI over HTTPS.
4. Auth, approved list, and notes create and list, with their alarms (User Story 1).
5. One story per release: delivery checks, delete, landing page, then rebuild and cost.
6. Final load test, measurements, alarm, security, and cost checks.

## Access patterns

From the [spec](spec.md#access-patterns), which came before any table design.

| ID | Access | Served by |
|----|--------|-----------|
| AP-1 | Create own note (about 100 a month) | Transaction on `notes` |
| AP-2 | List own notes, newest first (about 1,000 a month) | Query on `notes`, descending |
| AP-3 | Delete own note (about 30 a month) | Delete by full key |
| AP-4 | Check an approved email at sign-up | Get on `approved-emails` |
| AP-5 | Owner manages approved emails | Owner command; Scan for listing only |

## Data model (keys, GSIs)

| Table | Partition key | Sort key | GSIs | Extras |
|-------|---------------|----------|------|--------|
| `hs-ssom-<env>-notes` | `userId` | `sk` (`NOTE#id` or `IDEM#key`) | None | TTL on `expiresAt` |
| `hs-ssom-<env>-approved-emails` | `email` | None | None | None |

Full rules: [data-model.md](data-model.md).

## API contract

| Method and path | Success | Notes |
|-----------------|---------|-------|
| `GET /api/notes` | 200 | Newest first; cursor paging, up to 100 |
| `POST /api/notes` | 201 | Requires `Idempotency-Key`; 409 if reused with other text |
| `DELETE /api/notes/{noteId}` | 204 | Same answer whether or not the caller has the note |

All require a Cognito access token. Schema-first Zod definitions in `packages/shared` are
used by the API and web app. Full contract:
[api.openapi.yaml](contracts/api.openapi.yaml); pages and sign-in:
[web-and-auth.md](contracts/web-and-auth.md).

### Functions

Bundled with esbuild as ARM64. One API route group (`notes`); the other two are not API
route groups.

| Function | Memory | Timeout | Why |
|----------|--------|---------|-----|
| `notes` | 256 MB | 5 s | Memory also sets CPU share, which affects cold starts. 5 s matches the idle target. Test 128 MB and keep it if SC-004 passes |
| `pre-signup` | 256 MB | 5 s | Cognito waits 5 s for a trigger, a limit that cannot be changed (AWS docs, 2026-11-30), including a cold start. Test 128 MB |
| `probe` | 128 MB | 10 s | Smallest size; up to four requests run together, each limited to 5 s, leaving margin to report results |

These are starting values, **not yet measured**. Record measurements here before the feature
is done (IX.4).

## Infra changes (OpenTofu modules touched)

All are new.

| Path | Resources |
|------|-----------|
| `infra/bootstrap` | Budget (first; all else depends on it), state bucket (private, encrypted, versioned, HTTPS only, old-version and saved-plan expiry), GitHub OIDC provider, three CI roles, permissions boundary |
| `modules/function` | Used by the three function modules: one function, its role with the permissions boundary, and its log group |
| `modules/data` | Two tables; Parameter Store SecureString entries for two test users, values set by the owner |
| `modules/auth` | User pool (Essentials), prefix domain with unique suffix, managed login branding, public app client, pre sign-up function, its role and log group |
| `modules/api` | HTTP API, JWT authorizer, routes, stage with throttling and access log, `notes` function, role, log groups |
| `modules/web` | Private S3 bucket, CloudFront distribution with OAC and `/api/*` behavior, page-path CloudFront Function, security headers policy |
| `modules/monitoring` | SNS topic and email subscription, alarms, `probe` function, schedule, roles, log group |
| `envs/dev`, `envs/prod` | Wiring, separate backend state keys, environment settings |

- State: bootstrap and each environment use separate keys in the state bucket, with S3
  native locking. A deploy role can change only its own environment's state. The plan
  roles' wider read access is listed under IAM changes.
- `/api/*` disables caching and forwards the `Authorization` header and query string.
- Web files are published by script after apply. It writes `config.json` once the sign-in
  outputs exist ([rules](contracts/web-and-auth.md#runtime-configuration)).
- Log groups are declared in OpenTofu so teardown removes them. The web bucket may be
  emptied automatically at teardown.
- No custom domain, certificate, VPC, or us-east-1 resource is declared. The budget is a
  global service.

### Public repository safeguards

- No email addresses, account IDs, role ARNs, state, plan files, or `.tfvars` values in the
  repository. Ignore local state and tool settings such as `.claude/settings.local.json`
  before the first commit.
- Mark sensitive values in OpenTofu, mask identifiers in CI, and do not upload plan files or
  traces containing tokens as CI artifacts. Playwright traces and videos stay off in CI.
- Fork pull requests get no AWS role or secrets. Do not use `pull_request_target`.
- Pin third-party GitHub Actions to commit hashes. Default workflow permissions are
  read-only.
- Masking is not complete protection: assume resource names in plan output are public.
- Accepted risk ([ADR 0007](../../docs/adr/0007-budget-state-and-saved-plans.md)): code on a
  pull request from this repository could read bootstrap state, including the alert email,
  and previews could reveal setup resource names and permissions.

## IAM changes

All roles are new, per function, and limited to named resources.

| Role | Allowed |
|------|---------|
| `notes` | `Query`, `GetItem`, `PutItem`, `DeleteItem` on the notes table; write its own log streams; send trace data |
| `pre-signup` | `GetItem` on approved emails; own logs; traces |
| `probe` | Own logs; traces. No data access |
| Scheduler | Invoke the probe only |
| `ci-pr-plan` | Read what dev and bootstrap plans need, including dev and bootstrap state. No writes, table items, log contents, or secret decryption, except of the two test-user parameters ([ADR 0014](../../docs/adr/0014-plan-roles-decrypt-test-user-entries.md)) |
| `ci-main-plan` | Same, plus write saved plans and bundles and take the state lock |
| `ci-deploy` | Create and change this project's dev resources, its state, and web files; read saved plans and the two test-user parameters (for post-release tests). No table items |

- **Wildcards**: X-Ray `PutTraceSegments` and `PutTelemetryRecords` need `Resource: "*"`
  because they do not support resource limits. Log permissions end in `:*` to cover streams
  inside one log group. Each gets an inline comment. CI roles will likely need others for
  list and create actions; each needs its own comment.
- **Limits on CI**: every role `ci-deploy` creates must carry the permissions boundary (a
  maximum-permission cap). `ci-deploy` cannot change CI roles, the boundary, the OIDC
  provider, the budget, or bootstrap state.
- **Trust**: exact token subjects only. `ci-pr-plan`: pull requests. `ci-main-plan`: `main`.
  `ci-deploy`: the `dev` environment.
- **Invoke permissions**: the HTTP API may invoke `notes`; only this user pool may invoke
  `pre-signup`.
- **Resource policies**: the web bucket allows only this CloudFront distribution. The SNS
  topic accepts publishing only from this account's alarms.
- **Role switching**: every CI role is denied `sts:AssumeRole`, so a role that CI creates
  cannot be used to escape CI's denials.
- **Boundary scope**: the boundary covers dev resources only. Remaining limits are listed in
  [ADR 0011](../../docs/adr/0011-infrastructure-foundations.md).
- **Owner and agents**: the `hs-ssom` sign-in has full access. II.6 binds agents by rule, not
  by technical enforcement.

## Observability

- **Logs**: one JSON object per line with time, level, function, `correlationId`, trace ID,
  route, status, duration, and database call time. Kept 14 days.
- **Correlation ID**: the API Gateway request ID, in the access log, function logs, error
  bodies, and `x-correlation-id`. Triggers and jobs use the Lambda request ID.
- **Never logged**: tokens, passwords, codes, note text, emails, request bodies, or the
  `Authorization` header. Tests check this.
- **Tracing**: Lambda active tracing on all three functions. HTTP APIs have no gateway
  X-Ray tracing.
- **Custom metrics (6)**: written through structured logs (CloudWatch's embedded metric
  format): `NoteOperationFailure` for add, list, and delete; `ProbeFailure` for landing and
  sign-in pages; `SignUpDenied`.
  They use namespace `HsSsom` and an `Environment` dimension, which alarms must name.
  Functions keep Lambda's text log format so these lines are read.
- **Probe**: every 5 minutes. `landing` checks the home page and that `/api/notes` without a
  token returns 401. `auth-pages` checks the sign-in and forgot-password pages. The requests
  run together with a 5-second limit each, so one slow page cannot stop the other check from
  reporting. Every run reports `ProbeFailure` for each check: 1 for failure, 0 for success.

| Alarm | Flow | Fires when | Metrics counted |
|-------|------|------------|-----------------|
| `landing` | Landing page | Probe failure in 2 of 3 periods, or no data (probe stopped) | 1 |
| `auth-pages` | Sign-in and password reset pages | Failure in 2 of 3 periods | 1 |
| `sign-in-failures` | Sign-in | In 15 minutes, at least 5 failures and over half of attempts fail | 2 |
| `sign-up-errors` | Sign-up | Pre sign-up errors minus expected refusals is above 0 | 2 |
| `note-add-failures` | Add | Any server failure in 5 minutes | 1 |
| `note-list-failures` | List | Same | 1 |
| `note-delete-failures` | Delete | Same | 1 |
| `api-5xx` | All note flows | Any gateway 5xx, which also catches crashes and timeouts | 1 |

The total is 10 alarm metrics, equal to the free allowance. Missing data is normal except
where noted.

**Coverage limits**: password reset alarms see page availability only, **not email delivery
or the code step**. Browser-side script errors and sign-up problems before or after the
trigger are not detected. Repeated wrong passwords can raise the sign-in alarm. A crash or
timeout shows in `api-5xx` without naming the note action; use the logs. The owner accepted
these limits on 2026-11-28, and FR-020 records the reset and sign-up exceptions.

## Cost impact

**Estimate, not a quote.** It uses AWS list prices and allowances seen during planning,
partly for another Region, plus assumed usage. Confirm us-east-2 prices (V9). The account's
plan type and credit details are not recorded in this repository.

| Billable dimension | Idle (probe only) | Light load | Basis |
|--------------------|-------------------|------------|-------|
| HTTP API requests (about 9,000 to 15,000) | about 0.01 | about 0.02 | About USD 1 per million; free allowance is time-limited, so assume billed |
| DynamoDB reads, writes, storage | 0 | under 0.02 | On-demand billed per request; storage in the 25 GB allowance |
| Lambda requests and time | 0 | 0 | Far inside 1 million requests and 400,000 GB-seconds |
| CloudFront requests, transfer, Function | 0 | 0 | Expected inside the always-free allowance |
| S3 web files and state | under 0.03 | under 0.05 | A few MB and few requests |
| Cognito users and email | 0 | 0 | Under 10,000 monthly users; built-in email |
| CloudWatch alarms and metrics | 0 | 0 | 10 alarm metrics, 6 custom metrics |
| CloudWatch Logs | 0 | 0 | Under 5 GB |
| X-Ray, SNS email, Scheduler (about 8,640 runs) | 0 | 0 | Inside free allowances |
| Parameter Store standard, Budget | 0 | 0 | No storage charge expected |
| Load and end-to-end tests | None | under 0.05 | Thousands of requests per run |
| **Total before credits** | **under USD 0.10** | **under USD 0.20** | Target is USD 1 or less |

- **User Story 1 preview (2026-11-30)**: the 39 planned additions add no billable item
  outside this table. So far 8 of the 10 alarm metrics and 4 of the 6 custom metrics are
  used. Prices are still unconfirmed (V9, T106).
- **End-to-end tests (2026-12-01)**: each release reads two Parameter Store entries (two
  key decryptions), signs in two users, and saves two notes that stay until notes can be
  deleted. This is far fewer requests than the test row allows for. The repository is
  public, so GitHub's standard runners are expected to be free.
- **Observed (2026-12-03, US1 on dev for about a day)**: request counts are far below the
  light-load assumptions, logs are under 50 KB, 8 alarm metrics exist, and the budget shows
  well under USD 0.01 month to date before credits. Billing data is delayed, so this does
  not yet prove the estimate (SC-008, T115). Figures: verification.md.
- **Pipeline (2026-12-03)**: GitHub's standard runners are expected to be free for a public
  repository, and no artifacts or caches are stored. The state bucket, with saved plans
  (removed after 7 days) and old versions, holds under 5 MB: under USD 0.01 a month.
- **Delete (2026-12-03)**: about 30 deletions a month add no measurable request, function,
  or database cost. It adds one alarm metric (9 of 10 free) and one custom metric series
  (5 of 6), and no other billable item. Each release's tests add two deletions and now
  remove their notes.
- **Landing page (2026-12-04)**: the dev plan shows 8 alarms using 10 alarm metrics and 6
  custom metric series, both within the plan: all 10 free alarm metrics are now used. The
  page checker's two new requests every 5 minutes (about 8,640 API and 8,640 page requests
  a month) are what the idle estimate already assumes. Each release's tests add a few page
  loads. No other billable item.
- **Paid by the owner**: USD 0 expected only while no-cost allowances or valid credits cover
  the charges. The owner checks the account's plan terms, credits, and expiry dates in AWS
  Settings.
- **Allowances are account-wide.** Deploying prod, or adding any alarm, goes past 10 alarm
  metrics.
- **Growth risk**: hostile traffic can raise request and log charges. Throttling and
  concurrency limits slow it but do not cap spending.
- No restricted or always-on billable resource (I.3).

## Scaling limits and failure modes

| Area | Limit or failure | Handling |
|------|------------------|----------|
| API rate | Stage throttle: 20 requests a second, burst 40 | 429; the app backs off. The load test must stay inside it |
| Lambda concurrency | The account quota applies; reserve 20 for `notes` | Excess requests fail; alarmed through 5xx or visible as throttles. Raise after measuring |
| Cold starts | First request after idle is slower | Small bundles; measure against 5 s. No paid always-warm capacity |
| Pre sign-up timeout | Slow start can fail a sign-up | Small bundle; user retries; alarm |
| DynamoDB throttling | On-demand adapts, but sharp jumps or one very busy user key can throttle | SDK retries with backoff; then error and alarm; same-key retry is safe |
| Transaction collision | Duplicate in flight | 503 `retry_later`; retry with same key |
| Large lists | Query pages end at 100 notes or 1 MB | Cursor paging; consistent reads cost more as lists grow |
| Cognito email | Built-in sender has a low daily limit | Enough for testers; reset or sign-up email can be delayed or refused |
| Cognito, CloudFront, or DynamoDB outage | Flow unavailable | Clear error and retry; no multi-Region |
| Probe stops | Silent loss of page checks | `landing` treats no data as failure |
| Alarm email unconfirmed | No alerts | Setup step and SC-010 test |
| Expired session | 401 | Refresh once, then sign in |
| Partial apply | Environment between versions | Fix and run a new release |
| AWS project policy blocks a resource | Setup or release fails | V1; stop and raise it |
| Credits or account plan expire | Charges may become payable, or access may stop | Track expiry in AWS Settings |

## Test strategy

| Level | Tool | Covers | Runs |
|-------|------|--------|------|
| Static | Formatter, lint, `tsc` | All code | Every PR |
| Unit | Vitest | Text validation including emoji, cursor handling, pre sign-up decisions and email normalizing, log redaction, metric signals including note failures, probe checks and slow requests, API app base and token checks, web settings, sign-in and sign-out, web states and retry keys, page-path rewriting, and scripts (bundling, publishing, bootstrap, emails, plan guard, teardown, rebuild) | Every PR |
| Contract | Vitest + shared Zod schemas | Every route's requests, responses, and errors; agreement with the OpenAPI file | Every PR |
| Integration | Vitest + DynamoDB Local | Ordering, paging, isolation between two users, repeat and conflicting creates, repeat delete; checking, adding, removing, and listing approved emails | Every PR |
| Infrastructure | `fmt`, `validate`, tflint, Trivy, `plan` | All OpenTofu; plans cover dev, and bootstrap when changed | Every PR |
| End to end | Playwright | Critical journey with two pre-made users: sign in, add, refresh, delete, sign out, isolation | After release |
| Load | k6 | Add, list, delete: 10 simultaneous virtual users sharing two accounts, 5 minutes; cleans up. Does not test 10 sign-ins or data spread across 10 users | Before done and after performance changes |
| Manual | [quickstart.md](quickstart.md) | Sign-up, email codes, password reset, alarms, rebuild, cost | Before done |

DynamoDB Local does not reproduce IAM or throttling, so the deployed tests are still needed.
Tests use a throwaway signing key locally; no sign-in bypass ships. Test credentials are read
from Parameter Store and masked. The release job reads them with `ci-deploy`, limited to the
two parameter paths. A failed post-release test marks the release failed but does not undo
it.

Per VII.5, a task is done only when tests, lint, typecheck, `validate`, and `plan` are clean
and the cost note is current.

## Rollback

1. **Normal**: revert the change in a new pull request, merge, and approve. Do not apply old
   code locally (II.5).
2. **Web**: files with hashed names are kept across releases and `index.html` is uploaded
   last with no caching, so open pages keep working. Invalidate the cache after upload.
3. **API**: reverted code is rebuilt and applied by the same release. This takes a full CI
   run and approval; there is no instant version switch in this feature.
4. **Data**: changes in this feature must be compatible with the previous version. A revert
   does not restore deleted or changed data, and dev has no backups.
5. **Dangerous changes**: the pipeline stops plans that delete or replace the user pool or a
   table, since that loses accounts or notes.
6. **Partial apply**: read the error, then fix forward or revert, and run a new release. A
   stale lock is removed only by the owner after confirming no run is active.
7. **Beyond repair (dev only)**: owner runs teardown, then rebuild from a good commit on
   `main`. All dev accounts and notes are lost.

## Complexity Tracking

No constitution violations to justify. The probe function is extra machinery needed because
the landing and ready-made sign-in pages otherwise have no failure signal.
