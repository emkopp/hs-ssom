---
description: "Task list for teacher course management"
---

# Tasks: Teacher Course Management

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/access.md](contracts/access.md),
[contracts/pages-and-text.md](contracts/pages-and-text.md), [quickstart.md](quickstart.md),
[ADR 0020](../../adr/0020-course-content-editor-pdf-and-files.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Grouping**: one block for each pull request (DC-003). Run a whole block in one pass:
`/speckit-implement T001-T003`, and so on. Do not stop inside a block (DC-004).

**Tests**: Required by the constitution (VII). Write them first and see them fail.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Agents may prepare instructions and check
  results with read-only access, but MUST NOT perform them (II.6). Never mark one done without
  the owner's confirmation.
- Agents MUST NOT apply, destroy, change AWS or OpenTofu state, start or approve a release, or
  run `npm run people`, `emails`, `test-users`, `publish-web`, or an `infra:` command that
  changes anything. Agents commit or push only when the owner asks.
- A task is done only when tests, lint, and typecheck are clean, `tofu validate` and
  `tofu plan` are clean for infrastructure it touches, and the cost note is current (VII.5). If
  a real plan is not yet possible, leave it unchecked and note "awaiting plan".
- The repository and its logs are public: no names, addresses, account IDs, ARNs, or file names
  of real material in code, tests, or output. Never log titles, text, or file names (FR-016).
- Page wording comes from `contracts/pages-and-text.md`. Do not change it without asking.
- Access is refused when anything is unknown or fails. Never allow by default.
- Pin new libraries to exact versions (ADR 0009).
- **No record-only pull requests** (DC-001). Record a release's results in `verification.md` at
  the start of the next block, and commit them with it.

## Block 1 — PR 1: Outline and access (Stories 1 and 4)

**Done when**: a placed teacher edits sections, a placed student reads them, administrators and
support see every course as the access contract says, and everyone else is refused.

- [X] T001 [US1] [US4] Tests first: `courseAccess` for every role, status, placement, and
  support view in `apps/api/tests/unit/course-access.test.ts`; the routes `GET /api/courses`,
  `GET` and `PUT /api/courses/{classId}/{yearId}` with every refusal in
  `apps/api/tests/contract/courses.test.ts`; versions, limits, and retries in
  `apps/api/tests/integration/courses.test.ts`; the pages in `apps/web/tests/courses.test.tsx`
- [X] T002 [US1] [US4] Build the slice: schemas, limits, `courseAccess`, and `courses.view` in
  `packages/shared/` (replacing the unused `mayUsePlacement`); `apps/api/src/data/courses.ts`
  and `apps/api/src/routes/courses/`, with the local server, local table, and build; `/courses`
  and the course page in `apps/web/src/features/courses/` and the header link; the table,
  function, routes, permissions, and alarm description in `infra/modules/`; in
  `infra/bootstrap/ci.tf` and its tests, the files bucket permissions of `plan.md` "Infra
  changes" (`data-model.md` `Outline.version`, `Outline.sections`, `Outline.items`,
  `Outline.title`)
- [X] T003 Run all checks and read-only plans for dev and bootstrap; start
  `docs/specs/005-course-management/verification.md`, adding any open spec 004 records
- [X] T004 **OWNER** Merge and approve; then run `npm run infra:bootstrap` from an unmodified
  `main`; then do [quickstart PR 1](quickstart.md#pr-1-outline-and-access)

## Block 2 — PR 2: Written text (Story 2)

**Done when**: a teacher writes and pastes formatted text, a student reads it, and hostile
content is refused. Needs T004's release.

- [X] T005 [US2] Record PR 1. Tests first: the text schema against hostile input in
  `apps/api/tests/unit/course-text.test.ts`; the three text routes and deletion with their item
  in `apps/api/tests/contract/course-texts.test.ts` and the integration tests; writing, pasting,
  conflicts, and reading in `apps/web/tests/course-text.test.tsx`
- [X] T006 [US2] Build the slice: the text schema in `packages/shared/` (`data-model.md` "Text
  body"); routes and storage in `apps/api/`; the lazily loaded TipTap editor and a reader that
  never inserts HTML in `apps/web/src/features/courses/`; routes in `infra/modules/api/`. Check
  the built editor adds no styles the security rules would block (U1)
- [X] T007 Run all checks and a read-only dev plan; update `verification.md`
- [X] T008 **OWNER** Merge, approve, and do [quickstart PR 2](quickstart.md#pr-2-text)

## Block 3 — PR 3: Documents (Story 3)

**Done when**: a teacher adds PDF and Word files, a student reads PDFs in the page and downloads
both, and nothing is reachable without access. Needs T004's bootstrap step.

- [X] T009 [US3] Record PR 2. Tests first: file type checks in
  `apps/api/tests/unit/course-files.test.ts` (research R4); the upload, document, and link
  routes with every refusal, the signed form's limits, and deletion in
  `apps/api/tests/contract/course-documents.test.ts`; the plan guard in `scripts/tests/`; the
  security rules in `apps/web/tests/csp.test.ts`; adding, viewing, and downloading in
  `apps/web/tests/course-documents.test.tsx`
- [X] T010 [US3] Build the slice: `apps/api/src/data/files.ts` (S3, and an in-memory stand-in
  for development) and the routes, with error code `not_accepted`; upload, download, and the
  lazily loaded PDF.js viewer in `apps/web/src/features/courses/`; the bucket, its cross-origin
  and expiry rules, permissions, routes, and security rule changes in `infra/modules/`;
  `scripts/plan-guard.ts` (`data-model.md` "Bucket `files`")
- [X] T011 Run all checks and a read-only dev plan; confirm with read-only access that the
  bootstrap permissions are in place; update `verification.md`
- [X] T012 **OWNER** Merge, approve, and do [quickstart PR 3](quickstart.md#pr-3-documents),
  including a phone and the browser console (U2, U3, U4)

## Block 4 — PR 4: Finish

- [X] T013 Record PR 3. Check every kind of person against every course route without the
  screen and record the table (SC-003); confirm no file or text is reachable signed out (SC-005);
  check alarms and cost metrics with read-only access; update `README.md` briefly; search tracked
  files for private values; include any fixes from T012; set the spec's status
- [X] T014 **OWNER** Merge; check the month's cost before credits (SC-006)

PR 5 is held in reserve. Use it only if something found after PR 4 needs it.

## Dependencies

Blocks run in order. T004 (including bootstrap) blocks T010's release. Within a block, the tests
come before the code; test files in different places can be written together.

## Implementation strategy

Block 1 is the first useful result (MVP): courses exist with their access rules. Check each
release on dev before the next block.
