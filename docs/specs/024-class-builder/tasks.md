# Tasks: Class Builder

From [the plan](plan.md) (D1 to D10), [research.md](research.md) (R1 to R8), and the contracts: [API](contracts/api.md),
[screens](contracts/screens.md), [move](contracts/move.md).

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, **OWNER**. Tests are written with the code they prove
and live under `apps/api/tests`, `apps/web/tests`, `scripts/tests`, and `tests/browser`. No agent runs the move against
dev or production, or releases production.

**Can start now**: T001 and T002. **Blocked**: section D on T115; section E on T204 (**OWNER** moves dev), T220, and T221
(**OWNER** moves both environments).

**Release scope (the owner, 2027-01-01)**: this goes to **dev only**, with no production release, unless releasing in
steps to production is needed to avoid conflicts. That changes the plan's "Order with production", T220, T221, T224 and
T226, which wait for the owner to ask for production. The removal (3B) must not reach an environment that has not been
moved.

## A. Part 1: Lists and Building Classes (PR 1, no marker, high-risk)

- [ ] T001 `product-expert` **Spec fixes** (plan, "Gaps"). `spec.md`: `OFFERING#` in the access table; the feature goes to
  production; confirm or change the three choices (People filters, account and completion defaults, privacy words).
  **Check**: the spec and ADR 0033 use the same keys; the spec names production
- [x] T002 `engineer` **Shapes** (contract, Part 1; D6, D7). New `packages/shared/src/offerings.ts` and `index.ts`;
  `people.ts`: terms and groups lists, optional `order`, actions `class-add` and `class-remove`, optional `class` on a
  change; `errors.ts`: six codes.
  **Check**: unit tests of limits, of line breaks in description and notes, and that today's replies still parse
- [x] T003 `engineer` **Keeping lists and classes** (R2, R3; D4). `apps/api/src/data/people.ts` (terms, groups, order kept
  when left out) and new `data/offerings.ts`: create and change with guards on every chosen value, the `move` switch
  read, hidden `from` classes, delete of a term or group (mark, query, delete or take the mark off). US1, US2, FR-001,
  FR-002. No `ConditionCheck`.
  **Check**: new `integration/offerings.test.ts`: retired value refused for a new choice and kept on an old one; a
  delete against a save at the same moment; a guard never undoes a rename; version conflict; repeated key; a
  client that fails on any `ConditionCheck`
- [x] T004 `engineer` **Deleting** (R3; FR-009). `data/class-delete.ts` and `routes/class-delete/app.ts`: an offering (closed,
  nobody in `OFFERING#o`, flow of spec 013 with `COURSE#o` and `files/o/`, checked again after the wait); a program or
  year level that any offering uses is refused, also after the wait.
  **Check**: `class-delete` unit, contract, and integration tests: `not_closed`, `people_attached`, `in_use`, a stopped
  delete finished, a class built during the wait
- [x] T005 `engineer` **Routes** (FR-003, FR-004). `routes/admin/app.ts`; `data/people.ts` `changes()` and the admin reply
  carry `class`; `local/server.ts`; 10 routes and 2 permissions in `infra/modules/api/main.tf`.
  **Check**: `access-matrix.test.ts` and new `admin-offerings.test.ts`: every role and view; **support gets no notes**;
  today's pages' schemas accept every old route
- [x] T006 `engineer` **Screens** (screens, Part 1; SC-001). `apps/web/src/features/admin/`, `routes/admin.tsx`,
  `router.tsx`: Lists, Classes, a class's page, the admin bar, "Program" wherever a program was called a class. Move
  today's tests with their page, not loosened.
  **Check**: web tests including no group field while no group exists; browser test: build a class, delete a value in
  use refused, 320 px, 200% text, accessibility
- [ ] T007 `engineer` **Guides and observability** (plan 6). The `offering.save` and `entry.delete` log lines; `docs/operations.md`: the new lists and classes.
  Open the pull request with the marker's reason and any moved test named.
  **Check**: a contract test shows no name, title, or note in a log line; `gate` passes
- [ ] T008 `senior-engineer` **One review, merge, release to dev.** Look for: notes reaching support, guards, moved tests.
  **Cost check**: the plan adds only routes and 2 permissions, nothing destroyed, no function or table changed.
  **Check**: release and smoke test pass
- [ ] T009 **OWNER** On dev: add the term "Fall 2027" and build a class (US1, US2)

## B. Part 2A: Attaching, `/api/classes`, and Owner Commands (PR 2A, no marker, high-risk)

- [ ] T101 `engineer` **Access** (R5; D1; FR-005, FR-007, FR-008). `packages/shared/src/access.ts`: `classAccess`, limits
  40 and 200. `courseAccess` stays.
  **Check**: a table test of every row of R5, open and closed, each status, student attachment with teacher role
- [ ] T102 `engineer` **Attach and remove** (R3; D5; FR-005, FR-006, FR-012). `data/offerings.ts` and `data/people.ts`: one
  transaction of profile version, history, both sides, request key, guard; role change removes both sides of roles no
  longer held; suspend keeps them; `retire` removes all.
  **Check**: `integration/memberships.test.ts`: both sides or neither; not approved or no role refused; 41st class and
  201st person refused; role change with 40 classes and a new administrator (under 100 items); against a class delete
- [ ] T103 `engineer` **Copy** (R4; FR-013). `data/offerings.ts`: preview and confirm, 20 people in each transaction.
  **Check**: integration: 200 people within 5 s locally; twice adds nobody; each left-out reason; a change midway leaves
  each person whole; someone not shown is not added
- [ ] T104 `engineer` **Admin routes** (contract, "People of a Class"; FR-004). `routes/admin/app.ts`, `local/server.ts`, and
  the log lines for attach, detach, and copy (plan 6).
  **Check**: contract tests: every role and view, support reads and cannot change, old person detail still parses for a
  person without class history, no name or address in a log line
- [ ] T105 `engineer` **Courses by class** (R2, R5; D2, D3; FR-003, FR-007, FR-012). `data/courses.ts` and `files.ts`: a course
  is a pair or an offering, **and the offering is part of each request fingerprint**; `routes/courses/app.ts`: the 13
  `/api/classes` routes; `lib/access.ts`: the viewed person's attachments, none in a role view.
  **Check**: `class-access-matrix.test.ts` over all 13 routes: teacher, student, closed, support view, role view as
  teacher by an attached support person, deleting and hidden classes; notes only with a teaching view; the same key on
  two classes is refused, not repeated
- [ ] T106 `engineer` **The switch** (contract, "The Switch"). `routes/courses/app.ts`, `routes/admin/app.ts`, `routes/me/app.ts`.
  **Check**: contract tests of the three states, including empty `placements` once moved
- [ ] T107 `engineer` **Person deletion** (R7). `data/person-delete.ts`, `scripts/people.ts`,
  `docs/specs/015-open-sign-up/contracts/deleting-a-person.md`: classes counted as their own kind; each pair deleted
  together.
  **Check**: `person-delete.test.ts` and `scripts/tests/people.test.ts`: counted, both sides gone, a stopped run finished
- [ ] T108 `engineer` **Restore** (R7; ADR 0028). `scripts/restore.ts` and `docs/production.md`: attachments are access, asked
  about with it, both sides in one transaction on one answer; the lesser keeps present attachments that the roles allow;
  none for a person with no record; offerings, terms, groups, and the switch restore as records; `COURSE#<offeringId>`
  and `files/<offeringId>/` counted and named.
  **Check**: `restore.test.ts` and `integration/restore.test.ts`: yes, no, no record, never one side, a class file named
- [ ] T109 `engineer` **Routes and level** (plan 4; ADR 0033, 10). `infra/modules/api/main.tf`: 19 routes, 2 permissions;
  `infra/envs/prod/compatibility.json`: 4. Open the pull request.
  **Check**: `gate` passes; the level tests pass
- [ ] T110 `senior-engineer` **One review, merge, release to dev.** Look for: role view, notes, closed classes, one side
  written alone, restore giving access unasked, guards. **Cost check**: only routes and permissions added.
  **Check**: release and smoke test pass

## C. Part 2B: Screens (PR 2B, no marker)

- [ ] T111 `engineer` **People of a class and of a person** (screens, Part 2; US3, US4, FR-013). `features/admin/`.
  **Check**: web tests of add, remove, copy preview and confirm, every refusal; browser: a class with a teacher and a
  student (SC-001), 320 px, 200% text, accessibility
- [ ] T112 `engineer` **Courses and Teach from classes** (US2.3, US2.4, US3.1, SC-002). `features/courses`, `features/teach`,
  `routes/courses.tsx`, `routes/teach.tsx`, `router.tsx` (D9): one set of pages for a pair or a class.
  **Check**: web tests: a teacher sees only their classes; closed; description and notes; present course tests unchanged
- [ ] T113 `engineer` **After the move** (D8; screens). Admin person and People pages, account page, completion form.
  **Check**: web tests for each of `none` and `moved`; Your account shows the viewed member's classes, and none in a
  role view
- [ ] T114 `engineer` **Privacy, guides, local data**. `routes/privacy.tsx` only if T001 gave words;
  `docs/operations.md`; the browser tests' data. Open the pull request.
  **Check**: `gate` passes
- [ ] T115 `senior-engineer` **Merge and release to dev** (review only if a check was removed or loosened). **Cost check**:
  no infrastructure change.
  **Check**: the plan on dev says **No changes**

## D. Part 3A: The Move Command (PR 3A, `[fast ci]`, high-risk). Blocked on T115

- [ ] T201 `engineer` **The command** (contract, move; FR-010, FR-011, SC-003). New `scripts/move.ts`, `package.json`.
  **Check**: `scripts/tests/move.test.ts` and `integration/move.test.ts`: dry run writes nothing; each stop of the
  contract; a run stopped at every step and run again; a difference in verify stops; suspended people keep places;
  completions untouched; undo; a run after undo asks before replacing later work; tidy only when moved; refused in CI and without a terminal; no name in output to files
- [ ] T202 `engineer` **Loading a class** (R7). `scripts/course.ts` loads into a class of a program, year, and `--term`;
  `docs/operations.md`, and `docs/production.md`: the move's steps, checks, undo, tidy.
  **Check**: `scripts/tests/course.test.ts`: no such class refused; a second run adds nothing
- [ ] T203 `senior-engineer` **One review and merge.** Look for: anything deleted before `tidy`, verify that can pass on a
  difference. **Cost check**: the contract's copy is the only new storage.
  **Check**: `gate` passes; release to dev changes nothing
- [ ] T204 **OWNER** On dev: `npm run move -- dev`, read it, `npm run move -- dev run`, then the contract's four checks
  (needs T201 to T203; old check 4 says "no such course" until 3B)

## E. Production and Removal (PR 3B, no marker, high-risk). Blocked on T204, T220, and T221

- [ ] T220 **OWNER** Release production with parts 1 to 3A
- [ ] T221 **OWNER** In a quiet hour: the dry run, the run, and the checks for `prod`
- [ ] T222 `engineer` **Remove the old** (screens, Part 3; R7). `routes/courses/app.ts` (old routes), `infra/modules/api`,
  `courseAccess`, placement changes and screens, and the switch's effect on old courses and placements. Classes with
  `from` **stay hidden unless `moved`** (R7), and `move.ts` and `restore.ts` are left alone; old addresses redirect; `data/class-delete.ts` has no material for a program or year.
  `meSchema` and person detail keep `placements`, empty; history still names old placement changes; the level stays 4.
  **Check**: redirect tests; history of an old placement change renders; every removed test is listed in the pull
  request with what covers it now
- [ ] T223 `engineer` **Analytics and docs** (R7). `infra/modules/analytics/queries/*.sql`, `views.tf`: classes and members
  instead of placements and pairs. Guides. Open the pull request.
  **Check**: `analytics` unit tests and `tofu test`
- [ ] T224 `senior-engineer` **One review, merge, release to dev**, only after T221. **Cost check**: routes removed, no
  protected resource changed.
  **Check**: release and the tests on dev pass
- [ ] T225 `product-expert` **Accept the spec** (FR-001 to FR-013, SC-001 to SC-003) on dev
- [ ] T226 **OWNER** Release production; weeks later, if all is well, `npm run move -- <env> tidy` for each
