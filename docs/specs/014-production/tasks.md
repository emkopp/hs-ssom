---
description: "Task list for Production"
---

# Tasks: Production

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md), ADRs [0026](../../adr/0026-production-release.md) to
[0029](../../adr/0029-closed-sign-up.md), and the [constitution](../../../.specify/memory/constitution.md)

**Grouping**: by pull request and release, because each must be reviewed, released, and undone by itself. The label
`[US1]` to `[US7]` names the story in spec.md. No story is finished by one pull request alone; see
[Stories and tasks](#stories-and-tasks).

**Tests**: required by the constitution (VII). Write them first and see them fail.

**Who**: `engineer`, `minion`, `architect`, or **OWNER**, at the start of each task. `[P]` can be done at the same time as its
neighbors.

## Rules for whoever runs these tasks

- **OWNER** tasks are only the owner's. Never mark one done without the owner's word.
- Agents MUST NOT apply, destroy, start or approve a release (except the `senior-engineer`, to dev only), run `infra:bootstrap`, or change AWS, GitHub settings,
  DNS, stored data, or OpenTofu state (II.6). This covers every command that "changes production" in
  [contracts/commands.md](contracts/commands.md). Agents commit, push, or open a pull request only when the owner
  asks. Only the `senior-engineer` merges, as constitution VII.8 allows. Where a task marked **OWNER** says to merge a
  build pull request or approve a **dev** release, it may do that part. Every other part stays the owner's.
- The repository and its logs are public: no account IDs, ARNs with one, emails, bucket names, assigned addresses, or
  role identifiers of any environment (FR-033). Private values go only into a `*.local.md` file.
- Never log, record, or return in an error a person's name, address, or its hash.
- When something is unknown, missing, or fails, refuse. Production has no override.
- Page wording comes from [contracts/sign-up.md](contracts/sign-up.md#the-pages), approved on 2026-12-22. Do not
  change it without asking.
- **Never remove or change the user pool's `schema` block** in `infra/modules/auth/main.tf`: it would replace the pool.
- Add no library and no AWS service. If more seems needed, stop and report.
- The database on port 8000 is the owner's. Run integration tests on a DynamoDB Local container of your own.
- A task is done when the tests for what it changed pass and the cost note is current. The pull request's `gate` check
  proves the rest: do not repeat by hand what it runs (VII.5).

## What blocks what

The owner's ten decisions were answered on 2026-12-22 ([plan](plan.md#decisions-for-the-owner)), and all twelve rows of
[what cannot be ruled out](contracts/access.md#what-cannot-be-ruled-out) were accepted the same day, the last two from T078. No task waits for a
decision of the owner, and none waits for Squarespace before T053: the owner chose `app.hs-ssom.org` on 2026-12-22, which
ended block B1, the proof of the bare name. What remains are owner steps, each named in the task that needs it.

**As soon as T003 is done** (pull request #77 merged), these can start: T005, T006, T011, and T012.

## Phase 1: Before anything is built

- [X] T001 **OWNER** Approve the spec, the sign-up words, ADRs 0026 to 0029, and the plan's ten decisions, and amendment
  1. Answered on 2026-12-22: "i approve the architects proposals". Rows 9 and 10 of decision 10's list came later and
  were accepted the same day: "yes, i accept rows 9 and 10"
- [X] T002 `minion` When the owner asks: commit this branch's documents, push them to the planning pull request (#77, open),
  and bring its description up to date: the address, no open proof, the number of tasks. It proposes the skip marker in
  words, with the reason. Never put the marker in a commit message (VII.7).
  Files: none changed. **Check**: `gate` passes. The owner said "merged" on 2026-12-22 (#77)
- [X] T003 **OWNER** Merge T002's pull request, with `[skip ci]` in the title. It includes the change of address. (This
  task also had the ALIAS proof, which is withdrawn.) **Check**: `main` has these documents, and nothing was released. Merged as 1b2dc91
- T004 Withdrawn on 2026-12-22: it checked the ALIAS proof, which `app.hs-ssom.org` does not need
- [X] T005 [P] **OWNER** Finish the open dev checks of spec 013 (its T025 and T026), and note dev's cost for the month
  before credits in AWS Billing. An agent records both, in `docs/specs/013-class-cleanup/verification.md` and
  `docs/specs/014-production/verification.md` (new). Meets: spec Dependencies; FR-028. **Check**: spec 013's dev table is
  filled; the bill is compared with the plan's figure for dev

**Checkpoint**: the plan is on `main`. T005 does not hold up Phase 2; only T053 needs it.

## Phase 2: PR 1, dev narrowed (foundation for US3)

**Goal**: dev works with fewer rights, and there is a place for tested bundles.

- [X] T006 [US3] `engineer` Move the policy documents of `infra/bootstrap/ci.tf` into `infra/modules/ci-access/`
  (`main.tf`, `variables.tf`, `outputs.tf`, `versions.tf`; no resources), for a given environment
  ([R2](research.md)), and use it from `ci.tf`. Dev's resource addresses and policy texts stay the same. Meets: FR-012,
  FR-013. **Check**: existing runs of `infra/bootstrap/tests/ci.tftest.hcl` pass, changed only in how they read the
  documents; a read-only plan of `infra/bootstrap` shows no change
- [X] T007 [US3] `engineer` Teach the tools about the module, which today they would miss: `scripts/bootstrap.ts` refuses
  Git-ignored files in `infra/modules/ci-access` too; `.github/workflows/pr.yml` previews bootstrap when that folder
  changes, not only `infra/bootstrap`. Tests first in `scripts/tests/bootstrap.test.ts` and
  `scripts/tests/workflows.test.ts`. Meets: II.5. **Check**: those tests
- [X] T008 [US3] `engineer` Tests first, in `infra/bootstrap/tests/ci.tftest.hcl`, for the module with `dev` and with
  `prod`: exact trust; no `prod` name in dev's rights and the reverse; every row of
  [contracts/access.md](contracts/access.md) "Production's roles" and "Changes to dev's rights"; policy size and
  policies per role (one place left for the fence). Among them:
  - CloudFront functions can be read only as `hs-ssom-dev-*`, and certificates only with the environment's tags
    (`project` and `environment`), for `dev` and `prod`. The run `ci_roles_only_read_certificates` expects no condition
    today and changes. No CI role may change a certificate's tags;
  - the pull request role reads exactly dev's three CI roles, their policies, and dev's boundary, compared with a list
    written out in the test, not taken from the module;
  - none of its patterns matches `hs-ssom-prod-boundary`, or a name that starts with `hs-ssom-ci-prod-`. That covers
    production's CI roles, their policies, and both fences.

  Meets: FR-013, FR-014. **Check**: the new runs fail for the right reason
- [X] T009 [US3] `engineer` Narrow dev's rights in `infra/modules/ci-access/main.tf` as "Changes to dev's rights" says:
  user pools and distributions by dev's tags, `sns:Unsubscribe` by topic. Also:
  - `cloudfront:DescribeFunction` and `GetFunction` only on `hs-ssom-dev-*`, in a statement of their own. The list
    calls and the reads of policies and access controls beside them stay on `*`;
  - `acm:DescribeCertificate`, `GetCertificate`, and `ListTagsForCertificate` only with the environment's tags.
    `aws_acm_certificate.dev` in `infra/bootstrap/certificate.tf` gets the tag `environment = "dev"`, which it lacks
    today. No certificate ID goes into a policy: an ID not known yet would hide the whole text from the owner.
    `ListCertificates` stays on `*`: the lookup in `infra/envs/dev/main.tf` lists first, then opens only certificates
    for dev's name;
  - the pull request role's `ReadCiRolesAndPolicies`, today `hs-ssom-ci-*`, only on dev's own roles, policies, and
    boundary, **by exact name**. The module makes the list from the names it gives, so nobody keeps it by hand.
    Otherwise a pull request could read production's CI policies, and the fence's IDs (FR-014);
  - deny every CI role `bootstrap-prod/*`, and changes to production's CI roles, policies, boundary, and fence. Today's
    denial for `hs-ssom-ci-*` covers all of these but the boundary;
  - a test in `scripts/tests/bootstrap.test.ts` that no `.tf` file of `infra/bootstrap`, its `prod/` folder, or
    `infra/modules/ci-access` uses `managed_policy_arns` or `aws_iam_role_policy_attachments_exclusive`, which would
    remove the fence.

  Meets: FR-013, FR-014. **Check**: T008's runs pass; the plan of `infra/bootstrap` changes policies and adds one
  tag to dev's certificate, in place; `ci-dev-read`, today 5,191 of at most 6,144 characters, still fits, or is split in two
- [X] T010 [US2] `engineer` The place for tested bundles: in `infra/bootstrap/state.tf`, a rule that expires
  `builds/tested/` after 180 days, with old versions 1 day after, and the new names in the comment "Layout"; in
  `infra/modules/ci-access`, dev's release role may only `PutObject` there, and only with `s3:if-none-match` present
  (a `Null` condition), so that AWS itself refuses a replacement
  ([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html)). Tests first, in
  `ci.tftest.hcl`. Meets: FR-009, FR-022. **Check**: the runs; `builds/prod/` has no expiry; the plan shows one bucket
  rule
- [X] T011 [P] [US6] `engineer` Budget USD 5 in `infra/bootstrap/budget.tf`, its test in `ci.tftest.hcl`, and the USD 1 in
  `docs/operations.md` "Cost, credits, and plan expiry" and `docs/architecture/README.md`. Meets: FR-028. **Check**: test;
  no USD 1 budget is left in `docs/`
- [X] T012 [P] [US3] `engineer` Documents: a line in `docs/adr/0011-infrastructure-foundations.md` "Accepted limits" that
  points to ADR 0027 and does not say that production exists already; in `docs/operations.md`, a note "Changing the alert
  email": a release ends the old subscription with the narrowed right; if AWS refuses, the release fails there, and the
  owner ends the old one, starts a new release, and confirms the new address. A dev teardown is not affected, because
  `infra:destroy` uses the owner's sign-in, not the release role (corrected on 2026-12-22: this task first said the
  opposite). Meets: FR-015. **Check**: links resolve; the note names the release, not the teardown, as what can fail
- [X] T013 `engineer` Finish PR 1: `npm run check`, `npm test`, `npm run infra:check`, read-only plans of `infra/bootstrap`
  and dev, the plan's cost note against the changes, and a search of changed files for private values. Record results
  in `docs/specs/014-production/verification.md`. Meets: VII.5, VIII.3. **Check**: bootstrap changes policies, the budget, one
  bucket rule, and one tag on dev's certificate, with 0 to destroy or replace; dev has no change
- [X] T014 `minion` When the owner asks, open PR 1 from the finished branch, with **no** marker and the reason: rights are
  proven only by a full release. **Check**: `gate` passes
- [X] T015 **OWNER** Merge PR 1 and prove the new rights, in this order:
  1. Merge. This starts a `release` run, whose plan may be made with the **old** rights. Do **not** approve it.
  2. Apply the shared bootstrap ([steps](../../setup.md#later-bootstrap-changes)). A plan or preview that runs
     during the apply can fail at the certificate. That is harmless.
  3. When the run waits for approval, cancel it. (If it has failed already, go on.) Then choose **Re-run all jobs**, never
     "Re-run failed jobs", which would use the old plan again. The new attempt makes and saves its own plan, under its
     own name. Or cancel it and start a new run on `main`; a new run waits as long as the first one does.
  4. Approve the new attempt.

  **Check**: the plan job started after the apply, its plan shows no change, and the release is green, end-to-end tests
  included. **Undo**: revert by pull request, and apply the shared bootstrap again.

  This proves the rights of dev's plan role, the certificate read by tag included, and that dev's release still publishes.
  With nothing to change in dev, the release role hardly uses its narrowed reads. Still unproven:

  | What | Proven by |
  |------|-----------|
  | The pull request role's reads, of dev and of `infra/bootstrap` | The preview of PR 2 (T030). T026 changes the module, so bootstrap is previewed too |
  | The release role's reads of the user pool and distribution by tag, and of the edge function by name | For dev, the first release that changes one of them; no task here is sure to. T055 uses the same rules for production's role |
  | `sns:Unsubscribe` limited to a topic | No task. Only a release that replaces the alert subscription. The contract does not count it as protection (T078, row 11) |
  | Writing a tested bundle under `builds/tested/` | T052. That a second write is refused rests on AWS's documentation and the test of the rule |
  | That dev's roles cannot reach production | T053 (part B) and T056 (part A) |

**Checkpoint**: dev runs with fewer rights.

## Phase 3: PR 2, what production needs from the shared parts (US1, US4, US5, US6)

**Needs**: T015. **Goal**: the site can be closed, versioned, and planned as production, and dev does not
change for its users.

### Closed sign-up

- [X] T016 [US1] `engineer` Tests first, then the required field `signUp` (data-model.md "Settings", `config.json.signUp`)
  in `packages/shared/src/config.ts`; `scripts/publish-web.ts` fills it from a new output `sign_up`;
  `infra/envs/dev/outputs.tf` gives `open`. Tests: `apps/web/tests/config.test.ts`,
  `scripts/tests/{publish-web,check-config,local-auth,status}.test.ts`. Add the field to every made-up config in
  `apps/web/tests/` and `tests/browser/server.ts`. Meets: FR-006, IX.2. **Check**: valid with each value, refused
  without it or with another
- [X] T017 [US7] `engineer` Tests first, then the permit in `apps/api/src/data/people.ts`: write one, and use one in a single
  conditional write, as data-model.md "Permit" says for `Permit.pk`, `Permit.sk`, `Permit.expiresAt`, and
  `Permit.usedAt`. The used item keeps an `expiresAt`, so that DynamoDB still removes it. Tests in
  `apps/api/tests/integration/people.test.ts`: none, valid, used, expired but not yet removed, written again, and two
  uses at once, of which one wins. Only `GetItem` and `PutItem`, no `Scan`. Meets: FR-006, FR-029, V.1, AP-1, AP-2.
  **Check**: those tests; the item holds no address
- [X] T018 [US1] `engineer` Tests first, then the closed mode in `apps/api/src/triggers/post-confirmation/handler.ts`, as
  [contracts/sign-up.md](contracts/sign-up.md#the-service) says, with `SIGN_UP` (data-model.md "Settings",
  `post-confirmation.SIGN_UP`). Amazon's address arrives as `custom:provider_email`, **not** `email`
  (`infra/modules/auth/main.tf`, `attribute_mapping`); without it, refuse. Contract tests in
  `apps/api/tests/contract/post-confirmation.test.ts` (new) for each event, open and closed: no permit, valid, used,
  expired, a failing table, a missing or unknown setting. Meets: FR-006, SC-011. **Check**: those tests, which also
  search every log line and error for the made-up name, address, ID, and hash; `post-confirmation.test.ts` in `unit/`
  still passes in open mode
- [X] T019 [US1] `engineer` Tests first, then the pages: every row of
  [contracts/sign-up.md "The pages"](contracts/sign-up.md#the-pages), open and closed, in `apps/web/src/routes/home.tsx`,
  `apps/web/src/routes/auth-callback.tsx`, and `apps/web/src/features/account/connect.tsx`. Before the settings have
  loaded, the home page shows neither words nor a button that could be wrong. Point the opening comments to this
  contract. Tests in `apps/web/tests/{home,landing,auth,connect}.test.tsx`: also focus, what is read out, and that no
  text from the address is shown. Meets: FR-005, FR-006, FR-034, US1.4. **Check**: those tests; the words match the
  contract letter by letter
- [X] T020 [US1] `engineer` Local browser test of the closed site: `tests/browser/server.ts` can serve `closed`, and
  `tests/browser/closed.spec.ts` (new) opens the home page and a refused return from Amazon, on a narrow screen and with
  the accessibility check. Meets: VII.4. **Check**: `npm run test:browser`

### Tests for the environments

- [X] T021 [US4] `engineer` Tests first, in `infra/envs/prod/tests/prod.tftest.hcl` (new, with stand-in AWS data; add the
  folder to `rootsWithTests` in `scripts/infra-check.ts`, with `scripts/tests/infra-check.test.ts`): deletion protection on
  the pool and all tables, no `force_destroy`, 31 days of versions and backup, closed sign-up, Amazon off and on, five
  alarms, no test-user entries, no analytics, and each stage of the name: at `attached` sign-in and file requests are
  accepted at the assigned address and at `app.hs-ssom.org`, at `main` sign-in only at the second, and no other name is
  on the distribution. The same file style for `infra/envs/dev/tests/`
  (new): open, no versions, no recovery bucket, all alarms. Meets: FR-001, FR-002, FR-005, FR-012, FR-016, FR-026, IX.6. **Check**: the
  runs fail first, then pass with T027

### Modules

- T022 Withdrawn on 2026-12-22: it gave `infra/modules/web` a list of names. The module already serves one, and
  `scripts/tests/{delivery,domain}.test.ts` already test the redirect and that no rule reaches other names (FR-002, FR-003)
- [X] T023 [P] [US7] `engineer` `infra/modules/auth`: `sign_up` (default `open`; `closed` sets Cognito to accounts made by an
  administrator only, and gives the function `SIGN_UP`), and `amazon` (default on; off makes no provider and reads no
  entry). Meets: FR-006, FR-029, FR-030. **Check**: T021's runs; dev's plan shows the provider moved to `[0]`, not
  replaced, and nothing on the pool but no change
- [X] T024 [P] [US5] `engineer` `infra/modules/data`: days of file history, the backup window
  (`recovery_period_in_days`), and test-user entries on or off, with dev's present state as defaults; versions and expiry
  as data-model.md "Kept history" says for `files/` and `pending/`; the recovery bucket, only when history is on:
  private, encrypted, HTTPS only, exports gone after 1 day and restore records after 35, never emptied by teardown.
  State the reason beside each Trivy exception that stays. Meets: FR-019, FR-023, FR-026, VI.3. **Check**: T021's runs;
  dev's plan has no change from this
- [X] T025 [P] [US6] `engineer` `infra/modules/monitoring`: the three notes alarms and the sign-up alarm can be left out.
  Default: all, as dev has. Correct the comment on the free allowance in `alarms.tf`. Meets: FR-027, V.4. **Check**:
  T021's runs: production has exactly the five of [R14](research.md), on six metrics, all named `hs-ssom-prod-`
- [X] T026 [US3] `engineer` The right for the recovery bucket in `infra/modules/ci-access`, for production only: the release
  role manages its settings, and **no** CI role and no function may read, write, or delete an object in it. Its name
  fits none of today's patterns. Test first in `ci.tftest.hcl`. Meets: FR-013, FR-023. **Check**: the runs; dev's documents
  are unchanged

### Production's root

- [X] T027 [US4] `engineer` `infra/envs/prod/` (`main.tf`, `variables.tf`, `outputs.tf`): `domain_name` `app.hs-ssom.org` and
  `domain_stage` as in `infra/envs/dev/main.tf`, set to `attached`, with the same lookup of
  the certificate; Amazon off; closed sign-up; 31 days; the alarms of T025; no test-user entries;
  `preview_only`, with stand-ins for the certificate and Amazon's entries; the outputs that dev has, `sign_up`, and the
  recovery bucket; `compatibility.json` with `level` 1 (data-model.md "Settings", `compatibility.json.level`). While
  `attached`, sign-in and file requests are accepted at the assigned address **and** at `app.hs-ssom.org`, because its
  record is added before release 2. Update the comments that say production is not planned. Meets: FR-001, FR-005, FR-010,
  FR-012, FR-019, FR-029. **Check**: T021's runs
- [X] T028 [US3] `engineer` `.github/workflows/pr.yml`: a step that plans `infra/envs/prod` with `preview_only` from an empty
  state, with a local backend and the present pull request role; it never names production's state. Test first in
  `scripts/tests/workflows.test.ts`. Meets: FR-014, II.5 as read in [R5](research.md). **Check**: the pull request shows a
  plan that only adds; the test fails if the step gets the state bucket
- [X] T029 `engineer` Finish PR 2: all commands of [quickstart 3 "On a computer"](quickstart.md#3-proof), a read-only plan of
  dev, the cost note, and a search for private values. Record in `docs/specs/014-production/verification.md`. Observability: the
  alarm list per environment. Meets: VII.5, VIII.3, FR-028. **Check**: dev updates function code and one function's
  settings, and destroys and replaces nothing
- [X] T030 `minion` When the owner asks, open PR 2, with **no** marker and the reason: it changes modules and sign-in on dev.
  **Check**: `gate` passes. #80
- [X] T031 **OWNER** Merge PR 2, approve the full dev release, then run `npm run status -- dev`: without it, the local web app
  refuses its old `config.json`, which lacks `signUp`. **Check**: on dev, **Sign up** is there and works with a password
  and with Amazon (US1.3). **Undo**: revert by pull request; no data changes

**Checkpoint**: production can be planned, and does not exist.

## Phase 4: Before PR 3 is merged, the GitHub environments (US2)

- [X] T032 [US2] **OWNER** Make `prod-plan` and `prod` with the rules of [R3](research.md),
  administrator bypass off included. **Before T052.** Meets: FR-011. **Check**: T033
- [X] T033 [US2] `minion` Read both environments with `gh api` (read only) and report their reviewer, branch, and
  administrator bypass rules. **Check**: `prod` has a reviewer and `main` only, `prod-plan` has `main` only, bypass is off

## Phase 5: PR 3, releasing and owner commands (US2 to US7)

**Needs**: T031. T032 and T033 before the merge. The answers of T078, which are in the contracts.

### Open points for the architect

- [X] T078 [US3] `architect` Settle the five points from the review of PR 1, and one from the review of PR 2, in the
  contracts, and correct the tasks they touch. **Settled on 2026-12-22, and the owner accepted rows 11 and 12 that day.**
  Reasons and what was not chosen: [R16](research.md).

  | # | Point | Answer | Built in | To the owner? |
  |---|-------|--------|----------|---------------|
  | 1 | Saving the apply output; replacing files under `plans/prod/` and `builds/prod/` | [Rights in the state bucket](contracts/access.md#productions-roles): "add" only, except `live.json` | T034, T039, T043 | No |
  | 2 | `sns:Unsubscribe` | Written by topic, not counted as protection, not in part B. Both parts test listing the subscriptions instead | T048 | Row 11, accepted |
  | 3 | A deleted distribution | No new right. Production's guard refuses it, and the owner has a [repair](contracts/release.md#if-the-distribution-is-gone) | T037, T049 | No |
  | 4 | `cloudfront:CreateFunction` under production's name | Cannot be limited. The release stops, and the owner deletes the stray one | T049 | Row 12, accepted |
  | 5 | Dev's release relabels its own things | [How the IDs are found](contracts/access.md#how-the-ids-are-found) | T035, T048 | No |
  | 6 | A failed permit check looks like a normal refusal in the log | A second fixed word, [`check_failed`](contracts/sign-up.md#the-service) | T079 | No |

  Dev's policy text does not change, so the owner does **not** apply the shared bootstrap again after PR 3.

  Meets: FR-013 to FR-015. **Check**: the two contracts agree; each point has an answer in a contract or a task; rows 11
  and 12 of [what cannot be ruled out](contracts/access.md#what-cannot-be-ruled-out) are accepted by the owner, with the
  date, before T055

### Production's own setup

- [X] T034 [US3] `engineer` Tests first, then `infra/bootstrap/prod/` (`main.tf`, `ci.tf`, `certificate.tf`, `fence.tf`,
  `variables.tf`, `outputs.tf`, `versions.tf`, lock file, `tests/prod.tftest.hcl`): the boundary, two roles that trust
  only `prod-plan` and `prod`, the certificate for `app.hs-ssom.org` alone in `us-east-1`, with
  its validation record as an output, and the two fences by ID
  ([R4](research.md)), each made only when its IDs are given. Production's CI roles, their policies, and both fences are
  named `hs-ssom-ci-prod-*`, so that dev's denials cover them, pull requests cannot read them, and production's release
  role, which manages `hs-ssom-prod-*`, cannot change them. Only the boundary is `hs-ssom-prod-boundary`. The certificate
  carries the tags `project` and `environment = "prod"`, and the roles' certificate reads are limited by them, not by
  its ID. Add the root to `scripts/infra-check.ts`.

  In `infra/modules/ci-access`, for production only, the [rights in the state bucket](contracts/access.md#productions-roles),
  tests first in `infra/bootstrap/tests/ci_access.tftest.hcl`. "Add" is the condition of `KeepTestedBundles`:
  - the plan role's `SavePlans`: `GetObject` stays, and `PutObject` on `plans/prod/*` becomes "add";
  - the release role gets "add" on `plans/prod/*/apply.txt`. `KeepReleasedBundles` is split: `GetObject` on
    `builds/prod/*`, "add" on `builds/prod/*.tar.gz`, and `PutObject` without a condition on `builds/prod/live.json` alone.

  A run compares the whole list of each role's statements on `/plans/` and `/builds/` with one written out in the test, as
  `dev_release_may_only_add_tested_bundles` does, and finds no right to delete there. Another shows that dev's documents
  stay the same.

  Meets: FR-011 to FR-015. **Check**: runs for no IDs, only dev's, and both, and for every
  name; sizes and counts within AWS's limits; in a plan from nothing, the text of every policy and of both roles'
  trust is known; the validation output is not copied anywhere; the read-only plan of `infra/bootstrap` shows no change
- [X] T035 [US7] `engineer` Tests first in `scripts/tests/bootstrap.test.ts`, then the mode `prod` in `scripts/bootstrap.ts`, with
  the refusals of the shared mode, state at `bootstrap-prod/terraform.tfstate`, and the typed name `prod`. It reads both
  GitHub environments and stops unless their rules are there, asks about the bypass setting, finds both environments'
  IDs in `scripts/environment-ids.ts` (new, so that T048 can use it too), as
  [How the IDs are found](contracts/access.md#how-the-ids-are-found) says, and says which fence it makes. It
  refuses to delete or replace the roles, boundary, or an issued certificate. It also refuses,
  before asking for approval, a plan in which the text of a policy or of a role's trust is not known yet
  (`after_unknown` in the plan's JSON). The shared mode must accept the ignored files that this one leaves in `infra/bootstrap/prod/`
  (`.terraform/`, `backend_override.tf`), which it refuses today. The contract also has this command end with part B of the
  separation check. T048 adds that step, because its script does not exist yet. Meets: FR-011, FR-013, FR-031.
  **Check**: tests, one with a missing reviewer and one with an unknown policy text. For the IDs, tests first in
  `scripts/tests/environment-ids.test.ts` (new): all five of both; none of production's; some of production's; one of dev's
  missing; two of one name, the second on a later page; the right name with the other environment's tags, and with none; an
  access control and a header policy that the distribution does not use. Nothing it prints holds an ID
- [X] T036 [US3] `engineer` `.github/workflows/pr.yml`: also plan `infra/bootstrap/prod` from an empty state, always. Test first
  in `scripts/tests/workflows.test.ts`. Meets: FR-014, II.5. **Check**: the preview only adds, and names no state

### Release

- [X] T037 [P] [US4] `engineer` Tests first in `scripts/tests/plan-guard.test.ts`, then production's rules in
  `scripts/plan-guard.ts`, as [contracts/release.md "plan"](contracts/release.md#plan) step 5 says: each protection
  switched off or shortened, a distribution deleted, replaced, or forgotten, a `preview_only` plan, and no override even when `ALLOW_DATA_REPLACEMENT` is set. Dev's rules
  and `rebuild.ts` do not change. Meets: FR-016, SC-005, quickstart proof 8. **Check**: a sample plan for each refusal,
  one that replaces each kind of stored data included
- [X] T038 [P] [US2] `engineer` Tests first in `scripts/tests/release-proof.test.ts` (new), then `scripts/release-proof.ts`: the rules
  and messages of [contracts/release.md "check"](contracts/release.md#check-when-a-version-is-refused), from GitHub's
  answers for a full, fast, failed, partly repeated, missing, and unreadable run. It gives the run and attempt that name
  the bundle. Meets: FR-007, FR-008, SC-002. **Check**: tests; anything unclear refuses
- [X] T039 [P] [US2] `engineer` Tests first in `scripts/tests/release-plan.test.ts` (new), then `scripts/release-plan.ts`: the public
  summary (version, live version or "none", address and action of each change), the comparison of
  `compatibility.json.level` with `live.json` (data-model.md "Settings"), and `npm run release:plan -- prod <run>` for the
  owner, in `package.json`: `plan.txt` and `apply.txt`, each from the newest attempt that has it. Meets: FR-010, FR-022, FR-033. **Check**: a sample plan with an ID, address, bucket name, and
  account number prints none of them; a lower level is refused
- [X] T040 [P] [US6] `engineer` Tests first in `scripts/tests/live-check.test.ts` (new), then `scripts/live-check.ts`: every row of
  [contracts/release.md "Checks of the live site"](contracts/release.md#checks-of-the-live-site), up to about 5 minutes
  of retries, never printing the assigned address. The rows about names may be "not yet" only while the stage is
  `attached` (decision 8). The sign-up attempt uses a made-up `.invalid` address. Meets: FR-002, FR-006, FR-025.
  **Check**: tests, one for each row failing
- [X] T041 [P] [US2] `engineer` `prod` in `scripts/publish-web.ts`, tests first in `scripts/tests/publish-web.test.ts`. Its output
  names no bucket or ID. Meets: FR-009, FR-033. **Check**: tests
- [X] T042 [US2] `engineer` Tests first in `scripts/tests/workflows.test.ts`, then a step in `.github/workflows/release.yml` after
  "End-to-end tests": keep the tested bundle as
  [contracts/release.md](contracts/release.md#what-devs-release-adds) says, with `aws s3api put-object --if-none-match`.
  It never runs in a fast release or after a failed test, and holds no plan. Show it in "Release status". Rename no
  step: T038 reads the names. Meets: FR-008, FR-009. **Check**: tests, one that ties the step names to T038
- [X] T043 [US2] `engineer` Tests first in `scripts/tests/workflows.test.ts`, then `.github/workflows/release-prod.yml`: the three
  jobs of [contracts/release.md](contracts/release.md#jobs), `actions: read` for `check` only, `queue: max`, the guard and
  proof from `main`, the code, publishing, and live checks from `version`, and values masked before use. Files go to
  `plans/prod/` and `builds/prod/*.tar.gz` only with `aws s3api put-object --if-none-match '*'`: AWS refuses `aws s3 cp`
  there. The apply output goes to `apply.txt`, with this job's own attempt, also when applying failed, and never to the
  log. The test checks each of these, and that 412 passes for the released bundle only. The test also
  refuses any other trigger, an override, or a workflow file that is not expected. Its list of files gets
  `release-prod.yml` here, and `separation-check.yml` in T048, when that file exists. Actions stay pinned to
  the recorded commits. Each job that signs in also requires its role's unique ID as a secret, as dev's jobs do, to mask
  it in the log. Meets: FR-007 to FR-011, FR-022, FR-025, FR-033, SC-002. **Check**: tests; the first real run is T055

### Owner commands

- [X] T044 [US7] `engineer` Tests first, then one place in `scripts/owner.ts` that reads the environment and asks for the typed
  name; it refuses without a keyboard and in CI. `infra:destroy`, `infra:rebuild`, `test-users`, and `course` refuse
  `prod` with "This command never runs on prod", the first two before reading any state. Files: `scripts/{owner,destroy,rebuild,test-users,course}.ts`
  and their tests. Meets: FR-017, FR-018, FR-031, FR-032, I.5, SC-005. **Check**: tests for each command, and that nothing
  was run first
- [X] T045 [P] [US7] `engineer` `prod` in `scripts/status.ts` (writes `prod-status.local.md`, leaves the local web app's settings
  alone, latest release from `release-prod.yml`) and `scripts/amazon.ts` (names follow the environment; `credentials` asks
  for `prod`; dev's commands keep working). Tests first in `scripts/tests/{status,amazon}.test.ts`. Meets: FR-030, FR-031,
  FR-033. **Check**: tests; Git ignores the new file. **Needs**: T044
- [X] T046 [US7] `engineer` Tests first in `scripts/tests/people.test.ts`, then `prod` in `scripts/people.ts`: `show`, `make-admin`,
  `import` (always **waiting**, no role), `create-owner`, and `allow-amazon`, as
  [contracts/commands.md](contracts/commands.md) says. `create-owner` marks the address as verified, or password reset
  would not work. Run again after a stop at each step, it does only what is missing; an account made again leaves the
  older record suspended without roles, and the administrators counted right. Meets: FR-029, FR-031, US7.3, spec edge
  cases. **Check**: tests; no address is written to a file. **Needs**: T017, T044
- [X] T047 [US5] `engineer` Tests first, then `scripts/restore.ts` and `npm run restore`, as [R12](research.md) and
  [contracts/commands.md "restore"](contracts/commands.md#restore) say. Unit tests in `scripts/tests/restore.test.ts`
  (new): times of 0 to 31 days, a time 29 days ago (US5.2), before the first release, and in the future; added, changed,
  and removed items; everything with `expiresAt` left alone; gained access, with "no" as default and "lesser" as the
  contract defines it; the number of administrators; a class half deleted at the chosen time; the right version of a
  file, delete marks included. In the recovery bucket it writes only under `exports/` and `records/`, exactly as
  [data-model.md](data-model.md#kept-history) says, with no personal details in any object name, and a test checks every name
  it makes. Integration tests in `apps/api/tests/integration/restore.test.ts` (new, beside
  `course-load.test.ts`, which also tests a script): changes on both sides, stopped after each step and finished, an item
  saved meanwhile reported and not overwritten, and `confirm`. Work on DynamoDB's raw item form, which needs no library.
  No `Scan`. Meets: FR-019 to FR-021, FR-023, SC-006, AP-3 to AP-5. **Check**: those tests; the restore record holds
  only times and counts
- [X] T048 [US3] `engineer` The separation check, as [contracts/access.md](contracts/access.md#separation-check) says. Tests
  first, in `scripts/tests/separation-check.test.ts` (new) and `scripts/tests/workflows.test.ts`. Files:
  - `scripts/separation-check.ts`: part A for the workflow, part B as `npm run separation:check` (`package.json`). It
    calls AWS through the `aws` command, as `scripts/publish-web.ts` does, because no new library is allowed. It keeps
    AWS's error text to itself: that text holds the account ID;
  - `.github/workflows/separation-check.yml`: the three jobs. The state bucket's name comes from the secret
    `TF_STATE_BUCKET`, which these kinds of job already have;
  - `scripts/separation-actions.json` (new): for every resource that an "Allow" statement in `infra/modules/ci-access`
    names, the boundary included, its kinds or the reason why it is not checked; and for each kind, its actions and the
    environments that have it, as the contract's table says. A run in `infra/bootstrap/tests/ci.tftest.hcl` compares it
    with the module's statements, for `dev` and `prod`, and fails for a resource without an entry, or for an action on
    one of the five things in the fence that the file lacks;
  - `scripts/bootstrap.ts` and `scripts/tests/bootstrap.test.ts`: the mode `prod` ends with part B, also when there was
    nothing to apply. "Production does not exist yet" is not a pass, but does not make the command fail. Any other
    result that is not a pass does.

  Tests for the workflow: exactly the two triggers; each job's condition, with the same-repository rule for
  `pull-request` and `main` for the other two; `dev` as environment of `dev-release` only; one role for each job,
  with its two secrets: `pull-request` has `AWS_ROLE_PR_PLAN` and `AWS_ROLE_PR_PLAN_ID`, `dev-plan` has
  `AWS_ROLE_MAIN_PLAN` and `AWS_ROLE_MAIN_PLAN_ID`, `dev-release` has `AWS_ROLE_DEPLOY` and `AWS_ROLE_DEPLOY_ID`. Each job
  has the step "Require the AWS settings" before it signs in, as dev's jobs do, and is added to `signingIn` in
  `workflows.test.ts`. No new secret is needed. The new file is in the list of workflows. Tests for the
  script: every row of part A's table is tried, and every row of part B's; only "access denied" passes, while success,
  "not found", 412, a timeout, and a target not found fail; a write only after the list shows the file, and always with
  `If-None-Match`; the header policy's delete uses a made-up version mark, never one that was read; made-up errors with
  an account ID, ARN, and address print none of them; the simulator's answer is read for each resource, with a sample
  whose summary hides an allowed one; "not allowed" where the fence must deny explicitly fails; a missing fence, role,
  or target fails; production not there yet, only partly there, and there.

  More tests: a right is tested against a made-up name inside a real container for items, files, log entries, and saved
  plans; a kind missing in an environment that should have it fails; the Amazon provider is reported as "there" or "not
  there yet" and never fails part B; in part A its "not found" fails; the subscriptions of production's alert topic are
  tried in both parts, and an answer that holds an address prints none of it; `sns:Unsubscribe` and
  `sns:GetSubscriptionAttributes` are in `scripts/separation-actions.json` with their reason, not as checked actions; the
  refusals of `scripts/environment-ids.ts` end part B as failures.

  Meets: FR-013, FR-014, SC-004. **Check**: those tests. The first real run of part B is in T053, of part A in T056.
  **Needs**: T034, T035; after T043, which changes the same test file

### Closed sign-up, the second reason

- [X] T079 [P] [US1] `engineer` Tests first in `apps/api/tests/contract/post-confirmation.test.ts`, then
  `apps/api/src/triggers/post-confirmation/handler.ts`: when `usePermit` throws, the one line `signup.refused` has the reason
  `check_failed`, at the level `error`, as [contracts/sign-up.md](contracts/sign-up.md#the-service) says. It still refuses
  with the same text, and does not log the error. Every other refusal keeps `closed`, at `info`. No page and no alarm
  changes. Meets: FR-006, SC-011. **Check**: those tests: a failing table when reading and when writing the permit gives
  `check_failed`; no permit, used, expired, no address, a password sign-up, and a missing setting give `closed`; each logs
  one line, and none holds the made-up name, address, ID, hash, or error text. **Needs**: T031. In PR 3, so it is on
  production before T063

### Documents and finish

- [X] T049 [P] [US7] `engineer` Documents:
  - `docs/production.md` (new): the owner's steps from [quickstart 2](quickstart.md#2-the-pull-requests-and-steps), each
    using only what earlier ones made; first `tofu init` of `infra/envs/prod`, which `status` and `amazon:addresses`
    need; the exact commands that set the secrets of `prod-plan` and `prod`, each role's
    unique ID included; releasing; **returning to the previous version**; restoring, with who gains access; the `app` record and
    its way back; test alerts; the [repair](contracts/release.md#if-the-distribution-is-gone) when the distribution is gone; a
    release that stops because a CloudFront name is taken (row 12: how to tell the stray one, delete it, release again); the
    two reasons of `signup.refused` and what each asks for; what to do when `prod-plan` or `prod` is changed; the table
    ["When it runs, and what a failure stops"](contracts/access.md#when-it-runs-and-what-a-failure-stops) of the
    separation check;
  - `docs/operations.md` (domain: production's two records beside dev's two, everything else at Squarespace left alone,
    DNSSEC included; recovery, deletes, teardown's list, the same repair for dev, the production bootstrap after a dev
    rebuild, and
    the same table of the separation check), `docs/setup.md` (after a change to a CI role: part B, then part A),
    `docs/amazon-sign-in.md`, `docs/architecture/` (through its model files, never the generated pages), and `README.md`, which says there is no production;
  - one sentence each in the specs 004, 006, and 013 that points here ([plan](plan.md#design)).

  Meets: FR-004, FR-015, FR-021, FR-024, FR-029, SC-009. **Check**: read against the quickstart step by step; links
  resolve; no private value
- [X] T050 `engineer` Finish PR 3: `npm run check`, the cost note, and a search for private values. Record in
  `docs/specs/014-production/verification.md`. Meets: VII.5, VIII.3, FR-033. **Check**: clean, and no private value
- [X] T051 `minion` When the owner asks, open PR 3, with **no** marker and the reason: its full dev run keeps the first bundle.
  **Check**: `gate` passes, and its previews show that dev's plan changes only the code of functions that use what this PR changed (T079's code is already on dev, from PR 85),
  `infra/bootstrap` has no change, and both production roots only add
- [X] T052 **OWNER** After T032, merge PR 3 and approve the full dev release. **Check**: "Release status" shows the bundle as
  kept. Note the commit: it is the version for release 1. **Undo**: revert by pull request; production does not exist yet

**Checkpoint**: production can be released.

## Phase 6: Setting production up, and release 1 (US7)

In this order. Details: [quickstart 2](quickstart.md#2-the-pull-requests-and-steps), steps 6 to 16.

- [X] T053 [US7] **OWNER** `npm run infra:bootstrap -- prod`; add the validation record at Squarespace within 72 hours, for
  good; when the certificate shows `ISSUED`, add the secrets of both GitHub environments. Meets: FR-001, FR-011.
  These include each role's unique ID, set as [docs/setup.md](../../setup.md#4-add-github-secrets) shows for dev's,
  with the commands for production's roles and environments in `docs/production.md` (T049).
  **Check**: only adds: one boundary, two roles with their policies, one certificate, the fence around dev. It ends with
  "production does not exist yet", which is expected here and is not a pass. The plan shows every
  policy in full. Read them against [what the owner sees](contracts/access.md#productions-roles)
- [X] T054 [US3] **OWNER** Accept what building added to
  [what cannot be ruled out](contracts/access.md#what-cannot-be-ruled-out) after 2026-12-22, when rows 1 to 12 were
  accepted. An agent compares the list with
  that day's and shows you each new row. Meets:
  FR-015. **Check**: the contract's date of acceptance covers every row
- [X] T055 [US2] **OWNER** **Release 1** of T052's version: read the summary and `release:plan`, then approve. Confirm the alert
  email from AWS. Run `infra:bootstrap -- prod` again, which adds the fence around production. **No dev release from the
  start of this task to its end.** Meets: FR-007 to FR-013, FR-027. **Check**: everything is added; the live checks pass at
  the assigned address, with those about `app.hs-ssom.org` "not yet"; the second bootstrap adds only the fence, and
  **part B passes** at its end, with the Amazon provider "not there yet", which is expected. If it does not, stop here
- [X] T056 [US3] **OWNER** Part A of the [separation check](contracts/access.md#part-a-real-attempts-with-devs-real-roles):
  start `separation-check.yml` on `main`, and approve its `dev` job. When you ask, a `minion` opens a pull request from
  the newest `main` with one empty commit, on a branch named `separation-check`. It says there that it is never merged,
  and uses no marker: `[skip ci]` in the commit would skip the check. After the run it closes the pull request unmerged
  and deletes the branch. An agent records the results. Meets: SC-004. **Check**: every attempt is "refused" in all
  three jobs. **One "ALLOWED" or "unclear" stops the work**: no owner account, no `app` record, no Amazon
- [X] T057 [US7] **OWNER** `create-owner` with the address of your Amazon account, sign in with the emailed password, then
  `make-admin`. **Needs**: T056 passed. Meets: FR-029, US7.1, US7.3. **Check**: `/admin` opens at the assigned address
- [X] T058 [US1] **OWNER** Add the `app` record at Squarespace, a CNAME to the site's assigned address
  ([steps and way back](quickstart.md#adding-the-app-record-step-15)). **Needs**: T055, which makes that address, and T056
  passed. Meets: FR-001, FR-003, FR-004. **Check**: `https://app.hs-ssom.org` shows the site; every other record is
  unchanged; dev works; `hs-ssom.org` and `www` redirect to `https://app.hs-ssom.org` (changed on 2026-12-27 by the
  owner; until then they were to keep showing "Coming Soon"). **Undo**: delete the `app` record
- [X] T059 [US7] **OWNER** `amazon:addresses -- prod`, register a **new** security profile at Amazon, with
  `https://app.hs-ssom.org/privacy` as its privacy page, then `amazon:credentials -- prod`. Meets: FR-030. **Check**: "Stored"

## Phase 7: PR 4 and release 2, the finished site (US1, US7)

**Needs**: T058 and T059.

- [X] T060 [US1] `engineer` In `infra/envs/prod/variables.tf`, change two defaults: `amazon` to `true` and `domain_stage` to
  `"main"`. That is how release 2 turns Amazon on and makes the name the main address: no workflow passes either value. In
  `compatibility.json`, `level` 2. Change the tests of T021 first. Leave the
  full checks to `gate`, and record what T053 to T059 showed in `docs/specs/014-production/verification.md`.
  Meets: FR-001, FR-002, FR-025, FR-030. **Check**: `infra:check`; the pull request's preview resolves with Amazon on; dev has
  no change; no private value
- [X] T061 `minion` When the owner asks, open PR 4, with **no** marker and the reason: production accepts only a full run.
  **Check**: `gate` passes. #96
- [X] T062 [US2] **OWNER** Merge PR 4, approve the full dev release, then do **release 2** of that version. Then run
  `npm run separation:check`, or ask an agent to. Meets: US2.1, US2.2, FR-025, SC-004. **Check**: all live checks pass at
  `https://app.hs-ssom.org`, with none "not yet"; part B passes, with the Amazon provider "there". If part B does not pass:
  no T063 and no dev release until it is fixed
- [X] T063 [US7] **OWNER** `allow-amazon`, **do T066 first within its 15 minutes**, then Continue with Amazon and connect it with
  the password. If the permit ran out, run the command again. Meets: US7.2, US7.3. **Check**: both ways lead to the same
  account

**Checkpoint**: production is finished, and not yet proven.

## Phase 8: Proof and practice (all stories)

By the owner on production. An agent records each result in `docs/specs/014-production/verification.md`, without private
values. The numbers are those of [quickstart 3](quickstart.md#3-proof).

- [X] T064 [US1] **OWNER** Proof 1 and 2: every form of the address, on a computer and a phone; dev, and its account on
  production; `hs-ssom.org` and `www`, which redirect. Meets: SC-001, US1.1 to US1.3, US1.6, US3.4. **Check**: as the table says
- [X] T065 [US1] **OWNER** Proof 3 and 4: sign-up as a stranger in each way, with a second Amazon account, then AWS's event history.
  Meets: FR-006, SC-011. **Check**: refused; no account; no name or address in logs or the history. **If there is one:
  stop, and an agent takes it to the architect**
- [ ] T066 [US7] **OWNER** Proof 5: with the second Amazon account, while the permit of T063 is valid and unused. Meets: US7.3.
  **Check**: refused
- [ ] T067 [US2] **OWNER** Proof 6 and 7: a fast version, one not on `main`, one whose dev run failed, and a good one rejected.
  If no failed run exists, T038's test stands for it, and the record says so. Meets: SC-002, US2.3, US2.4. **Check**: each
  refused with its reason; nothing changed
- [ ] T068 [US4] **OWNER** Proof 9: teardown, rebuild, `test-users`, and `course` for `prod`. Proof 8 is T037's test. Meets: SC-005,
  FR-032. **Check**: each refuses
- [ ] T069 [US6] **OWNER** Proof 10: a test alert in dev, then in production. Meets: SC-008, FR-027. **Check**: two emails within 15
  minutes, "dev" and "prod" in their subjects. **So far**: the production alert came on 2026-12-29
  ([015](../015-open-sign-up/verification.md#production-still-closed)). The dev alert is not recorded there
- [ ] T070 [US5] **OWNER** **Restore practice** ([steps](quickstart.md#3-proof)): change, delete, restore, restore the way back,
  `confirm`. Note the class and date of the delete for T076. Meets: FR-019 to FR-021, FR-024, SC-006. **Check**: "Matches the
  chosen time", every file opens, and the time it took is written down. **So far**: on 2026-12-29 a delete and a restore
  were practised ([015](../015-open-sign-up/verification.md#production-still-closed)), ending with "Matches the chosen
  time". The way back, `confirm`, the files, and the time it took are not recorded there

### PR 5: version 3, for the practice

- [ ] T071 [US3] `engineer` The first small correction found in Phase 8, or a small wording fix in `docs/production.md` that the
  owner met, with the records so far. A return to a previous version needs a version after release 2. Meets: FR-024.
  **Check**: the checks of T029
- [ ] T072 `minion` When the owner asks, open PR 5, with **no** marker, although it may hold only documents, and the reason:
  production accepts only a full run. **Check**: `gate` passes
- [ ] T073 [US3] **OWNER** Proof 11: write `status -- prod` and note the release's settings, merge PR 5 and approve its full dev
  release, and compare. Meets: SC-003, US3.1. **Check**: no difference in production
- [ ] T074 [US5] **OWNER** **Previous version practice**: release version 3, then version 2 again, then version 3. Meets: FR-022,
  FR-024, SC-007, US5.4. **Check**: each needs your approval; people, courses, and files are the same each time; the times
  are written down

### Closing

- [ ] T075 **OWNER** At least a day later, look up the month's cost before credits; an agent compares it with
  [the plan](plan.md#cost-impact) and corrects the note there. Meets: FR-028, SC-010, I.1. **Check**: at most USD 5
  for both environments; if more, work stops and the owner decides
- [ ] T076 [US5] **OWNER** 29 or 30 days after T070: the class deleted there is still in the history, and after 35 days it is gone.
  Does **not** hold up closing. Meets: US5.2, FR-023. **Check**: old versions of its files are listed, then not
- [ ] T077 `engineer` Close: every success criterion in `docs/specs/014-production/verification.md` with its result or "not
  verified", the alarms' state (read only), the status in `README.md`, a last search for private values, and for the `product-expert`
  a list of what "Done When" in spec.md still lacks. Meets: spec "Done When", SC-009, V.4. **Check**: the `product-expert` accepts it
  against the spec

## Stories and tasks

| Story | Independent test (spec.md) | Built in | Proven in |
|-------|----------------------------|----------|-----------|
| US1 The address, closed sign-up | T064, T065 | T016, T018 to T021, T027, T060, T079 | T058, T062, T064, T065 |
| US2 Release by hand | T067 | T010, T032, T038, T039, T041 to T043 | T055, T062, T067 |
| US3 Separation | T056, T073 | T006 to T009, T012, T026, T028, T034, T036, T048, T078 | T055, T056, T073 |
| US4 No accidental loss | T068 | T021, T027, T037 | T068 |
| US5 Go back in time | T070, T074 | T024, T047 | T070, T074, T076 |
| US6 Know that it works | T069 | T011, T025, T040 | T055, T062, T069 |
| US7 First setup | T053 to T063 | T017, T023, T035, T044 to T046, T049 | T053 to T063, T066 |

## Dependencies

```text
T002 → T003 → T005, T006, T011, T012
T006 → T007, T008 → T009 → T010 → T013;  T011, T012 → T013 → T014 → T015
T015 → T016 → T018, T019 → T020;  T017 → T018
T015 → T021 → T023, T024, T025, T026 → T027 → T028 → T029 → T030 → T031
T016, T018 → T027;  T020 → T029
T003 → T078 (the answers) → T034, T035, T037, T039, T043, T048, T049;  T078 (rows 11 and 12 accepted) → T055
T031 → T034 → T035, T036;  T037 to T041 → T042 → T043;  T044 → T045, T046, T047
T034, T035, T043 → T048;  T031 → T079;  T034 to T048, T079 → T049 → T050 → T051 → T052;  T031 → T032 → T033 → T052
T005, T052 → T053 → T054 → T055 → T056 → T057 → T058 → T059 → T060 → T061 → T062 → T063 (with T066 inside it)
T063 → T064, T065, T067 to T070 → T071 → T072 → T073 → T074 → T075 → T077;  T070 → T076
```

## Parallel examples

- T005 with everything in Phases 1 to 5: only production's setup waits for it.
- T079 with everything in Phase 5.
- T023, T024, and T025 change different modules. T016 and T017 touch different packages.
- T037 to T041 are separate scripts, each with its own test file. T032 can be done any time after T031.

## Undoing it

Each merge and release above has its **Undo**. The rest is in the plan's [Rollback](plan.md#rollback). From T055 on,
production is never removed by a command: that needs the owner's written decision (I.5).

## Implementation strategy

**First useful result**: PR 1 alone makes dev safer and can stay whatever happens next. PR 2 changes nothing for dev's
users. Production has no visitors until T058, so everything before it can be repeated or left. The spec closes with
T077; T076 follows later.
