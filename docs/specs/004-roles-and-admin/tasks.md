---
description: "Task list for the approval queue, roles, and admin section"
---

# Tasks: Approval Queue, Roles, and Admin Section

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/access.md](contracts/access.md),
[contracts/pages-and-text.md](contracts/pages-and-text.md), [quickstart.md](quickstart.md),
[ADR 0019](../../adr/0019-roles-approval-and-support-sessions.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Tests**: Required by the constitution (VII). Write each test first and see it fail.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Agents may prepare instructions and check
  results with read-only access, but MUST NOT perform them (II.6). Never mark one done
  without the owner's confirmation. Stop and ask when a task is blocked by one.
- Agents MUST NOT apply, destroy, change AWS or OpenTofu state, start or approve a release,
  or run `npm run people`, `emails`, `test-users`, `publish-web`, or an `infra:` command that
  changes anything. Agents commit or push only when the owner asks.
- A task is done only when its tests, lint, and typecheck are clean, `tofu validate` and
  `tofu plan` are clean for infrastructure it touches, and the cost note is current (VII.5).
  If a real plan is not yet possible, leave the box unchecked and note "awaiting plan" in
  `verification.md`. A test task stays unchecked until the matching code makes it pass.
- The repository and its logs are public: no names, addresses, account IDs, or ARNs in code,
  tests, or output. Logs carry account IDs of people only as the opaque `userId`.
- Page text comes from `contracts/pages-and-text.md`. Do not change it without asking.
- Access is refused when anything is unknown or fails. Never allow by default.
- Each phase is one pull request and release. Do not start the next release's enforcement
  before the owner steps of the previous one are done.

## Phase 1: Setup

- [X] T001 Create `docs/specs/004-roles-and-admin/verification.md` with tables for U1–U5 (`research.md`), SC-001–SC-007, local checks per release, owner confirmations, and cost checks
- [X] T002 Check the current published daily email limit of Cognito's built-in sender and CloudWatch's free alarm and metric allowances; record them with sources in `docs/specs/004-roles-and-admin/research.md` (U5, U3)

## Phase 2: Foundational (release A: records only, nothing enforced)

**Goal**: every account has a record, and there is a first administrator.

- [X] T003 [P] Unit tests for abilities of every role and status, unions, and no record, in `apps/api/tests/unit/access.test.ts` (`contracts/access.md`; SC-003)
- [X] T004 [P] Add roles, statuses, abilities, and Zod schemas in `packages/shared/src/people.ts` and `packages/shared/src/access.ts`, export them from `packages/shared/src/index.ts`, and add codes `forbidden`, `not_found`, `conflict` to `packages/shared/src/errors.ts`. Fields follow `data-model.md` `Person.userId`, `Person.email`, `Person.name`, `Person.status`, `Person.roles`, `Person.placements`, `Person.version`, `Person.nameKey`
- [X] T005 Add the `people` table and its three indexes to `scripts/local-tables.ts`, with a test in `scripts/tests/local-tables.test.ts`
- [X] T006 Integration tests for create-if-absent, strongly consistent get, and set name (`new` to `waiting`, adds `queue` and `queuedAt`) in `apps/api/tests/integration/people.test.ts`
- [X] T007 Implement those operations in `apps/api/src/data/people.ts`
- [X] T008 [P] Unit tests for the trigger (writes on confirmed sign-up only, ignores password reset, never overwrites, logs no address) in `apps/api/tests/unit/post-confirmation.test.ts`
- [X] T009 Implement `apps/api/src/triggers/post-confirmation/handler.ts` and add its bundle in `scripts/build.ts`
- [X] T010 [P] Contract tests for `GET /api/me`, including no record, in `apps/api/tests/contract/me.test.ts`
- [X] T011 Implement `apps/api/src/routes/me/app.ts` and `lambda.ts` (`GET /api/me`), serve it from `apps/api/src/local/server.ts` (creating a local-only record for the signed-in user), and update `apps/api/tests/unit/local-server.test.ts`
- [X] T012 [P] Tests for the owner command (refuses CI and a missing profile; `import` adds only missing confirmed accounts as approved guests; `make-admin` sets role and count once; `show`; a local mode that makes the local user an administrator; prints no password) in `scripts/tests/people.test.ts`
- [X] T013 Implement `scripts/people.ts` and the `people` script in `package.json`
- [X] T014 [P] Infrastructure: `people` table with indexes, time-to-live, and deletion protection input in `infra/modules/data/`
- [X] T015 Infrastructure: post confirmation function, its permission and trigger in `infra/modules/auth/`; `people` function and `GET /api/me` route in `infra/modules/api/`; wire `infra/envs/dev/main.tf` and `infra/envs/prod/main.tf` (functions and permissions per `plan.md` "Infra changes" and "IAM changes")
- [X] T016 [P] Document `npm run people` and the rebuild steps in `docs/operations.md`
- [X] T017 Run `npm run check`, `npm test`, `npm run test:integration`, `npm run build`, `npm run infra:check`, and a read-only dev plan; record results in `verification.md`
- [X] T018 **OWNER** Merge release A and approve it (U2)
- [X] T019 **OWNER** Run `import` and `make-admin`, then [quickstart release A](quickstart.md#release-a-records-only); an agent records the result, including U1

**Checkpoint**: T019 MUST be done before release B is merged.

## Phase 3: User Story 1 - Sign up and wait for approval (P1, release B) 🎯 MVP

**Independent test**: a new sign-up cannot reach notes until an administrator approves it.

- [X] T020 [P] [US1] Tests for the shared access check (no record, each status, failed lookup refuses) in `apps/api/tests/unit/access-check.test.ts`, and for notes returning `403` in `apps/api/tests/contract/notes.test.ts` and `notes-delete.test.ts`
- [X] T021 [US1] Implement the access check in `apps/api/src/lib/access.ts` and require `notes.own` in `apps/api/src/routes/notes/app.ts`, `lambda.ts`, and the local server
- [X] T022 [P] [US1] Integration tests for the queue (oldest first, paged) and decisions (transaction, version conflict, repeated key, change record) in `apps/api/tests/integration/people-queue.test.ts`
- [X] T023 [US1] Implement queue and decision operations in `apps/api/src/data/people.ts`
- [X] T024 [P] [US1] Contract tests for `PUT /api/me/name`, `GET /api/admin/queue`, and the decision route, including every refusal, in `apps/api/tests/contract/admin-queue.test.ts`
- [X] T025 [US1] Implement those routes in `apps/api/src/routes/me/` and `apps/api/src/routes/admin/`, with the `PeopleOperationFailure` metric in `apps/api/src/lib/metrics.ts`, and add `admin` to `scripts/build.ts`
- [X] T026 [P] [US1] Web tests for the account page per status, redirect from `/notes`, refusal of `/admin`, and approve and decline, in `apps/web/tests/account.test.tsx` and `apps/web/tests/admin-queue.test.tsx`
- [X] T027 [US1] Implement `apps/web/src/features/account/` and `apps/web/src/features/admin/queue`, the routes `/account` and `/admin` in `apps/web/src/routes/router.tsx`, and header links by ability, in the brand style
- [X] T028 [US1] Change the home page text per `contracts/pages-and-text.md` in `apps/web/src/routes/home.tsx` and `apps/web/tests/home.test.tsx`; note the change in `docs/specs/003-site-branding/contracts/home-page.md`
- [X] T029 [US1] Infrastructure: remove the pre sign-up trigger and function from `infra/modules/auth/` (keep the table); add the `admin` function and routes and the new `PUT` route in `infra/modules/api/`; give notes `GetItem` and the table name
- [X] T030 [US1] Observability: replace the sign-up alarm with `sign-up-record-errors` and `people-failures` in `infra/modules/monitoring/alarms.tf`, remove `signUpDenied`, and confirm the total is still 10 alarm metrics
- [X] T031 [US1] Remove the pre sign-up handler, `scripts/emails.ts`, and their tests and `package.json` script; update `scripts/test-users.ts` messages, `docs/setup.md`, `docs/operations.md`, and the browser tests so that the two test users keep passing and are refused by `/api/admin` (`tests/e2e/notes.spec.ts`, `landing.spec.ts`)
- [X] T032 [US1] Run all local checks and a read-only dev plan; record results and the cost note in `verification.md`
- [X] T033 [US1] **OWNER** After T019, merge release B and approve it (U4)
- [X] T034 [US1] **OWNER** [Quickstart release B](quickstart.md#release-b-queue-and-open-sign-up); an agent records it (SC-001, SC-002, SC-006)

## Phase 4: User Story 2 - Assign roles and control access (P2, release C)

**Independent test**: a role given and removed changes both screen and service.

- [X] T035 [P] [US2] Integration tests for member list by name with role filter, find by address, role and status changes, change records, and the last administrator, in `apps/api/tests/integration/people-roles.test.ts`
- [X] T036 [US2] Implement them in `apps/api/src/data/people.ts` (administrator count in the same transaction; `data-model.md` `Person.roles`)
- [X] T037 [P] [US2] Contract tests for the people list, detail, roles, and status routes in `apps/api/tests/contract/admin-people.test.ts`
- [X] T038 [US2] Implement the routes in `apps/api/src/routes/admin/` and add them in `infra/modules/api/`
- [X] T039 [P] [US2] Web tests in `apps/web/tests/admin-people.test.tsx`
- [X] T040 [US2] Implement `apps/web/src/features/admin/people` with `/admin/people` and `/admin/people/$userId`
- [X] T041 [US2] Run all checks and a read-only dev plan; record in `verification.md`
- [X] T042 [US2] **OWNER** Merge, approve, and run [quickstart release C](quickstart.md#release-c-roles) (SC-004)

## Phase 5: User Story 3 - Class and year (P3, release D)

**Independent test**: place a student, filter by it, and be refused another class's item.

- [X] T043 [P] [US3] Tests for placement rules (one for a student, up to 20 for a teacher, none otherwise; cleared when the role goes) and the class and year check, in `apps/api/tests/unit/placements.test.ts` and `apps/api/tests/integration/classes.test.ts` (`data-model.md` `Person.placements`)
- [X] T044 [US3] Implement lists, placements, and filters in `apps/api/src/data/` and the rule in `apps/api/src/lib/access.ts`
- [X] T045 [P] [US3] Contract tests for classes, years, and placements in `apps/api/tests/contract/admin-classes.test.ts`
- [X] T046 [US3] Implement the routes and add them in `infra/modules/api/`
- [X] T047 [P] [US3] Web tests in `apps/web/tests/admin-classes.test.tsx`
- [X] T048 [US3] Implement `/admin/classes`, placement editing and filters, and placement on `/account`
- [X] T049 [US3] Run all checks and a read-only dev plan; record in `verification.md`
- [X] T050 [US3] **OWNER** Merge, approve, and run [quickstart release D](quickstart.md#release-d-classes-and-years)

## Phase 6: User Story 4 - Support (P4, release E)

**Independent test**: view as a role and as a member, look only, no note text, recorded.

- [X] T051 [P] [US4] Tests that during a session abilities are the target's, every change except ending it is refused, no note text is returned, administrators and support cannot be targets, and an expired session has no effect, in `apps/api/tests/unit/support-session.test.ts` and `apps/api/tests/contract/support.test.ts`
- [X] T052 [US4] Implement sessions in `apps/api/src/data/people.ts`, the check in `apps/api/src/lib/access.ts`, and `PUT` and `DELETE /api/support/session`
- [X] T053 [US4] Infrastructure: the two routes in `infra/modules/api/`; confirm each function's permissions still match `plan.md`
- [X] T054 [P] [US4] Web tests for starting, the banner on every page, hidden notes, and Stop, in `apps/web/tests/support.test.tsx`
- [X] T055 [US4] Implement `apps/web/src/features/support/`, `/support`, and the banner in `apps/web/src/ui/page-frame.tsx`
- [X] T056 [US4] Run all checks and a read-only dev plan; record in `verification.md`
- [ ] T057 [US4] **OWNER** Merge, approve, and run [quickstart release E](quickstart.md#release-e-support) (SC-005)

## Phase 7: Polish

- [X] T058 Check every role against every route, without the screen, and record the table in `verification.md` (SC-003)
- [X] T059 [P] Update `README.md` briefly: open sign-up, approval, and roles (VIII.8)
- [X] T060 [P] With read-only access, check the alarms are quiet and count alarm metrics (U3)
- [ ] T061 **OWNER** Check the month's cost before credits (SC-007); an agent records it
- [X] T062 Final checks: search tracked changes for private values, mark the success criteria, and set the spec's status

## Dependencies

- Setup, then Foundational. T019 blocks T033.
- US1 blocks US2. US2 blocks US3 and US4 in release order; US4 does not need US3's features.
- Within a phase: tests, then data, then routes, then web and infrastructure.
- Polish after the last release.

## Parallel examples

- Foundational: T003, T008, T010, T012, T014 touch different files.
- US1: T020, T022, T024, T026 (tests) can be written together.
- US2 to US4: each story's API tests and web tests can be written together.

## Implementation strategy

The first useful result (MVP) is release A plus release B: anyone signs up, and an
administrator approves them. Stop and check on dev after each release.
