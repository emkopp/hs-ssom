---
description: "Task list for the walking skeleton"
---

# Tasks: Walking Skeleton

**Input**: Design documents in `specs/001-walking-skeleton/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md),
and the [constitution](../../.specify/memory/constitution.md)

**Tests**: Required by the constitution (VII). In each story, write the tests first and see
them fail before implementing.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Agents may prepare instructions and check
  results with read-only access, but MUST NOT perform them (II.6). Never mark one done
  without the owner's confirmation. Stop and ask when a task is blocked by one.
- Agents MUST NOT apply, destroy, change AWS or OpenTofu state, or start or approve a
  release. Agents commit or push only when the owner asks.
- A task is done only when its tests, lint, and typecheck are clean, `tofu validate` and
  `tofu plan` are clean for infrastructure it touches, and the cost note is current
  (VII.5). A real plan is impossible before bootstrap (T040), and a module cannot be
  planned until it is wired into dev. In those cases, finish the work, leave the box
  unchecked, note "awaiting plan" in `verification.md`, and continue. This does not block
  later tasks up to the one that first gives a real plan: T042 for Foundational, T066
  for US1.
- A test-writing task stays unchecked until the matching code makes its tests pass. Note
  "awaiting implementation" in `verification.md` and continue. A task that uses the test is
  not blocked by this unchecked box.
- Record any new non-obvious decision as an ADR in `docs/adr/` (VIII.5).
- This is a public repository. Never write emails, account IDs, role ARNs, credentials,
  tokens, state, or plan files into it.
- Record every check, measurement, and owner confirmation in
  `specs/001-walking-skeleton/verification.md`, without private values. V1–V12 refer to
  "To verify during implementation" in research.md. If a check fails, follow its "If it
  fails" column; ask before changing the design (VIII.6).
- Explain non-obvious conventions briefly when introducing them (VIII.7).

## Format: `- [ ] ID [P?] [Story?] Description with file path`

**[P]** means it can run alongside neighboring [P] tasks: different files, and no
dependency on an unfinished task in that group.

---

## Phase 1: Setup

**Purpose**: Repository, tools, and local quality checks. No AWS needed.

- [X] T001 Create `specs/001-walking-skeleton/verification.md` with sections for V1–V12, success criteria SC-001–SC-010, memory measurements, alarm tests, and cost checks
- [X] T002 Create `.gitignore` covering dependencies, build output, local state, plan files, `*.tfvars`, env files, Playwright output, and `.claude/settings.local.json`, per "Public repository safeguards" in `specs/001-walking-skeleton/plan.md`
- [X] T003 OWNER Install Node.js 24, OpenTofu 1.12 or later, tflint, Trivy, k6, and a container runtime; record versions in `specs/001-walking-skeleton/verification.md`
- [X] T004 Look up current stable versions of every tool, package, provider, and GitHub Action named in the plan (V11) and record the chosen exact versions in `specs/001-walking-skeleton/verification.md`
- [X] T005 Create the npm workspaces root in `package.json` with `.nvmrc`, exact versions, the script names in `contracts/operations.md`, and a committed `package-lock.json`
- [X] T006 Create strict shared TypeScript settings in `tsconfig.base.json` and root references in `tsconfig.json`
- [X] T007 [P] Scaffold `packages/shared/package.json`, `packages/shared/tsconfig.json`, and `packages/shared/src/index.ts`
- [X] T008 [P] Scaffold the Hono workspace in `apps/api/package.json`, `apps/api/tsconfig.json`, and the folders under `apps/api/src/` shown in the plan
- [X] T009 [P] Scaffold the React and Vite workspace in `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts` (proxy `/api` to the local API), and `apps/web/index.html`
- [X] T010 Configure lint and format checks in `eslint.config.js` and `.prettierrc`, and wire `npm run check` in `package.json`
- [X] T011 Configure Vitest projects (unit, contract, integration, including `scripts/tests/`) in `vitest.config.ts` and wire `npm test` and `npm run test:integration` in `package.json`
- [X] T012 [P] Define DynamoDB Local in `compose.yaml` and its table setup in `scripts/local-tables.ts`, matching key schemas data-model.md `notes.userId`, `notes.sk`, and `approved-emails.email`

---

## Phase 2: Foundational (blocks all stories)

**Purpose**: Shared code, the base modules, first-time AWS setup, and a thin deployed path
through CI.

### Application groundwork

- [X] T013 [P] Write failing tests for the logger and metric writer, including that tokens, emails, request bodies, and `Authorization` are never output, in `apps/api/tests/unit/logger.test.ts`
- [X] T014 Implement the JSON logger and embedded metric writer per "Observability" in plan.md in `apps/api/src/lib/logger.ts` and `apps/api/src/lib/metrics.ts`
- [X] T015 [P] Define the shared error body and runtime-config schemas per `contracts/api.openapi.yaml` and `contracts/web-and-auth.md` in `packages/shared/src/errors.ts` and `packages/shared/src/config.ts`, and export them from `packages/shared/src/index.ts`
- [X] T016 Write failing tests for correlation IDs, `x-correlation-id`, error mapping, and rejecting requests by default in `apps/api/tests/unit/app.test.ts`
- [X] T017 Create the Hono base with correlation ID, `x-correlation-id`, error mapping, and an injected authentication step that rejects by default in `apps/api/src/lib/app.ts` and `apps/api/src/lib/errors.ts`
- [X] T018 Write failing tests that local-only code is never bundled, for page-path rewriting in `infra/modules/web/path-rewrite.js`, and for publish upload order and `config.json` output, in `scripts/tests/delivery.test.ts`
- [X] T019 Create the ARM64 esbuild bundler with reproducible zips and a check that `apps/api/src/local/` is never bundled in `scripts/build.ts`
- [X] T020 Write failing tests for loading valid, invalid, and missing runtime configuration in `apps/web/tests/config.test.ts`
- [X] T021 [P] Create the web shell with TanStack Router, TanStack Query, runtime `config.json` loading, a minimal home page, and a not-found page in `apps/web/src/main.tsx` and `apps/web/src/routes/`

### Infrastructure groundwork

- [X] T022 [P] Verify V2 (OpenTofu with `aws login` credentials) from current documentation and record the finding in `specs/001-walking-skeleton/verification.md`
- [X] T023 [P] Confirm the current GitHub token subject formats, including owner and repository IDs (V3 documentation step), and record them in `specs/001-walking-skeleton/verification.md`
- [X] T024 OWNER Confirm that OpenTofu works with your `aws login` sign-in (V2), before T033, and record it in `specs/001-walking-skeleton/verification.md`
- [X] T025 Create bootstrap providers, exact version pins, variables with a sensitive alert email, and the USD 1 budget (credits and refunds excluded; actual and forecast over 100%) in `infra/bootstrap/versions.tf`, `infra/bootstrap/variables.tf`, and `infra/bootstrap/budget.tf`
- [X] T026 Add the state bucket with the protections and expiry rules in plan.md "Infra changes", with every resource depending on the budget (I.4), in `infra/bootstrap/state.tf`
- [X] T027 Create the web module (private bucket, CloudFront with OAC, page-path function in `infra/modules/web/path-rewrite.js`, security headers, HTTPS redirect, and an `/api/*` behavior that is added only when an API origin is given) in `infra/modules/web/`
- [X] T028 [P] Create the monitoring base module (SNS topic, sensitive email subscription, topic policy) in `infra/modules/monitoring/`
- [X] T029 Wire the web and monitoring modules with separate backend keys and `use_lockfile` in `infra/envs/dev/` and `infra/envs/prod/`
- [X] T030 Write the permissions boundary and all three CI roles for **every resource this feature will create** (including data, auth, API, probe, and scheduler), per plan.md "IAM changes" (including read-only access to bootstrap resources and state for `ci-pr-plan`), with exact trust subjects, the OIDC provider, an inline comment on each wildcard, and dependence on the budget, in `infra/bootstrap/ci.tf`
- [X] T031 Wire `npm run infra:check` (`fmt` check, `validate` for bootstrap, dev, and prod without a backend, tflint, Trivy) in `scripts/infra-check.ts` and `.tflint.hcl`
- [X] T032 Generate and commit provider locks for `windows_amd64` and `linux_amd64` in `infra/bootstrap/.terraform.lock.hcl`, `infra/envs/dev/.terraform.lock.hcl`, and `infra/envs/prod/.terraform.lock.hcl`
- [X] T033 Create the bootstrap script in `scripts/bootstrap.ts`: first-time mode (budget and bootstrap with local state, then migrate state to the bucket) and update mode per "Later bootstrap changes" in `contracts/operations.md`; stop on any error; owner confirmation required. Write tests first in `scripts/tests/bootstrap.test.ts`: first-time mode starts with local state, migrates state only after a successful apply, stops on any error, and needs confirmation (T026 dependencies enforce budget-first); and update mode makes its refusals
- [X] T034 Create the web publish script (keep old hashed assets; write `config.json` per "Runtime configuration" in `contracts/web-and-auth.md`: skip it while no sign-in outputs exist and fail if only some do; never upload a copy from the build folder; upload `index.html` last without caching; invalidate) in `scripts/publish-web.ts`

### Pipeline

- [X] T035 Create pull request checks and one PR plan job that always runs: it plans dev, and also `infra/bootstrap` when that folder changes (otherwise it reports "unchanged"), read-only and without a state lock. Add a `gate` job that fails on any failed or skipped needed job, fork PRs getting no AWS access, pinned actions, read-only default permissions, and masked values, per `contracts/operations.md`, in `.github/workflows/pr.yml`
- [X] T036 Create the `main` and release workflow (saved plan and bundles to the private state bucket, `dev` environment approval, apply that exact plan, publish web, smoke test (home page loads over HTTPS and HTTP redirects), one release at a time, no public plan artifacts) in `.github/workflows/release.yml`
- [X] T037 [P] Write owner instructions for "First-time setup order" and "Later bootstrap changes", including repository settings, in `docs/setup.md`

### First deployment

- [X] T038 Review all files for private values, and remove the temporary Sync Impact Report comment from `.specify/memory/constitution.md` before the first commit
- [X] T039 OWNER Create the public GitHub repository, make the first commit and push (a release run may start and fail before AWS setup exists; approve nothing yet), and record this in `specs/001-walking-skeleton/verification.md`
- [X] T040 OWNER **First** create the GitHub `dev` environment with its protections (`main` only, owner approval), because the deploy role trusts any job that names it. Then run `scripts/bootstrap.ts` through `npm run infra:bootstrap -- first-time`; confirm the budget was created first (SC-009) and that the AWS project allowed every resource (V1); record in `specs/001-walking-skeleton/verification.md`
- [X] T041 OWNER Following `docs/setup.md`, confirm the `dev` environment protections set before T040, then set branch protection (required `gate`, no bypass), the `dev` environment (`main` only, owner approval, self-review allowed), and the masked settings; record V4 in `specs/001-walking-skeleton/verification.md`
- [X] T042 OWNER Open a pull request, confirm the observed token subjects (V3) and a clean dev plan, merge, approve the release, and confirm the SNS email subscription; record in `specs/001-walking-skeleton/verification.md`
- [X] T043 Verify with read-only requests that the dev site loads over HTTPS, HTTP redirects, security headers are present, and the bucket is not public; record in `specs/001-walking-skeleton/verification.md`

**Checkpoint**: A placeholder page is live through CI. If a bootstrap permission must be
fixed to reach this point, that is part of first-time setup. **After it, an `infra/bootstrap`
change is merged first, then applied only by the owner (II.5): stop and ask the owner to
follow "Later bootstrap changes" in `contracts/operations.md`.**

---

## Phase 3: User Story 1 - Keep a note across a refresh (P1) 🎯 MVP

**Goal**: An approved user signs up, signs in, adds notes, and sees only their own after a
refresh.

**Independent Test**: spec.md User Story 1: sign up, add a note, refresh, and confirm a
second user cannot see it.

### Contract first, then tests

- [X] T044 [US1] Define Zod schemas for create and list per `contracts/api.openapi.yaml`, applying data-model.md `Note.text`, `Note.noteId`, and `Note.createdAt`, in `packages/shared/src/notes.ts`, and export them from `packages/shared/src/index.ts`
- [X] T045 [P] [US1] Write failing unit tests for text rules (data-model.md `Note.text`, including emoji) and cursor handling in `apps/api/tests/unit/notes-validation.test.ts`, and for the add and list failure metrics in `apps/api/tests/unit/notes-metrics.test.ts`
- [X] T046 [P] [US1] Write failing contract tests for GET and POST responses and errors (including 400, 409, 413, 415, 503) and agreement with the OpenAPI file in `apps/api/tests/contract/notes.test.ts`
- [X] T047 [P] [US1] Write failing DynamoDB Local tests for order, paging, two-user isolation, repeat and conflicting create, and collision handling in `apps/api/tests/integration/notes.test.ts`
- [X] T048 [P] [US1] Write failing tests for pre sign-up approval, refusal, email normalizing, refusal metric, unexpected errors, and no email in logs in `apps/api/tests/unit/pre-signup.test.ts`
- [X] T049 [P] [US1] Write failing web tests for loading, empty, list error, kept text, retry key, load more, text-only rendering, and 401 handling in `apps/web/tests/notes.test.tsx`

### Infrastructure

- [ ] T050 [US1] Create both tables and the two test-user SecureString entries in `infra/modules/data/`: keys data-model.md `notes.userId`, `notes.sk`, `approved-emails.email`; TTL on `Idempotency.expiresAt`; dev and prod protection per "Data lifetime"
- [X] T051 [US1] Implement notes create and list storage with data-model.md `notes.userId`, `notes.sk`, `Note.noteId`, `Note.text`, `Note.createdAt`, `Idempotency.noteId`, `Idempotency.createdAt`, `Idempotency.textHash`, and `Idempotency.expiresAt` in `apps/api/src/data/notes.ts`

### API and sign-up

- [X] T052 [US1] Write failing tests for bad signatures, expired tokens, wrong app client or token type, and untrusted identity headers in `apps/api/tests/unit/auth.test.ts`
- [X] T053 [US1] Implement GET and POST, validation, body limit, caller identity from verified claims only (data-model.md `User.sub`), `token_use` check, timing logs, and failure metrics for add and list in `apps/api/src/routes/notes/app.ts`
- [X] T054 [US1] Add the Lambda entry that reads only gateway-verified claims in `apps/api/src/routes/notes/lambda.ts`
- [X] T055 [US1] Add the local Node server with JWKS token verification (dev pool, or a throwaway test key in tests) in `apps/api/src/local/server.ts` and `apps/api/src/local/auth.ts`, and wire `npm run dev` in `package.json`
- [X] T056 [US1] Write failing DynamoDB Local tests for checking, adding, removing, and listing approved emails, including letter case and surrounding spaces, in `apps/api/tests/integration/approved-emails.test.ts`
- [X] T057 [US1] Implement shared approved-email data access (check, add, remove, list) in `apps/api/src/data/approved-emails.ts`, and the pre sign-up check using data-model.md `approved-emails.email` and `User.email` in `apps/api/src/triggers/pre-signup/handler.ts`
- [X] T058 [US1] Write failing tests for email command input and environment checks in `scripts/tests/emails.test.ts`, and for web sign-in, refresh, protected pages, and clearing cached notes at sign-out in `apps/web/tests/auth.test.tsx`
- [X] T059 [US1] Create the owner command to add, remove, and list approved emails, writing data-model.md `approved-emails.email` and `approved-emails.addedAt`, without logging to files, using `apps/api/src/data/approved-emails.ts`, in `scripts/emails.ts`

### Web

- [X] T060 [US1] Implement PKCE sign-in, callback, `sessionStorage` tokens, one refresh attempt, protected route, and sign-out (revoke, clear cache, logout) per `contracts/web-and-auth.md` in `apps/web/src/auth/` and `apps/web/src/routes/`
- [X] T061 [US1] Implement the notes page with add and list and every state in "Notes page behavior", using shared schemas and data-model.md `Note.text`, in `apps/web/src/features/notes/`

### Wiring and observability

- [ ] T062 [US1] Create the auth module (Essentials pool, case-insensitive verified email per data-model.md `User.email`, password rule per `User.Password`, domain, managed login branding, public client without email-change scope, existence-error protection, recovery by email, callbacks with localhost in dev only, trigger, role, invoke permission, log group, tracing) in `infra/modules/auth/`. Verify the trigger time limit
- [ ] T063 [US1] Create the API module (HTTP API, JWT authorizer with `openid`, GET and POST routes, throttles, access log, `notes` function with reserved concurrency, least-privilege role, 14-day logs, tracing) per plan.md in `infra/modules/api/`
- [ ] T064 [US1] Create the probe job with an `auth-pages` check for the sign-in and forgot-password pages (requests run together, each limited to 5 seconds; every run reports `ProbeFailure` 1 or 0 for the check), with tests that include slow requests, in `apps/api/src/jobs/probe/handler.ts` and `apps/api/tests/unit/probe.test.ts`
- [ ] T065 [US1] Add the probe function, 5-minute schedule, roles, and alarms `auth-pages`, `sign-in-failures`, `sign-up-errors`, `note-add-failures`, `note-list-failures`, and `api-5xx`, as defined in plan.md, in `infra/modules/monitoring/`
- [ ] T066 [US1] Wire data, auth, API, and monitoring, the `/api/*` origin, Content Security Policy addresses, and runtime-config outputs in `infra/envs/dev/main.tf`, `infra/envs/dev/outputs.tf`, `infra/envs/prod/main.tf`, and `infra/envs/prod/outputs.tf`; add smoke checks in `.github/workflows/release.yml` that `/api/notes` rejects a request without a token and that `config.json` exists and is valid (required from this release on); then get a clean dev plan, check that it shows no secret values (first part of V8), and close any "awaiting plan" tasks

### End to end, release, and checks

- [ ] T067 [US1] Write the Playwright journey (sign in, add, refresh, sign out and in, two-user isolation) reading credentials from Parameter Store with traces and video off in CI in `tests/e2e/notes.spec.ts` and `playwright.config.ts`
- [ ] T068 [US1] Run Playwright after release, with masked credentials, in `.github/workflows/release.yml`
- [ ] T069 [US1] OWNER Merge and approve; approve two test addresses, sign up both users, and set their Parameter Store values (the first release tests are expected to fail before these users exist); then rerun the release tests; check that the probe reaches the sign-in pages (V5) and that stored state holds no secret values and the plan roles can decrypt the two test-user entries and no other parameter (rest of V8, ADR 0014); record results in `specs/001-walking-skeleton/verification.md`
- [ ] T070 [US1] OWNER Run the quickstart.md section C checks for sign up (SC-001 timing waits for T096), not approved, bypass, persist, limits, isolation when listing (cross-user delete waits for T088), token, retry, reset, and direct path; request a password reset 10 times each for a known and an unknown address, within AWS request limits, and compare messages and screens (V12; if they differ, stop and decide whether to change the requirement or the design); record SC-002, V6, V7, and V12 in `specs/001-walking-skeleton/verification.md`
- [ ] T071 [US1] Compare the planned US1 resources and observed read-only usage with "Cost impact" in `specs/001-walking-skeleton/plan.md`, and update it

**Checkpoint**: MVP. The browser-to-database path works on dev.

---

## Phase 4: User Story 2 - Ship a change through a pull request (P2)

**Goal**: Prove that only merged, approved changes reach dev. The pipeline was built in
Phase 2; this story hardens and proves it.

**Independent Test**: spec.md User Story 2 and quickstart.md section D.

- [ ] T072 [P] [US2] Write failing tests for a plan guard that rejects deleting or replacing the user pool or a table unless overridden, in `scripts/tests/plan-guard.test.ts`
- [ ] T073 [US2] Implement the guard in `scripts/plan-guard.ts`
- [ ] T074 [US2] Add the guard, an owner-only manual override, stale-plan failure, and release status to `.github/workflows/release.yml`
- [ ] T075 [US2] Audit `.github/workflows/pr.yml` and `.github/workflows/release.yml` against "Delivery pipeline" and "Public repository safeguards", including logs for private values; record findings in `specs/001-walking-skeleton/verification.md`
- [ ] T076 [US2] OWNER Run quickstart.md section D, including a failing check and a release attempt from another branch, and check the fork rule by review or test; record SC-006 in `specs/001-walking-skeleton/verification.md`
- [ ] T077 [US2] Confirm that pipeline storage and runs add no unexpected AWS cost and update "Cost impact" in `specs/001-walking-skeleton/plan.md`

**Checkpoint**: Delivery path proven.

---

## Phase 5: User Story 3 - Delete a note (P3)

**Goal**: A user deletes their own notes safely and repeatably.

**Independent Test**: Add two notes, delete one, refresh, and only the other remains.

- [ ] T078 [US3] Add the note ID path schema (data-model.md `Note.noteId`) to `packages/shared/src/notes.ts`
- [ ] T079 [P] [US3] Add failing contract tests for 204 and invalid IDs in `apps/api/tests/contract/notes-delete.test.ts`, and a failing unit test for the delete failure metric in `apps/api/tests/unit/notes-delete-metrics.test.ts`
- [ ] T080 [P] [US3] Add failing integration tests for delete, repeat delete, another user's ID, and a repeat create after delete in `apps/api/tests/integration/notes-delete.test.ts`
- [ ] T081 [P] [US3] Add failing web tests for delete success, failure, and already-deleted in `apps/web/tests/notes-delete.test.tsx`
- [ ] T082 [US3] Implement delete storage using data-model.md `notes.userId`, `notes.sk`, and `Note.noteId` in `apps/api/src/data/notes.ts`
- [ ] T083 [US3] Implement the DELETE route and its failure metric in `apps/api/src/routes/notes/app.ts`
- [ ] T084 [US3] Add the delete control and states in `apps/web/src/features/notes/`
- [ ] T085 [US3] Add the DELETE route in `infra/modules/api/` and the `note-delete-failures` alarm in `infra/modules/monitoring/`
- [ ] T086 [US3] Extend the journey with delete and cross-user delete attempts in `tests/e2e/notes.spec.ts`
- [ ] T087 [US3] Update the delete cost estimate under "Cost impact" in `specs/001-walking-skeleton/plan.md`
- [ ] T088 [US3] OWNER Merge, approve, check delete in two tabs, and run the cross-user delete part of the quickstart.md Isolation check; record SC-003, covering listing and delete, and the results in `specs/001-walking-skeleton/verification.md`

**Checkpoint**: All note actions work.

---

## Phase 6: User Story 4 - Landing page (P4)

**Goal**: A public page that explains the site and leads to sign-up or sign-in.

**Independent Test**: Open the site in a private window; it loads without sign-in and offers
both actions.

- [ ] T089 [P] [US4] Write failing tests that the landing page needs no sign-in, calls no API, and offers both actions in `apps/web/tests/landing.test.tsx`
- [ ] T090 [P] [US4] Write failing tests for the probe `landing` check (home page succeeds; `/api/notes` without a token returns 401), including reporting 0 on success, 1 on failure or a slow request, and both checks finishing within the function timeout, in `apps/api/tests/unit/probe-landing.test.ts`
- [ ] T091 [US4] Build the landing page per `contracts/web-and-auth.md` in `apps/web/src/routes/`
- [ ] T092 [US4] Add the `landing` check, running all probe requests together with a 5-second limit each and reporting 1 or 0 for each check on every run, to `apps/api/src/jobs/probe/handler.ts`
- [ ] T093 [US4] Add the `landing` alarm, treating missing data as failure, in `infra/modules/monitoring/`
- [ ] T094 [US4] Add the signed-out landing check to `tests/e2e/landing.spec.ts`
- [ ] T095 [US4] After T085, confirm 10 alarm metrics and 6 custom metrics in the dev plan, and update "Cost impact" in `specs/001-walking-skeleton/plan.md`
- [ ] T096 [US4] OWNER Merge, approve, and check the landing and HTTPS rows of quickstart.md section C; with an approved address that has no account, time the path from the landing page to the first saved note; record SC-001 and SC-005 in `specs/001-walking-skeleton/verification.md`

**Checkpoint**: Public entry point is live and monitored.

---

## Phase 7: User Story 5 - Rebuild and watch cost (P5)

**Goal**: Dev can be destroyed and recreated from documented commands, with cost warnings.

**Independent Test**: quickstart.md sections F and G.

- [ ] T097 [P] [US5] Write failing tests that teardown rejects unknown environments, prod, bootstrap, and missing typed confirmation, and that rebuild rejects a changed tree or a commit not on `origin/main`, in `scripts/tests/destroy-rebuild.test.ts`
- [ ] T098 [US5] Implement single-command dev teardown in `scripts/destroy.ts`
- [ ] T099 [US5] Implement guarded rebuild (build, apply, publish web) in `scripts/rebuild.ts`, reusing `scripts/publish-web.ts`
- [ ] T100 [US5] Confirm dev settings allow complete teardown (web bucket emptying, protection off, declared log groups) and make fixes in `infra/modules/` and `infra/envs/dev/`
- [ ] T101 [US5] Write teardown, rebuild, "After a rebuild", kept resources and costs, approved-email management, "Diagnosing a request", and checks for credits and plan expiry in `docs/operations.md`
- [ ] T102 [US5] OWNER Merge the US5 changes, including the T100 fixes, and approve the release to dev; then confirm the budget's thresholds, recipient, and credit exclusion, and run quickstart.md rows "Manage list" in section C; record SC-009 in `specs/001-walking-skeleton/verification.md`
- [ ] T103 [US5] OWNER Start the timer and tear down dev (quickstart.md section F, steps 1–2); record the start time in `specs/001-walking-skeleton/verification.md`
- [ ] T104 [US5] Verify with read-only inventory in us-east-2, plus CloudWatch Logs in us-east-1, after the T103 teardown and before the T105 rebuild that only documented items remain, and record in `specs/001-walking-skeleton/verification.md`
- [ ] T105 [US5] OWNER Rebuild dev and repeat the checks (quickstart.md section F, steps 3–4), including sign-up, persistence, and subscription reconfirmation; record SC-007 with the total time, including the inventory, in `specs/001-walking-skeleton/verification.md`
- [ ] T106 [US5] Verify V9 prices in us-east-2, including kept resources, and update "Cost impact" in `specs/001-walking-skeleton/plan.md` and "Kept by teardown" in `specs/001-walking-skeleton/contracts/operations.md`

**Checkpoint**: The environment is disposable and its cost is known.

---

## Phase 8: Polish and cross-cutting checks

- [ ] T107 [P] Create the k6 test (10 simultaneous virtual users sharing the two test accounts, 5 minutes; add, list, delete; thresholds from SC-004; stays within the throttle; removes only its own notes) in `tests/load/notes.js`, with token setup in `scripts/load-test.ts`
- [ ] T108 Run `npm run test:load` against dev with the test users and record SC-004 results in `specs/001-walking-skeleton/verification.md`
- [ ] T109 Measure the cold start after 30 idle minutes and compare 256 MB with 128 MB for `notes` and `pre-signup` (V10); for all three functions, record durations including the slowest runs and justify each memory and timeout value, with any change going through a pull request and an owner-approved release; record measurements and final values in `specs/001-walking-skeleton/plan.md` (IX.4), and make any value change in `infra/modules/api/`, `infra/modules/auth/`, and `infra/modules/monitoring/`
- [ ] T110 OWNER Trace one failed request per quickstart.md, and confirm records hold no passwords, tokens, or note text; record FR-019 in `specs/001-walking-skeleton/verification.md`
- [ ] T111 OWNER Force each of the eight alarms per quickstart.md section E and confirm each email; record SC-010 in `specs/001-walking-skeleton/verification.md`
- [ ] T112 [P] Review IAM, wildcard comments, bucket privacy, headers, logging, and repository history for secrets or private values; record in `specs/001-walking-skeleton/verification.md`
- [ ] T113 [P] Update `README.md` with status and short links to `docs/setup.md` and `docs/operations.md`, keeping it concise (VIII.8)
- [ ] T114 Run `npm run check`, all test commands, `npm run build`, `npm run infra:check`, and a clean dev plan; record results in `specs/001-walking-skeleton/verification.md`
- [ ] T115 OWNER At least a day after use, complete quickstart.md section G and record SC-008, remaining credits, and plan expiry in `specs/001-walking-skeleton/verification.md`

---

## Dependencies and execution order

```text
Setup ─> Foundational ─> US1 ─┬─> US2 ─┐
                              ├─> US3 ─┼─> US5 ─> Polish
                              └─> US4 ─┘
```

- Tasks run in ID order unless marked [P]. T003 can happen at any time before it is needed.
- T025 comes before all other bootstrap resources. T030 must be complete before T040.
- The `dev` environment's protections (T041) must exist before T040 creates the CI roles.
- T040 needs T022, T024, T025, T026, and T030–T033. T041–T042 need T035–T037.
- **US1** needs Foundational. **US2**, **US3**, and **US4** each need US1 to be released
  (US4's page and probe could start after Foundational, but its checks use the API).
- **US5** needs US1–US4, so the rebuild covers everything.
- **Polish**: T107–T108 need US3. T109 needs US1. T111 needs all alarms (through US4).
  T114 and T115 come last. If T109 changes a value, rerun T108.
- T095 needs T085, because the total includes the delete alarm.
- T103 needs the T102 release: rebuild uses only merged code, and teardown needs the T100
  fixes applied to dev.
- US3 and US4 both edit `infra/modules/monitoring/` and release to one environment. Do
  not edit that module for both at once, and release one change at a time.

## Parallel opportunities

| Where | Tasks that can run together |
|-------|-----------------------------|
| Setup | T007–T009 |
| Foundational | T022 with T023 |
| US1 tests (after T044) | T045–T049 |
| US2 | T072 alongside T075 preparation |
| US3 tests (after T078) | T079–T081 |
| US4 tests | T089–T090 |
| Polish | T112–T113 |

Example for US1, after T044: write `notes-validation.test.ts`, `notes.test.ts` (contract),
`notes.test.ts` (integration), `pre-signup.test.ts`, and the web tests at the same time.

## Implementation strategy

1. **Local first**: T001–T021 need no AWS.
2. **Thin deployed path**: finish Foundational and prove the pipeline with a placeholder.
   Settle the risky checks (V1–V4) here.
3. **MVP**: User Story 1, then stop and validate.
4. **Add one story per release**: US2, US3, US4, US5.
5. **Finish**: load, measurements, alarms, security, and cost. The feature is not done
   until Polish passes.

The MVP is User Story 1. Because release goes only through CI, it includes Setup and
Foundational work. It is not the complete walking skeleton.
