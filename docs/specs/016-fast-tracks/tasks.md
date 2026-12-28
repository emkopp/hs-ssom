---
description: "Task list for Fast Tracks and an Architecture Page"
---

# Tasks: Fast Tracks and an Architecture Page

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/pages.md](contracts/pages.md), [quickstart.md](quickstart.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Grouping**: by pull request (plan.md "Delivery"), then by story. `[US1]` to `[US4]` name the story in spec.md.

**Tests**: required by the constitution (VII). Write them first and see them fail.

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, or **OWNER**, at the start of each task. `[P]` can be done at the
same time as its neighbors.

## Rules for whoever runs these tasks

- **OWNER** tasks are only the owner's. Never mark one done without the owner's word.
- Agents commit, push, or open a pull request only when the owner asks. Only the `senior-engineer` merges and releases to
  dev (II.6, VII.8). Nobody releases production from this list.
- The repository is public. No local path, private file name, account number, resource identifier, or email address goes
  into code, tests, documents, commits, or output (FR-020). The mockup's project is read-only, and its place is given to
  the engineer outside the repository.
- Do not reword the Didache, the notes, the topic answers, the quotations, or "Read with care" (FR-011). Report what looks
  wrong. Page wording is in spec.md "Wording". Do not change it without asking.
- Add no library, AWS resource, route in the service, or looser security rule. If one seems needed, stop and report.
- `support.impersonate` is never given to another role.
- A task is done when the tests for what it changed pass and the cost note is current. `gate` proves the rest (VII.5).

## What waits for the owner

| Decision | Blocks | Until then |
|----------|--------|------------|
| The words "The page could not be loaded. Load it again." ([contract](contracts/pages.md#the-failure-message)). **Approved by the owner on 2026-12-27** | Nothing now | Settled, with these words (T015) |
| One release for both parts, or one for each. **The owner chose one for each on 2026-12-27** | Nothing now | Settled: pull request 1 is released on its own, ahead of pull request 2 |

## Pull request 1: Fast Tracks (Stories 1, 2, and 4)

**Done when**: every approved person finds the Didache from the header, the quick links, and the banner, and can walk,
read, and search it. No one else is offered it.

### Phase 1: Foundation (all three stories need it)

- [x] T001 `engineer` Add `fasttracks.view` for all five roles in `packages/shared/src/access.ts`. Add its row to
  `docs/specs/004-roles-and-admin/contracts/access.md`, with the two course rows that are missing there. Update the tables in
  `apps/api/tests/unit/access.test.ts`, `apps/api/tests/unit/support-session.test.ts`,
  `apps/api/tests/contract/me.test.ts`, and `apps/api/tests/contract/support.test.ts`. Meets: FR-001, FR-002, FR-005,
  FR-025. **Check**: those tests, for every role and status, and for a support view of a guest
- [x] T002 `engineer` Add the list `apps/web/src/features/fast-tracks/list.ts` (data-model.md `Fast track.id`,
  `Fast track.title`, `Fast track.description`, `Fast track.load`), the list page `fast-tracks-page.tsx` and
  `fast-tracks.css` beside it, and `apps/web/src/routes/fast-tracks.tsx`. Add `/fast-tracks` and `/fast-tracks/$trackId`
  to `apps/web/src/routes/router.tsx` (research R6), with the message for code that cannot be fetched. Let
  `apps/web/src/routes/signed-in.tsx` pass on `bands`, with waiting and refused text still inside the page's width.
  Meets: FR-009, FR-015, FR-020. **Check**: new `apps/web/tests/fast-tracks.test.tsx`: the list's rules; one and two
  entries, newest first; each role; a waiting person; a visitor is sent to sign in; an unknown address; a failed load

### Phase 2: Story 1, walk and read the Didache (P1)

**Independent test**: open `/fast-tracks/didache` as a guest with no class, and do everything in Story 1.

- [x] T003 [US1] `engineer` Copy the mockup's data once into `text.ts` and `study.ts` in
  `apps/web/src/features/fast-tracks/didache/`, typed and trimmed as data-model.md "The Didache" says (research R5).
  Meets: FR-011, FR-012, FR-020, SC-003. **Check**: new `apps/web/tests/didache-text.test.ts`: every row of that table,
  both checksums included, and no file name or folder path in the folder's source
- [x] T004 [P] [US1] `engineer` Write the plain functions, in the same folder: `search.ts` (words, exact words, matches),
  `verse.ts` (cuts a verse into bold, marked, and note parts), and `bible.ts` (labels, both address forms, and the stored
  choice, data-model.md AP-2). Meets: FR-010, FR-014. **Check**: new `apps/web/tests/didache-logic.test.ts`, with Tobit
  and Sirach, a chapter range, a reference with several verses, and storage that refuses or holds nonsense
- [x] T005 [US1] `engineer` Build the page, road, part buttons, chapter, Back and On, and **Read it all**, in
  `didache-page.tsx`, `road.tsx`, `chapter.tsx`, and `didache.css`, as contracts/pages.md "The Didache page" says. The
  stops are the points in data-model.md. Use the design tokens. Needs T002 to T004. Meets: FR-010, FR-022. **Check**: new
  `apps/web/tests/didache.test.tsx`: moves by click and key, focus, what is marked as present, and both views
- [x] T006 [US1] `engineer` Add search with results, the note box, the button beside "Riddle's title" for the 14 chapter
  notes, topic notes, both boxes, "About this text", "About the links", and the choice of Bible site. Files: `notes.tsx`,
  `topics.tsx`, and `search-box.tsx` in the same folder. Meets: FR-010, FR-013, FR-014. **Check**: `didache.test.tsx`: all
  151 notes open; Close and Escape return focus; chapter 6 says that it has no topic note; nothing found is said
- [x] T007 [US1] `engineer` Add a guest, a support person, and a waiting person to `tests/browser/data.ts` and
  `tests/browser/site.ts`, then `tests/browser/didache.spec.ts`: stops by mouse, touch, and keyboard; search to a verse; a
  note; a Bible link's address and new tab; the choice after a reload; 320 px; accessibility. Meets: FR-021, FR-022,
  SC-006, SC-007. **Check**: it passes under the real security headers

### Phase 3: Story 2, find the fast tracks (P1)

**Independent test**: follow each way in with each role, then as a visitor and as a waiting person.

- [x] T008 [US2] `engineer` Put **Fast Tracks** first in `apps/web/src/ui/member-links.tsx`. Add
  `apps/web/src/features/fast-tracks/banner.tsx`, and show it above the quick links in `apps/web/src/routes/home.tsx`.
  Arrival does not change. Needs T002. Meets: FR-002, FR-006 to FR-009, SC-002, SC-004. **Check**: `home.test.tsx`,
  `arrival.test.tsx`, and `fast-tracks.test.tsx` in `apps/web/tests/`: each role; one and two entries; no banner for a
  visitor, a waiting person, or an account that cannot be read; a support view of a guest
- [x] T009 [US2] `engineer` Add `tests/browser/fast-tracks.spec.ts`: from the banner to the Didache; an administrator's
  home page and member pages at 320 px; none of the Didache's text is fetched on the home or list page. Needs T007 and
  T008. Meets: FR-015, FR-022, SC-007, SC-008. **Check**: it passes
- [x] T010 [P] [US2] `engineer` Add the two approved points to `apps/web/src/routes/privacy.tsx` and to
  `docs/specs/006-amazon-sign-in/contracts/pages-and-text.md`, with the expected release date as "Last updated". Meets:
  FR-023. **Check**: `apps/web/tests/privacy.test.tsx`

### Phase 4: Story 4, add another fast track (P3)

- [x] T011 [US4] `engineer` Write `apps/web/src/features/fast-tracks/README.md`: how to add one, and that private content
  needs a server check first. Then follow it with a small trial fast track and remove the trial. Meets: FR-024, SC-009.
  **Check**: the trial needed 1 new folder and 1 new entry, noted in `docs/specs/016-fast-tracks/verification.md` (new)

### Phase 5: Finish pull request 1

- [x] T012 `engineer` Add to the member journey in `tests/e2e/member.spec.ts`: Fast Tracks is the first link, and the
  Didache opens and moves one stop. It runs on dev in T030. Meets: SC-001. **Check**: lint and types pass
- [x] T013 `engineer` In `verification.md`, note the size of the new web files against plan.md "Cost impact", and that no
  AWS resource, log, or alarm changed (plan.md "Observability"). Meets: VIII.3. **Check**: under 1 MB for each page, or
  report it
- [x] T014 `minion` When the owner asks: push `016-fast-tracks` and open pull request 1. The description proposes **no**
  marker, with the reason from plan.md "Delivery" (two releases, at the owner's request), says that it is high-risk, and
  records T015. Never put a marker in a commit message or the pull request's title (VII.7). **Check**: `gate` passes
- [x] T015 **OWNER** Approve or change the words "The page could not be loaded. Load it again." If they change, the
  `engineer` updates them in the code, the test, and the contract. Approved unchanged on 2026-12-27
- [x] T016 `senior-engineer` Review pull request 1 once (VII.8): who gets the ability, that the role check stands before
  each page, and that nothing private came along. **Check**: "Ready to merge", or the problems are fixed

## Pull request 2: Architecture (Story 3)

**Done when**: administrators and support open Architecture from Support, no one else can, and administrators still cannot
view the site as someone else. Build it on a branch `016-architecture`, made from `016-fast-tracks` after T013.

### Phase 6: Story 3, see how the site is built (P2)

**Independent test**: open Support as each role. Trace a connection, open the patterns, and switch views.

- [x] T017 [US3] `engineer` Add `architecture.view` for administrator and support in `packages/shared/src/access.ts`, its
  row in `docs/specs/004-roles-and-admin/contracts/access.md`, and the tests that T001 names. Show Support for either ability
  in `apps/web/src/ui/member-links.tsx` and `apps/web/src/routes/support.tsx`, and the view tools only for
  `support.impersonate` in `apps/web/src/features/support/support-page.tsx`. Meets: FR-003 to FR-005, FR-025. **Check**:
  `access.test.ts`, `support-session.test.ts`, and `apps/web/tests/support.test.tsx`: each role; an administrator, and a
  support view of that role, see no view tool; the service still refuses an administrator a support session
- [x] T018 [P] [US3] `engineer` Check both models, the guide, and `system-design.svg`, all under `docs/architecture/`,
  against `infra/`, starting from research R4. Correct them, and date the guide. Then rebuild the two document pages with
  the `cloud-reference-architecture` skill; never edit those by hand. Meets: FR-019, FR-020. **Check**: each part and
  number compared, with differences listed in `verification.md`; the skill's own check is clean; a search finds no account
  number, resource identifier, or email address. If something cannot be settled from `infra/`, stop and report
- [x] T019 [US3] `engineer` Add `docs/architecture/cloud-reference-architecture/patterns.json` (data-model.md
  "Diagrams") and, in `apps/web/src/features/architecture/`, `sources.ts` (reads the files, research R3) and `patterns.ts`
  (the grade rule). Needs T018. Meets: FR-016, FR-018. **Check**: new `apps/web/tests/architecture-source.test.ts`: both
  document pages hold the same model and patterns as the site makes
- [x] T020 [P] [US3] `engineer` Add `steps.ts` in the same folder, which reads the steps and the date from the guide. Say in
  `docs/architecture/README.md` that the site shows them, that their form matters, and that a change there reaches the
  site and gets no skip marker. Needs T018. Meets: FR-017, FR-019. **Check**: new
  `apps/web/tests/architecture-steps.test.ts`: every step in order, three groups, and a date
- [x] T021 [P] [US3] `engineer` In `.github/workflows/checks.yml`, stop counting `docs/architecture/` as documents only.
  Meets: FR-018. **Check**: a new case in `scripts/tests/workflows.test.ts`; the present cases stay as they are
- [x] T022 [US3] `engineer` Write `layout.ts` (a plain function with a given text measure, research R1) and `diagram.tsx`,
  with tracing by mouse, touch, and keyboard, and colors only in `architecture.css`. Needs T019. Meets: FR-016, FR-021,
  FR-022. **Check**: new `apps/web/tests/architecture.test.tsx`: every part and connection of both models is drawn; each
  part's name says what it connects to; choosing, choosing again, and Escape
- [x] T023 [US3] `engineer` Write `architecture-page.tsx` and `patterns-panel.tsx` (contracts/pages.md "The Architecture
  page"), the route `/support/architecture`, and the link on Support. Needs T017, T020, and T022. Meets: FR-003, FR-016,
  FR-017, FR-019, SC-004. **Check**: `architecture.test.tsx`: both views, their patterns and text, the date, and a direct
  visit as each role, a waiting person, and a visitor
- [x] T024 [US3] `engineer` Add `tests/browser/architecture.spec.ts` (from Support as an administrator and as support:
  trace, a pattern's places, switch, 320 px with an administrator's full header, accessibility), and to `tests/e2e/member.spec.ts` that a member is refused
  `/support` and `/support/architecture`. Meets: FR-021, FR-022, SC-005 to SC-007. **Check**: the browser test passes under
  the real security headers
- [x] T025 `engineer` Add the size of the new files to `verification.md`, as in T013. Meets: VIII.3. **Check**: under 1 MB

### Phase 7: Merge, release, and accept

Pull request 1 is released first, on its own (T026).

- [x] T026 `senior-engineer` Merge pull request 1 with no marker, and release it to dev with the `merge-and-release`
  skill. Needs T015 and T016, and does not wait for pull request 2. If the day of release is not the "Last updated" date
  (T010), correct that first. **Check**: merged at the commit on which `gate` passed; dev's plan only updates
  functions in place; the smoke test and end-to-end tests pass; no alarm fired
- [x] T027 `minion` When the owner asks: move only the Story 3 commits of `016-architecture` onto the new `main`, push it, and open pull request 2. The
  description proposes **no** marker and says that it is high-risk. **Check**: `gate` passes; the pull request shows only
  Story 3
- [x] T028 `senior-engineer` Review pull request 2 once: the ability, Support for administrators, and the workflow change.
  **Check**: "Ready to merge", or the problems are fixed
- [x] T029 `senior-engineer` If `infra/` changed since T018, have the difference checked again. Then merge pull request 2
  with no marker. Meets: FR-019. **Check**: merged at the commit on which `gate` passed
- [x] T030 `senior-engineer` Release to dev with the `merge-and-release` skill. Meets: SC-001, SC-006. **Check**: dev's plan
  only updates functions in place; the smoke test and end-to-end tests pass; no alarm fired
- [ ] T031 **OWNER** Do quickstart.md "On dev", steps 1 to 7. Meets: SC-001, SC-004, SC-005. **Check**: each step as it says,
  or the difference reported
- [ ] T032 `product-expert` Accept the spec once, against its requirements and success criteria, from the tests, `verification.md`, and
  T031. **Check**: the result is in `verification.md`, and the spec's status says it. "Before the Next Production Release"
  stays open for the owner

## Order

- T001, then T002. T003 and T004 can start at once. T005, T006, and T007 follow in order.
- T008 needs only T001 and T002. T010 needs nothing. T011 needs T008. T012 and T013 need T009.
- Pull request 2 starts after T013. T017, T018, and T021 can be done side by side, then T019 and T020, T022, T023, T024.
- T014 to T016 can run while pull request 2 is built. T026 to T032 are one after another.

**Smallest useful part**: T001 to T010, the Didache and the ways to it. Story 4 adds the guide, and Story 3 stands alone.

## Stories and tasks

| Story | Tasks |
|-------|-------|
| 1 Didache | T001 to T007, T012 |
| 2 Ways in | T001, T002, T008 to T010 |
| 3 Architecture | T017 to T024 |
| 4 Another fast track | T002, T011 |
