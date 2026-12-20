---
description: "Task list for Teach and Weeks"
---

# Tasks: Teach and Weeks

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/pages.md](contracts/pages.md), [quickstart.md](quickstart.md),
[ADR 0025](../../docs/adr/0025-pictures-and-youtube-in-course-text.md), the
[mockup](../../docs/design/mockups/teach-and-weeks.html), and the
[constitution](../../.specify/memory/constitution.md)

**Grouping**: one block for each pull request (plan.md "Delivery"). Run a whole block in one pass:
`/speckit-implement T001-T011`, and so on.

**Tests**: Required by the constitution (VII). Write them first and see them fail.

**Labels**: `[P]` can be done at the same time as its neighbors (different files). `[US1]` to `[US5]`
name the story in spec.md. Field rules are in data-model.md and are cited as `Entity.field`.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Never mark one done without the owner's word.
- Agents MUST NOT apply, destroy, start or approve a release, or change AWS or OpenTofu state (II.6).
  Agents commit or push only when the owner asks, and never merge.
- A task is done only when tests, lint, and typecheck are clean, `tofu validate` and `tofu plan` are
  clean for infrastructure it touches, and the cost note is current (VII.5). If a real plan is not yet
  possible, leave it unchecked and note "awaiting plan".
- The repository and its logs are public: no account IDs, ARNs, full bucket names, or addresses, and
  no real names or course material, in code, tests, documents, or output.
- Never log or return in an error a name, topic, text, or file name from a course (FR-021).
- Show less when anything is unknown, missing, or fails. Never allow by default.
- Page wording comes from `contracts/pages.md` and the mockup. Do not change it without asking.
- The browser security rules change only in T023, and only as `contracts/api.md` "Security headers"
  says.
- Add no new library, service, permission, or bootstrap change. If one seems needed, stop and ask.
- Record a release in `verification.md` at the start of the next block, not in a pull request of its
  own.

## Block 1 — PR 1: Weeks (Stories 1 and 2)

**Done when**: a teacher prepares and opens a week in Teach, a student reads only what is open, and
every course that existed before still shows everything. Suggested merge marker: none.

### Phase 1: Setup

- [X] T001 Add the browser tests that need no AWS (research.md R13): `tests/browser/` with its own
  `playwright.browser.config.ts`, a small server for the built site that sends the real headers read
  from `infra/modules/web/main.tf`, a signed-in person, and API answers from fixed data; the script
  `test:browser` in `package.json`; a step in `.github/workflows/checks.yml` after the build, skipped
  for changes to documents only. Prove it with one test: the home page loads with no security-rule
  violation

### Phase 2: Foundational (both stories need these)

- [X] T002 Tests first, in `apps/api/tests/unit/course-weeks.test.ts`: every row of data-model.md
  "Outline", "Section", and "This week", including courses saved before this feature; `forReaders`;
  opening, closing, choosing, and deleting; names and dates of added weeks; and, in the existing
  access tests, who has `courses.teach`
- [X] T003 Build the shared rules in `packages/shared/src/`: in `courses.ts`, the schemas of
  data-model.md `Outline.version`, `Outline.sections`, `Outline.thisWeek`, `Outline.syllabusOpen`,
  `Section.id`, `Section.title`, `Section.items`, `Section.topic`, `Section.date`, and
  `Section.open`, with separate forms for requests (every field required) and for stored items
  (absent fields as data-model.md says), plus this week, open and close, added weeks, and
  `forReaders`; `courses.teach` in `access.ts`; `too_large` in `errors.ts`

**Checkpoint**: T002 passes. Nothing on the site has changed yet.

### Phase 3: User Story 1, prepare weeks and open them (P1)

**Goal**: A teacher builds weeks out of students' sight and opens one when class begins.

**Independent test**: As a placed teacher, add three weeks and fill one. As a placed student, see
their names but not the content. Open the first; the student then reads it.

- [X] T004 [US1] Tests first: in `apps/api/tests/contract/`, the PR 1 rows of `contracts/api.md`
  "Routes" and "Refusals" in `courses.test.ts`, and every kind of person against every course route in
  `course-access-matrix.test.ts`, for open and unopened content, with and without `teaching`,
  including support views (SC-004); in `apps/api/tests/integration/courses.test.ts`, versions,
  repeated requests, the size limit, and a course saved before this feature; no course words in logs;
  the Teach pages in `apps/web/tests/teach.test.tsx`
- [X] T005 [US1] Build the service: in `apps/api/src/data/courses.ts` and
  `apps/api/src/routes/courses/app.ts`, reading with and without `teaching`, the `summary` in the
  list, the new `GET …/sections/{sectionId}`, the extended `PUT`, the size limit (data-model.md
  `Outline.sections`; research.md R5), and the open check on every text, document, and link; the
  route in `infra/modules/api/main.tf`; data for local development in `apps/api/src/local/`
- [X] T006 [US1] Build Teach in `apps/web/src/features/teach/` and `apps/web/src/routes/teach.tsx`,
  from the mockup and `contracts/pages.md`: the list of classes, the list of weeks, the week page
  with its open, close, and this-week controls, Add weeks, move and delete, and "See as a student".
  Move today's editor and document adding there unchanged. Add the link in
  `apps/web/src/ui/member-links.tsx` and the addresses in `apps/web/src/routes/router.tsx`. Keep
  `apps/web/tests/csp.test.ts` checking the moved files

**Checkpoint**: Weeks can be prepared and opened, and the service withholds unopened content.

### Phase 4: User Story 2, follow the class week by week (P1)

**Goal**: A student opens the course on this week and moves between open weeks.

**Independent test**: As a student of a course with open and unopened weeks, sign in, open the
course, read this week, go to an earlier week, and try an unopened week's address.

- [X] T007 [P] [US2] Tests first: the reading pages in `apps/web/tests/courses.test.tsx` (this week
  first, names of unopened weeks, an unopened address, no weeks open, the preview banner, and no
  editing controls for anyone); the main journey in `tests/browser/weeks.spec.ts` (add a week, write,
  open it, read it as a student), with accessibility checks at wide and narrow sizes and no
  security-rule violation
- [X] T008 [US2] Build the reading pages in `apps/web/src/features/courses/` and
  `apps/web/src/routes/courses.tsx`: the list of weeks, the week with its texts in full and documents
  on one page, and the preview banner; keep today's item addresses; remove editing from Courses. Add
  a rule in `eslint.config.js` that reading pages cannot import from `features/teach/`
- [X] T009 [P] [US2] Add the new week fields to the saved queries and their views in
  `infra/modules/analytics/queries/course-contents.sql`, `queries/courses-all-items.sql`, and
  `views.tf`, keeping the columns in the same order in both (data-model.md "Analytics"; the syllabus
  row waits for T017), and to the notes in `docs/operations.md`

**Checkpoint**: The main journey passes in the browser tests.

### Phase 5: Finish PR 1

- [X] T010 **OWNER** Approve or change the wording marked ● in `contracts/pages.md` that PR 1 uses:
  no classes, no weeks, 40 weeks, list too large, and this week is not open yet
- [X] T011 Run every command in [quickstart.md](quickstart.md#on-a-computer) and a read-only dev plan.
  Confirm the plan changes only routes, the functions' code, the website, and the saved queries and
  views. Confirm the failure alarm, logs, and tracing cover the new route, and that plan.md "Cost
  impact" still holds. Start `verification.md` with the results and update `README.md` briefly. Put right
  anything this or T010 finds
- [ ] T012 **OWNER** Do step 1 of [quickstart PR 1](quickstart.md#pr-1-weeks) **before** merging;
  then merge, approve, and do the rest

## Block 2 — PR 2: Editor, tables, and syllabus (Stories 3 and 4, part of 5)

**Done when**: a teacher builds a page with every control and a table, and publishes a syllabus.
Needs T012. Suggested merge marker: `[fast ci]`.

### Phase 6: User Story 3, build a richer page (P2)

**Goal**: A teacher arranges a page with headings, boxes, highlights, and lines, and does not lose
writing by accident.

**Independent test**: Use every control in one text, save it, and confirm a student sees the same;
repeat with the keyboard only.

- [X] T013 [US3] Record PR 1 in `verification.md`. Tests first: each addition and hostile versions of
  it in `apps/api/tests/unit/course-text.test.ts`; stored to editor to stored, and reading, in
  `apps/web/tests/course-text.test.tsx`; every control by mouse and by keyboard, pasting, and the
  warning before leaving in `tests/browser/editor.spec.ts`
- [X] T014 [US3] Build the controls: in `packages/shared/src/course-text.ts`, the marks `underline`
  and `highlight`, `align`, data-model.md `Box.kind`, and `rule` (data-model.md "Text and syllabus
  body"); in `apps/web/src/features/teach/`, the toolbar of `contracts/pages.md` "Behavior" and the
  Quill formats of research.md R6, with no inline styles; the reader in
  `apps/web/src/features/courses/text-reader.tsx`; the warning of research.md R12

**Checkpoint**: Every control survives saving and shows the same to a student.

### Phase 7: User Story 4, publish a syllabus (P3)

**Goal**: A teacher writes one syllabus and opens it when it is ready.

**Independent test**: Write a syllabus, confirm students cannot see it, open it, and confirm they see
it with the schedule.

- [X] T015 [US4] Tests first: both syllabus routes, every kind of person, and both states in
  `apps/api/tests/contract/course-syllabus.test.ts`, and added to `course-access-matrix.test.ts`;
  versions and repeated requests in `apps/api/tests/integration/course-syllabus.test.ts`; writing,
  opening, reading, and the schedule in `apps/web/tests/syllabus.test.tsx`
- [X] T016 [US4] Build the slice: the `SYLLABUS` item (data-model.md `Syllabus.body`,
  `Syllabus.version`) and its open state (data-model.md `Outline.syllabusOpen`) in
  `apps/api/src/data/courses.ts` and `apps/api/src/routes/courses/app.ts`; both routes in
  `infra/modules/api/main.tf`; the pages in `apps/web/src/features/teach/` and
  `apps/web/src/features/courses/`, with the schedule made from the weeks
- [X] T017 [P] [US4] Add the syllabus row and its words to
  `infra/modules/analytics/queries/courses-all-items.sql` and `views.tf` (data-model.md "Analytics")

### Phase 8: User Story 5, part 1: tables (P3)

**Goal**: A teacher adds a table whose words cannot be scrambled by ordinary editing.

**Independent test**: Add a table, fill it, change its rows and columns, save, and confirm a student
sees the same.

- [X] T018 [US5] Tests first in `tests/browser/tables.spec.ts` and
  `apps/web/tests/course-text.test.tsx`: every case research.md R7 lists, the limits, saving while a
  cell is in use, and older tables with joined or formatted cells kept exactly
- [X] T019 [US5] Build the table block in `apps/web/src/features/teach/` as research.md R7 and
  data-model.md "Between the stored body and the editor" say, with the limits of data-model.md
  `Table`. The stored form does not change. Remove today's warning about older tables

**Checkpoint**: All three stories' tests pass together.

### Phase 9: Finish PR 2

- [X] T020 Ask the owner to approve the ● wording PR 2 uses (leaving, table that cannot be edited).
  Run the same checks, plan review, alarm and log check, and cost check as T011, expecting only the
  syllabus routes, code, website, and saved queries and views to change; update `verification.md`
- [ ] T021 **OWNER** Merge, approve, and do
  [quickstart PR 2](quickstart.md#pr-2-editor-tables-and-syllabus), including Firefox and Safari

## Block 3 — PR 3: Pictures and videos (rest of Story 5)

**Done when**: a teacher adds a picture and a YouTube video, both are withheld with their week, and
nothing reaches YouTube before Play. Needs T021 and T022. Suggested merge marker: none.

### Phase 10: User Story 5, part 2: pictures and videos (P3)

**Goal**: A teacher illustrates a page without exposing students' privacy.

**Independent test**: Add a picture and a video to a text in an unopened week. Open the week, and
confirm a student sees both, the video plays, and nothing went to YouTube before Play.

- [ ] T022 [US5] **OWNER** Approve `docs/adr/0025-pictures-and-youtube-in-course-text.md`, the
  privacy text, and the picture messages marked ● in `contracts/pages.md`. Nothing below starts before
  this (III.5)
- [ ] T023 [US5] Record PR 2 in `verification.md` and set the ADR's status. Tests first, then the
  security rules: `apps/web/tests/csp.test.ts` expects exactly `contracts/api.md` "Security headers";
  then change only `img-src` and `frame-src` in `infra/modules/web/main.tf`. The referrer header and
  everything else stay
- [ ] T024 [US5] Tests first: the JPEG check and removal of details, with files from several sources
  that hold no real data, in `apps/api/tests/unit/course-pictures.test.ts`; YouTube addresses, good
  and bad, and both new nodes in `course-text.test.ts`; the pictures route, saving, every refusal, and
  who may see a picture in `apps/api/tests/contract/course-pictures.test.ts`; moving, dropping, and
  deleting with a text, week, or syllabus in `apps/api/tests/integration/course-pictures.test.ts`;
  adding, reading, an expired link, and a stand-in player with no request before Play (SC-009) in
  `tests/browser/media.spec.ts`
- [ ] T025 [US5] Build the shared rules and the service: `packages/shared/src/course-pictures.ts`
  (research.md R8); the nodes of data-model.md `Picture.id`, `Picture.alt`, `Picture.width`,
  `Picture.height`, `Video.id`, `Video.title`, and `Video.start` in `course-text.ts`;
  `picture_missing` in `errors.ts`; the form, links, and moving of pictures (research.md R9 and R10;
  data-model.md `Upload.type`, `Upload.expiresAt`, and "Bucket `files`") in
  `apps/api/src/data/files.ts`, `apps/api/src/data/courses.ts`, and
  `apps/api/src/routes/courses/app.ts`; the route in `infra/modules/api/main.tf`
- [ ] T026 [US5] Build the pages: adding a picture (redrawn in the browser, with its description) and
  a video by its address in `apps/web/src/features/teach/`; showing both in
  `apps/web/src/features/courses/`, with the Play button and frame of research.md R11; the privacy
  text in `apps/web/src/routes/privacy.tsx`, `apps/web/tests/privacy.test.tsx`, and its source
  `specs/006-amazon-sign-in/contracts/pages-and-text.md`

**Checkpoint**: The browser tests pass under the new security rules with no violation.

### Phase 11: Polish and finish PR 3

- [ ] T027 Run the same checks, plan review, alarm and log check, and cost check as T011, expecting
  only the pictures route, code, website, and the two security rules to change. Record SC-001 to
  SC-009 in `verification.md`, with what still needs dev; update `README.md` and
  `docs/operations.md`; search tracked files for private values; set the spec's status
- [ ] T028 **OWNER** Merge, approve, and do
  [quickstart PR 3](quickstart.md#pr-3-pictures-and-video). A real video must play with no "Error
  153". The results go in the next pull request, whatever it is for
- [ ] T029 **OWNER** After the first full month, compare the cost with
  [plan.md](plan.md#cost-impact)

## Dependencies

```text
T001 ─┐
T002 → T003 → Story 1 (T004 → T005 → T006) → Story 2 (T007 → T008; T009) → T010 → T011 → T012
T012 → Story 3 (T013 → T014) → Story 4 (T015 → T016; T017) and tables (T018 → T019) → T020 → T021
T021, T022 → T023 → T024 → T025 → T026 → T027 → T028 → T029
```

- Story 2 needs Story 1's service (T005), and its browser journey needs Teach (T006).
- Story 4 and tables both need Story 3's editor (T014), but not each other.
- Pictures and videos need T014, and the owner's approval (T022).
- T010 and T022 only need the documents, so the owner can do them at any time before.

## Parallel examples

- **Block 1**: T001 beside T002 and T003. T009 beside T007 and T008. In T004, the contract,
  integration, and web tests are separate files.
- **Block 2**: T017 beside T015 and T016. Tables (T018, T019) beside the syllabus service in T016.
- **Block 3**: in T024, each test file is separate. Once the shared rules in T025 exist, the service
  and T026 touch different files.

## Implementation strategy

**First useful result (MVP)**: Block 1, Stories 1 and 2 together. Opening a week means little until a
student's page follows it, and both must change in the same release so that nobody loses access.

Each block then adds something a class can use on its own, and each is checked on dev before the next
begins. If Block 3 waits for approval, Blocks 1 and 2 are complete without it.
