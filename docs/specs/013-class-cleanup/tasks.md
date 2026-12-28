---
description: "Task list for Class Cleanup"
---

# Tasks: Class Cleanup

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/pages.md](contracts/pages.md), [quickstart.md](quickstart.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Grouping**: one pull request. Run it in one pass: `/speckit-implement T001-T024`.

**Tests**: Required by the constitution (VII). Write them first and see them fail.

**Labels**: `[P]` can be done at the same time as its neighbors (different files). `[US1]` and `[US2]`
name the story in spec.md.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Never mark one done without the owner's word.
- Agents MUST NOT apply, destroy, start or approve a release, run `npm run infra:bootstrap`, or change AWS,
  stored data, or OpenTofu state (II.6). Agents delete nothing on dev, not even through the site. Agents
  commit or push only when the owner asks, and never merge.
- The database on port 8000 is the owner's. Agents MUST NOT use or stop it: run integration tests on a
  DynamoDB Local container of their own, on another port, and remove it afterwards.
- The repository and its logs are public: no account IDs, ARNs, full bucket names, addresses, or real names
  in code, tests, documents, or output. Tests use made-up names.
- Never log, record, or return in an error a class or year level name, a course's text, a file name, or a
  person's name or address (FR-004, FR-013). An entry's ID may be logged.
- Page wording comes from [contracts/pages.md](contracts/pages.md). Do not change it without asking.
- Refuse when anything is unknown, missing, or fails. Never delete by default.
- Rights are exactly those of plan.md "IAM changes". Give the admin and courses functions no new right, and
  weaken no denial in `infra/bootstrap/ci.tf`. Add no library. If more seems needed, stop and ask.
- A task is done only when tests, lint, and typecheck are clean, `tofu validate` and `tofu plan` are clean
  for infrastructure it touches, and the cost note is current (VII.5).

## Phase 1: Setup

- [X] T001 [P] Record PR 72's release, with its end-to-end tests passing, in
  `docs/specs/011-hide-notes/verification.md`. Leave the owner's open dev checks (spec 011 T011, spec 012 T013)
  unmarked
- [X] T002 [P] In `.gitignore`, add `courses.local/`, with a comment that it holds private course material.
  Today only one computer ignores it

## Phase 2: Foundational (both stories need these)

- [X] T003 Schemas in `packages/shared/src/people.ts`, as [contracts/api.md](contracts/api.md) "Schemas"
  says: `materialSchema`, `deleteEntryQuerySchema`, `deleteResultSchema`, and `deleting` as an optional
  `true` in `classSchema` and `yearSchema`, not accepted by `saveClassSchema` or `saveYearSchema`
- [X] T004 [P] Tests first, then `list(prefix)` (key and size) in `apps/api/src/data/files.ts`, for the
  bucket and in memory: more than 1,000 files, an empty result, and a failure. Tests in
  `apps/api/tests/unit/class-delete.test.ts`, with a stand-in S3 client
- [X] T005 Tests first, in `apps/api/tests/integration/classes.test.ts` and
  `apps/api/tests/contract/admin-classes.test.ts`, then build in `apps/api/src/data/people.ts`: entries carry
  `deleting` (data-model.md `Entry.deleting`), left out of the reply when not set; `saveEntry` is refused with
  `409 conflict` while it is set; change the comment "Entries are never deleted"
- [X] T006 Tests first, in `apps/api/tests/contract/courses.test.ts`, then build in
  `apps/api/src/routes/courses/app.ts`: a class or year level being deleted is not there, for reading,
  teaching, and saving, and is left out of the course list

**Checkpoint**: all existing tests pass; nothing can be deleted yet.

## Phase 3: User Story 1, delete a class for good (P1)

**Goal**: an administrator deletes a retired class, with all its material, on the page.

**Independent test**: with two retired classes that both have weeks, texts, a syllabus, pictures, and
documents, delete one. Nothing of it is left, and the other is unchanged (spec.md, Story 1).

- [X] T007 [P] [US1] Unit tests first, in `apps/api/tests/unit/class-delete.test.ts`: the state of
  [research.md](research.md) R5 changes with a name, an outline, a text, a syllabus, and a file, and not with
  an unfinished upload; no new work after the time budget (R3); an ID that is not shaped like one never
  reaches a key or prefix; the 10-second wait is longer than the timeouts of the admin and courses functions
  in `infra/modules/api/main.tf`
- [X] T008 [P] [US1] Integration tests first, in `apps/api/tests/integration/class-delete.test.ts`, with files
  in memory: the numbers of data-model.md "What is counted"; a class deleted at every year level with
  everything else compared before and after (SC-002); refused while a person of each status is placed
  (SC-004), when active, and when changed; a placement and a course save arriving during the wait take the
  mark off and lose nothing; files no outline mentions and unfinished uploads are removed; stopped after each
  step and finished by another request (SC-005); "not done" and carried on with the same key; the same key
  after the end, and another key; two at once, where a late check never takes off the mark of a running delete
- [X] T009 [US1] Build `apps/api/src/data/class-delete.ts`: the material and state of an entry, and the six
  steps of research.md R4, with the clock, wait, and time budget passed in. Set and clear the mark by
  condition as data-model.md `Entry.deleting` (`requestKey`, `by`, `at`, `state`, `checked`) says, and write
  the record of data-model.md "Delete record" (`startedBy`, `startedAt`, `finishedBy`, `finishedAt`,
  `requestKey`) in the same transaction that removes the entry. Delete at most 25 at a time. No `Scan`
- [X] T010 [US1] Contract tests first, in `apps/api/tests/contract/class-delete.test.ts` and
  `access-matrix.test.ts` there: every reply of [contracts/api.md](contracts/api.md) for classes; every role,
  no record, and a support session; the request key; a failure counts in `PeopleOperationFailure` and a
  refusal does not; no name, text, or address in any reply or log line
- [X] T011 [US1] Build `apps/api/src/routes/class-delete/app.ts` and `lambda.ts`: the two routes for
  `classes`, needing `admin.change`, with the time budget of R3 and one log line for each result (kind, ID,
  result). Serve them in `apps/api/src/local/server.ts` before the admin routes, and add the function
  `class-delete` to `scripts/build.ts`
- [X] T012 [US1] Web tests first, in `apps/web/tests/admin-classes.test.tsx`: which buttons an active, a
  retired, and an unfinished entry have, and none for support; every row of
  [contracts/pages.md](contracts/pages.md) "The dialog", with one and several people, weeks, texts, and
  files; only "delete" enables the button; Cancel and Escape send nothing; the request is repeated with one
  key until done; focus on opening and closing; what is read out
- [X] T013 [US1] Build `apps/web/src/features/admin/delete-entry.tsx`, its requests in
  `apps/web/src/features/account/api.ts`, its styles in `apps/web/src/features/admin/admin.css`, and show it
  in `classes-page.tsx` there for classes. Change that file's opening comment, which says entries are never
  deleted
- [X] T014 [US1] Local browser test in `tests/browser/classes.spec.ts` (new): retire and delete a class with
  material, find it gone from the list and from Teach, and find another class as before; the dialog passes the
  accessibility check and fits a narrow screen

**Checkpoint**: Story 1 works on a computer.

## Phase 4: User Story 2, delete a year level for good (P2)

**Goal**: the same for a year level, whose courses go in every class.

**Independent test**: with two year levels in two classes, delete one level. Its courses are gone in both
classes; the classes and the other level's courses are unchanged (spec.md, Story 2).

- [X] T015 [P] [US2] Tests first: in `apps/api/tests/integration/class-delete.test.ts`, a year level deleted
  across several classes, refused while anyone is placed, and a class and a year level that share a course
  deleted one after the other and at the same time; in `apps/api/tests/contract/class-delete.test.ts`, the
  replies for `years`
- [X] T016 [P] [US2] Web tests first, in `apps/web/tests/admin-classes.test.tsx`: a year level's buttons, and
  its own words "in every class"
- [X] T017 [US2] Build it: year levels in `apps/api/src/data/class-delete.ts` and
  `apps/api/src/routes/class-delete/app.ts`, and in `apps/web/src/features/admin/delete-entry.tsx` and
  `classes-page.tsx`

**Checkpoint**: both stories work on a computer.

## Phase 5: Infrastructure

- [X] T018 In `infra/modules/api/` and `infra/envs/dev/`: the function `class-delete` (256 MB, 29 seconds, 2 at
  a time), its role with exactly the rights of plan.md "IAM changes", the integration, the 4 routes with the
  token check, and the gateway's permission for those routes only. No wildcard without its reason beside it
  (VI.1)
- [X] T019 In `infra/bootstrap/ci.tf`, add the statement `ListCourseFiles` to the permissions boundary:
  `s3:ListBucket` on dev's files bucket, only for names that begin with `files/`. Nothing else in the file
  changes
- [X] T020 Run `npm run build`, `npm run infra:check`, and a read-only plan of dev. Expect the new function with
  its parts to add, function code to update, and 0 to destroy. Plan `infra/bootstrap` read-only if this
  computer can, and expect one policy to change; otherwise note "awaiting plan": the pull request's checks
  plan it

## Phase 6: Polish and finish

- [X] T021 [P] Documents: `docs/specs/004-roles-and-admin/data-model.md` (an entry can be deleted; `deleting`; the
  delete record); a "Classes and year levels" section after "People" in `docs/operations.md` (what a delete
  cannot undo, finishing one that stopped, not deleting while a release runs, where the record is)
- [X] T022 [P] Add the function to the architecture page in `docs/architecture/cloud-reference-architecture/`,
  through its model file, never by editing the generated page
- [X] T023 Final checks. Run quickstart.md "On a computer", with the integration tests. Observability: the
  `people-failures` alarm covers the new routes and is OK. Cost: plan.md "Cost impact" still holds at USD 0.
  Confirm that no other function's policy lets it list files
- [X] T024 Search changed files for private values, record the results and what still needs dev in
  `docs/specs/013-class-cleanup/verification.md` (new), and set the status in spec.md
- [X] T025 **OWNER** Merge with **no** marker. Then, before approving the release, apply the bootstrap update
  as [quickstart "Before the release"](quickstart.md#before-the-release-owner) says
- [X] T026 **OWNER** Approve the release and do
  [quickstart "On dev"](quickstart.md#on-dev-after-the-release-owner). The results go in the next pull
  request, whatever it is for

## Dependencies

```text
T003 → T005 → T006
T003, T004, T005 → T007, T008 → T009 → T010 → T011 → T012 → T013 → T014
T014 → T015, T016 → T017
T011 → T018 → T020
T019 → T020
T006, T017, T020, T021, T022 → T023 → T024 → T025 → T026
```

T001 and T002 can be done at any time. Story 2 builds on Story 1's function and dialog.

## Parallel examples

- T001, T002, and T004 touch different files.
- T007 and T008; T015 and T016.
- T018 and T019 can go beside the page work, once T011 has named the function.

## Implementation strategy

**First useful result (MVP)**: Story 1 with its infrastructure (T001 to T014, T018 to T020). Both stories ship
in the one pull request, since Story 2 adds little and needs the same rights.
