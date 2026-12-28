# Implementation Plan: Daily Analytics Exports

**Branch**: `009-daily-analytics-exports` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/docs/specs/009-daily-analytics-exports/spec.md`

## Summary

Each day at 08:00 UTC a small function asks DynamoDB to export the people and courses tables
to a private S3 bucket. At 10:00 UTC the same function registers each complete export as that
day's partition in a Glue Data Catalog table, and removes partitions older than 30 days. The
owner queries the copies with SQL in the Athena console, using four ready-made queries or their
own. An alarm emails the owner when a day's copy is missing. See [research.md](research.md).

The site's pages, API, and live data are unchanged, except that the two tables gain continuous
backup, which exports need. One pull request. Athena and Glue are new services: ADR 0023.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js 24 (unchanged)

**Primary Dependencies**: `@aws-sdk/client-dynamodb` (existing); one new:
`@aws-sdk/client-glue`, pinned to the same version as the other SDK clients (ADR 0009)

**Storage**: a new S3 bucket for copies and query results; a Glue Data Catalog database with
two tables; point-in-time recovery on the people and courses tables

**Testing**: Vitest unit tests with stand-in AWS clients; `tofu validate`, tflint, trivy;
bootstrap `tofu test`; the owner's checks on dev ([quickstart.md](quickstart.md))

**Target Platform**: the existing dev environment, `us-east-2`

**Project Type**: web application (monorepo); this feature adds a scheduled job only

**Performance Goals**: a complete copy within 2 hours of 08:00 UTC (SC-002); each ready-made
query in under a minute (SC-001)

**Constraints**: no effect on the site (FR-003); private, owner-only copies (FR-010); under
USD 0.50 a month (SC-005); public repository (FR-013)

**Scale/Scope**: tables of a few MB; up to 50 people; a few queries a week

## Constitution Check

| Rule | How it is met | Result |
|------|---------------|--------|
| I.1, I.3 | Cost section below; nothing always-on; pay per use | Pass |
| II.1, II.5, II.6 | All in OpenTofu, including saved queries. Console used only to run queries, which reads copies and writes result files. The owner applies bootstrap and approves the release | Pass |
| III.3, III.5 | DynamoDB stays the primary store. Athena and Glue are new managed services: ADR 0023, approved by the owner with this pull request | Pass |
| IV.1, IV.5 | Access patterns in the spec. No request path reads a whole table: the export reads the backup, outside any request | Pass |
| IV.7 | The owner raised the need for ad-hoc reporting and chose copies over a relational database (spec Assumptions); recorded in ADR 0023 | Pass |
| V.1, V.2, V.4, V.5 | Start and finish are repeat-safe (research R5); JSON logs with correlation IDs; one alarm for the job; limits below | Pass |
| V.3 | The function has active tracing, like the others | Pass |
| VI.1, VI.3 | Role limited to two tables, one bucket folder, one database; bucket private, HTTPS only | Pass |
| VI.4 | The job's input is checked with Zod | Pass |
| VI.2, VI.5 | No secret and no route | N/A |
| VII | Unit tests for the job; infra and bootstrap tests. No DynamoDB Local integration test: the job reads no items, and DynamoDB Local has no export. Athena cannot run locally: the owner's checks cover the queries | Pass |
| VIII.2 | No page or API (owner's choice). The slice is job, storage, alarm, and queries, through the real release (spec Assumptions) | Pass |
| VIII.5 | ADR 0023 | Pass |
| IX.1, IX.4 | Code in `apps/api/src/jobs/analytics`, bundled by esbuild, ARM64; sizes below | Pass |

Checked again after design: unchanged.

## 1. Access patterns

| Pattern | Served by |
|---------|-----------|
| AP-1 copy every people and courses item once a day | DynamoDB export to S3, from continuous backup, at 08:00 UTC |
| AP-2 owner's SQL over one day's copy | Athena over the catalog tables, filtered by `day` |
| AP-3 remove copies after 30 days | The finish run removes partitions; S3 lifecycle removes files |

## 2. Data model

No change to keys, items, or indexes. Continuous backup on two tables. New bucket layout and
catalog tables: [data-model.md](data-model.md).

## 3. API contract

None: no route or page (FR-007). The job's input, logs, and ready-made queries:
[contracts/analytics.md](contracts/analytics.md).

## 4. Infra changes

| Where | Change |
|-------|--------|
| `modules/data` | `point_in_time_recovery { enabled = true }` on `people` and `courses`; their comments and trivy exceptions for backup removed. Outputs: both table names and ARNs already exist |
| `modules/analytics` (new) | Bucket `hs-ssom-<env>-analytics-` with public access block, owner enforced, AES256, HTTPS-only policy, lifecycle (R7), `force_destroy` from a variable; Glue database and the two tables (R3, R4); Athena workgroup with enforced settings and 100 MB cutoff (R6); four saved queries; the function through `modules/function`; two schedules and their role, like the probe's; the alarm (R8) |
| `envs/dev` | Calls `modules/analytics` with the table names and ARNs, the alert topic, the bundle path, and `force_destroy = true` |
| `infra/bootstrap` | Permissions below |
| `scripts/build.ts` | Adds `analytics` |

**Function size** (IX.4): 128 MB and 30 seconds. A run makes up to about ten AWS calls and
holds no data, so the smallest memory suffices; 30 seconds covers slow calls and SDK retries.
No reserved concurrency: runs are repeat-safe and a schedule starts at most one at a time.

**Schedules**: `cron(0 8 * * ? *)` start and `cron(0 10 * * ? *)` finish, UTC, no flexible
window. No retries for finish, which runs again tomorrow; start may retry, since its token
makes that safe.

## 5. IAM changes

| Role or policy | Added | Why |
|----------------|-------|-----|
| `analytics` function | `dynamodb:ExportTableToPointInTime` on the two tables; `dynamodb:DescribeExport` on their exports; `dynamodb:ListExports` (`*`: a list call that takes no resource); `s3:PutObject`, `s3:AbortMultipartUpload` on `exports/*`; `glue:GetTable`, `GetPartitions`, `CreatePartition`, `UpdatePartition`, `BatchDeletePartition` on the catalog, this database, and its two tables | Start, finish, clean up. No item reads, no object reads |
| Permissions boundary | The same actions, limited to dev's people and courses tables, dev's analytics bucket, and dev's analytics database | Otherwise the grant has no effect |
| CI read | `glue:GetDatabase`, `GetTable`, `GetTags`; `athena:GetWorkGroup`, `GetNamedQuery`, `ListTagsForResource`; analytics bucket settings | Plan |
| CI deploy | Create, update, delete, and tag the bucket, the database and its tables, the workgroup, and saved queries, by name pattern; tagging rules as for other dev resources | Apply |
| CI deny list | Every object in the analytics bucket; Athena `StartQueryExecution`; Glue partition changes | CI never reads or changes copies. Exports stay denied |
| Owner | Nothing: their console sign-in is managed by AWS | Run queries |

The deploy statements go in a new policy, `ci-deploy-analytics`, so the existing three stay
under AWS's size limit; the bootstrap test for sizes covers it.

## 6. Observability

- Logs as in [the contract](contracts/analytics.md#logs), kept 14 days.
- Metric `AnalyticsCopyFailure` from every finish run.
- Alarm `hs-ssom-<env>-analytics-copy`: maximum ≥ 1 over one hour, hours with no data count as
  fine, to the existing alert topic ([research R8](research.md#r8-failure-email)). A job that
  stops running sends no email.
- The function's errors also appear in its traces. The site's existing alarms are unchanged and
  show any effect on the site (SC-004).

## 7. Cost impact

Assumes 10 MB of table data in all, which is well above today's size.

| Item | Idle | Light load |
|------|------|------------|
| Continuous backup, 0.01 GB at USD 0.20 per GB-month | USD 0.002 | USD 0.002 |
| Daily full exports, 30 × 0.01 GB at USD 0.10 per GB | USD 0.03 | USD 0.03 |
| S3: up to 300 MB of copies and results, plus about 1,000 writes | USD 0.01 | USD 0.01 |
| Glue Data Catalog: about 100 objects and requests (1 million free) | USD 0 | USD 0 |
| Athena: USD 5 per TB, 10 MB minimum per query; 20 queries | USD 0 | Under USD 0.01 |
| Lambda and Scheduler: 60 short runs | USD 0 | USD 0 |
| One alarm (the free ten are in use) | USD 0.10 | USD 0.10 |
| **Added a month** | **About USD 0.15** | **About USD 0.15** |

Within the spec's target of USD 0.50. Prices are US East figures; the owner checked them
for Ohio on 2026-12-20 ([quickstart step 1](quickstart.md#1-owner-prices-for-ohio)). If the tables grow, export and
backup cost grow in step: 1 GB of tables would add about USD 3.20 a month.

## 8. Scaling limits and failure modes

| Limit or failure | What happens |
|------------------|--------------|
| Export still running at 10:00 | That day has no copy; the alarm emails; yesterday's copy stays queryable. Tomorrow's run is independent |
| Export fails (for example, backup was just turned on) | Same as above. The first run is the morning after the release, by which time backup is ready |
| Start run fails or does not run | No export; finish reports failure |
| Finish run does not run | No metric and no email; no partition that day, seen in `SHOW PARTITIONS` |
| Start retried | Same client token: the same export, not a second |
| Two exports for one day | Finish uses the newest complete one; one copy per item |
| Query reads too much | Stopped at 100 MB; charged only for what it read |
| Query on a day being removed | Returns no rows for that day |
| Tables grow | Cost grows linearly (section 7). At about 3 MB a day, a query across all 30 days nears the cap; normal queries read one day |
| Item gains a field | Queries over older days return it empty (R4) |
| Effect on the site | None: exports use no read capacity. The schedules run at quiet hours anyway |
| Cold start | Irrelevant to a daily job |
| Lambda concurrency | At most one run at a time; nothing reserved |

## 9. Test strategy

- **Unit** (`apps/api/tests/unit/analytics.test.ts`), with stand-in DynamoDB and Glue clients:
  start asks for both exports with the right prefix and token, and treats "already requested" as
  success; finish publishes complete exports, creates or updates the partition, reports running,
  failed, and missing exports as failure, and picks the newest of two; clean-up removes only
  partitions older than 30 days; the metric is 0 or 1 as specified; bad input is refused with no
  call made; logs hold none of the forbidden values (FR-013).
- **Build**: `scripts/tests` confirms the `analytics` bundle is built.
- **Infra**: `validate`, tflint, trivy; the plan shows only the expected changes; the plan guard
  still refuses replacing a table.
- **Bootstrap** (`infra/bootstrap/tests/ci.tftest.hcl`): policies fit AWS's limits; CI roles
  cannot read or write analytics objects, start queries, or export; the boundary allows exports
  of only the people and courses tables.
- **Owner on dev**: [quickstart.md](quickstart.md), including the failure email.

## 10. Rollback

- **Stop new copies**: remove the two schedules in a pull request. Existing copies expire within
  31 days.
- **Remove everything**: revert the pull request. CI cannot delete the bucket's objects, so the
  owner first empties the bucket, then approves the release. Continuous backup can be turned
  off again; that does nothing to the live data.
- The live site does not depend on any of it, so a failure here never needs a site rollback.

## Delivery: one pull request

| Contents | Merge marker (VII.6) |
|----------|----------------------|
| This spec and plan; ADR 0023; `modules/analytics`; backup on two tables; bootstrap permissions; the job and its tests; build entry; operations doc updates (teardown check, cost note, how to query); architecture README "Not drawn" entry | None: new services and bootstrap changes, so the full release runs |

**After merging, the owner**: applies bootstrap from `main`, then approves the release
([quickstart step 2](quickstart.md#2-owner-release)).

## Project Structure

### Documentation (this feature)

```text
docs/specs/009-daily-analytics-exports/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/   analytics.md
└── tasks.md     (/speckit-tasks)
```

### Source Code (repository root)

```text
apps/api/src/jobs/analytics/handler.ts   new: start and finish
apps/api/src/lib/metrics.ts              AnalyticsCopyFailure
apps/api/tests/unit/analytics.test.ts    new
infra/modules/analytics/                 new
infra/modules/data/main.tf               continuous backup on two tables
infra/envs/dev/main.tf                   calls the new module
infra/bootstrap/ci.tf, tests/            permissions and their tests
scripts/build.ts                         analytics bundle
docs/adr/0023-daily-analytics-exports.md, docs/operations.md, docs/architecture/README.md
```

**Structure Decision**: the existing monorepo. The job sits beside the probe in `jobs/`; its
infrastructure is its own module because it shares nothing with the site's request path.

## Complexity Tracking

No violations.
