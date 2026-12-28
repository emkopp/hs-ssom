# Tasks: Daily Analytics Exports

One branch (`009-daily-analytics-exports`), one pull request (plan.md "Delivery").

**Input**: this folder's spec.md, plan.md, research.md, data-model.md, contracts/analytics.md,
quickstart.md.

**Tests**: the plan has a test strategy (plan.md section 9), so each task includes its tests. A
task is done only when tests, lint, and typecheck are clean, `tofu validate` and `tofu plan` are
clean for infrastructure it touches, and the cost note is current (VII.5). If a real plan is not
yet possible, leave the task unchecked and note "awaiting plan".

## Rules

- **OWNER** marks tasks only the owner performs. Agents MUST NOT apply, destroy, release,
  invoke functions, run Athena queries, or change anything in AWS or OpenTofu state (II.6).
  Agents commit or push only when the owner asks.
- Agents MUST NOT run `npm run infra:bootstrap`, `infra:destroy`, `infra:rebuild`, or any other
  command that changes AWS.
- No CI role may read, write, or delete copies, start a query, or export a table. Do not weaken
  any existing denial in `infra/bootstrap/ci.tf`.
- The job never reads table items or copies, and logs only the fields in contracts/analytics.md
  "Logs" (FR-013).
- The repository and its logs are public: no account IDs, ARNs, bucket names with their random
  part, addresses, or other private values in code, tests, documents, or output.
- Pin new libraries to exact versions (ADR 0009).
- Everything is in `us-east-2`. Nothing for prod (spec Out of Scope).

## Phase 1: Setup

- [X] T001 Add `@aws-sdk/client-glue` to `apps/api/package.json`, pinned to the same exact version
  as the other `@aws-sdk/*` clients, and update `package-lock.json` with `npm install`. Add
  `{ name: 'analytics', entry: 'apps/api/src/jobs/analytics/handler.ts' }` to `lambdaFunctions` in
  `scripts/build.ts`

## Phase 2: Foundational (permissions, decision, metric)

- [X] T002 [P] Write `docs/adr/0023-daily-analytics-exports.md` in the style of the other ADRs:
  context (spec 009, constitution III.5 and IV.7, the owner's choice of copies over a relational
  database), decision (research.md R1 to R4 and R6), consequences (continuous backup on two
  tables, the alarm's cost, copies hold names and addresses for 30 days, what later specs must
  do when they add fields). Status "Proposed", approved by the owner with the pull request
- [X] T003 [P] In `infra/bootstrap/ci.tf`, add the permissions of plan.md section 5: name patterns
  for dev's analytics bucket (`${local.env_prefix}-analytics-*`), Glue catalog, database
  `hs_ssom_dev_analytics` and its tables, and workgroup `${local.env_prefix}-analytics`; the
  boundary statements, limited to dev's people and courses tables; the CI read statements; a new
  `ci-deploy-analytics` policy attached to `ci-deploy` only; and the denials (analytics objects,
  `athena:StartQueryExecution`, Glue partition changes) in `no_user_data_statements`. Update the
  header comment's role list if needed. In `infra/bootstrap/tests/ci.tftest.hcl`, add runs that
  prove: no CI role can read or write analytics objects, start a query, change partitions, or
  export; the boundary allows exports of only the people and courses tables; the new policy fits
  AWS's size limit. Existing runs pass unchanged
- [X] T004 [P] Add `analyticsCopyResult(failed: boolean)` to `apps/api/src/lib/metrics.ts`,
  reporting `AnalyticsCopyFailure` as 1 or 0 with only the `Environment` dimension (data-model.md
  "Job metric"). Test the line it writes in a new `apps/api/tests/unit/analytics-metrics.test.ts`

**Checkpoint**: `npm run check`, `npm test`, and `npm run infra:check` pass.

## Phase 3: User Story 1, ask questions of the site's data (P1)

**Goal**: query tables, a capped workgroup, and the four ready-made queries.

**Independent test**: quickstart.md step 3, after US2 has made a copy.

- [X] T005 [US1] In `infra/modules/data/main.tf`, turn on point-in-time recovery for `people` and
  `courses` only. Remove the backup sentence from the shared comment for those two tables, and
  their `AVD-AWS-0024` exceptions, keeping both for `notes` and `approved_emails`
- [X] T006 [US1] Create `infra/modules/analytics` (`main.tf`, `variables.tf`, `outputs.tf`,
  `versions.tf`, pinned like the other modules) with:
  - the bucket, as plan.md section 4 and data-model.md "Bucket": `bucket_prefix`, public access
    block, owner enforced, AES256, HTTPS-only policy, `force_destroy` from a variable, and CORS
    left out
  - the Glue database and the tables `people_items` and `courses_items` of data-model.md "Catalog
    database": one `line` string column, a `day` string partition key, text input, gzip read as
    text (research.md R4)
  - the Athena workgroup of research.md R6: enforced settings, results under `results/` encrypted
    with S3-managed keys, 100 MB per-query cutoff, engine version 3, `force_destroy`
  - the four saved queries of contracts/analytics.md "Ready-made queries", in
    `infra/modules/analytics/queries/*.sql` read with `file()`, using the item kinds of
    data-model.md "Item kinds in the copies" and the latest copy unless noted. `approval-waits`
    uses change record `action` values `approve` and `decline`
  Comment each block for a reader new to Glue and Athena (VIII.7). Call the module from
  `infra/envs/dev/main.tf` with `force_destroy = true`. `npm run infra:check` passes

**Checkpoint**: the plan shows backup on two tables, and the new bucket, catalog, workgroup, and
queries, with no other change.

## Phase 4: User Story 2, a fresh copy every day (P2)

**Goal**: the job, its two schedules, and the failure alarm.

**Independent test**: quickstart.md steps 3 and 4.

- [X] T007 [US2] Write `apps/api/src/jobs/analytics/handler.ts` as contracts/analytics.md "Job
  input" describes, in the style of `jobs/probe/handler.ts`: a `createAnalyticsHandler` that takes
  its DynamoDB and Glue clients, metrics, clock, and logger, and a lazily built `handler` that
  reads table names and ARNs, the bucket, the database, and the environment from environment
  variables. Zod checks the input; `day` must be a real date, not in the future. Start uses the
  prefix and client token of the contract and treats an existing identical export as requested.
  Finish publishes each table's newest complete export for the day by creating or updating the
  partition at that export's `data/` folder, and reports `AnalyticsCopyFailure` once. Log events
  and fields only as in contracts/analytics.md "Logs". Write
  `apps/api/tests/unit/analytics.test.ts` for the cases in plan.md section 9 (all except
  clean-up, which T009 adds)
- [X] T008 [US2] In `infra/modules/analytics`, add the function through `../function` (128 MB,
  30 seconds, its environment, and exactly the statements of plan.md section 5 for the function),
  the schedule role and the two schedules of plan.md section 4 (start may retry; finish has no
  retries), modelled on `infra/modules/monitoring/probe.tf`, and the alarm of plan.md section 6
  named `${var.name_prefix}-analytics-copy` on the alert topic. Pass the people and courses table
  names and ARNs, `module.monitoring.alerts_topic_arn`, and
  `"${local.lambda_dir}/analytics.zip"` from `infra/envs/dev/main.tf`. Add a comment in
  `infra/modules/monitoring/alarms.tf` that the free ten alarm metrics are now exceeded by one.
  `npm run build` and `npm run infra:check` pass

## Phase 5: User Story 3, old copies are removed (P3)

**Goal**: nothing older than 30 days remains.

**Independent test**: quickstart.md step 5.

- [X] T009 [US3] Add clean-up to the finish step in `apps/api/src/jobs/analytics/handler.ts`:
  remove partitions whose `day` is more than 30 days before the run's day, as
  contracts/analytics.md "Finish" says, logging `analytics.cleanup`. A clean-up failure is
  logged and does not change the copy result. Add its unit tests, including the 30-day boundary.
  Add the S3 lifecycle rules of research.md R7 to the bucket in `infra/modules/analytics/main.tf`

## Phase 6: Polish and checks

- [X] T010 [P] Update `docs/operations.md`: a short "Analytics" section on querying (workgroup,
  database, saved queries, the `json_extract_scalar` pattern of research.md R4, and that only
  the owner queries); the failure alarm under the alarm notes, if there is such a list; the
  teardown "Check what is left" commands for the Glue database and the Athena workgroup; and the
  cost section, pointing to plan.md section 7. Add the daily copy to the "Not drawn" list in
  `docs/architecture/README.md`
- [X] T011 Run `npm run check`, `npm test`, `npm run build`, `npm run infra:check`, and a
  read-only `tofu plan` for dev. Expected: backup turned on for two tables as an update, and only
  the new resources of plan.md section 4. Confirm the cost note in plan.md section 7 still holds.
  Record the results in `docs/specs/009-daily-analytics-exports/verification.md`, with no private
  values
- [X] T012 **OWNER** Approve ADR 0023 and merge the pull request with no skip or fast marker
- [X] T013 **OWNER** From an unmodified `main`, apply bootstrap, then approve the dev release
  (quickstart.md step 2)
- [ ] T014 **OWNER** Do quickstart.md steps 1, 3, and 4 the next morning, and step 5 over the
  following month; record the results. Steps 1, 3, and 4 are done (2026-12-20); step 5 is left

## Dependencies

```text
T001 ─┬─ T002, T003, T004 (in parallel) ─┬─ T005 → T006 → T008 → T011 → T012 → T013 → T014
      │                                  └─ T007 → T009 ─┘
      └─ T010 (any time before T011)
```

- T006 and T008 both edit `infra/modules/analytics`, so T008 follows T006.
- T009 extends T007's handler and T006's bucket.
- US1 can be planned and reviewed alone, but its owner test needs a copy from US2.
- T003 must merge with the rest: the release applies only after the owner applies bootstrap.

## Parallel opportunities

T002, T003, and T004 touch different files. T007 (code) can run alongside T005 and T006
(infrastructure). T010 can run at any time.

## Implementation strategy

Do T001 to T011 in order and open one pull request. To check progress early, stop after T006
and look at the plan, or after T007 and run its unit tests. Nothing runs on AWS until the owner
merges, applies bootstrap, and approves the release.
