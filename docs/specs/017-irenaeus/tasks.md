---
description: "Task list for the Irenaeus Fast Track"
---

# Tasks: The Irenaeus Fast Track

**Input**: [plan.md](plan.md), [spec.md](spec.md), [data-model.md](data-model.md), [contracts/page.md](contracts/page.md)

**Grouping**: one pull request. `[US1]` to `[US3]` name the story in spec.md. `[P]` can be done beside its neighbors.

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, or **OWNER**, at the start of each task.

## Rules for whoever runs these tasks

- `F/` below means `apps/web/src/features/fast-tracks/irenaeus/`.
- The repository is public. No local path, private file or folder name, identifier, or email address goes into code, tests,
  comments, commits, or output (FR-015). The mockup is read-only, and its place is given outside the repository.
- Do not reword or correct the text, notes, or study data (FR-005), even what looks wrong. Report it.
- Change nothing in `didache/`, and import nothing from it. Its code is the pattern to follow.
- Add no role, ability, route, navigation link, library, AWS resource, or looser security rule. If one seems needed, stop.
- Put no merge marker in a commit message or the pull request's title.
- Write each task's tests with it. `gate` proves the rest.

## Phase 1: Foundation

- [x] T001 `engineer` Copy the mockup's five books once, with a script that is not committed, into `F/books/book-1.json`
  to `book-5.json` (plan D4), and add that folder to `.prettierignore`. Write `F/study.ts` without any `file` field, with the
  stops and parts, all as data-model.md says. Meets: FR-002, FR-005 to FR-007, FR-015. **Check**: new
  `apps/web/tests/irenaeus-text.test.ts`: every row and checksum of data-model.md "Checks"; every key phrase in its
  passage; a note or reference for every marker; Book II's note 4 is the only note without one; every `where` and stop
  exists; no file name or folder path in the folder, by general patterns that name nothing private
- [x] T002 `engineer` Write `F/books.ts`: types, the five addresses (`?url`), one query for each book, and all five for
  search (plan D1 to D3). Meets: FR-009 to FR-011. **Check**: new `apps/web/tests/irenaeus-logic.test.ts`: a refused
  answer, one that is not JSON, and the wrong book are failures; asking again fetches again; a loaded book is not fetched
  twice
- [x] T003 [P] `engineer` Write the plain functions `F/search.ts` (words, exact words, ranges, results), `F/passage.ts`
  (cuts a passage into bold, marked, and note parts; citations), and `F/bible.ts` (labels, both addresses with the
  mockup's book codes, a chapter's references without repeats, and the stored choice). Meets: FR-001, FR-003. **Check**:
  `irenaeus-logic.test.ts`: under 3 letters; quoted words; a word's beginning; a mark inside a key phrase; a preface; a
  reference without verses and one with several; "Corinthians" without a number; storage that refuses or holds nonsense

## Phase 2: Story 1, meet Irenaeus and walk the five peaks (P1)

**Independent test**: open `/fast-tracks/irenaeus` as a guest and do everything in Story 1.

- [x] T004 [US1] `engineer` Build `F/irenaeus-page.tsx`, `F/intro.tsx`, `F/peaks.tsx`, `F/chapter.tsx`, `F/topic.tsx`,
  `F/about.tsx`, `F/bible-link.tsx`, and `F/irenaeus.css`: contracts/page.md "Order and headings", the moves, and the
  loading and failure of a book. Take only the `peaks` picture with its sky and sun, with colors in the style file from the
  design tokens. Add the entry at the start of `apps/web/src/features/fast-tracks/list.ts`, with the spec's title and
  description. Needs T001 to T003. Meets: FR-001, FR-002, FR-004, FR-009 to FR-012, FR-016, FR-017. **Check**: new
  `apps/web/tests/irenaeus.test.tsx`: one main heading and no skipped level; only Book I is fetched at first; each stop by
  click and key, with focus; a move while a book loads shows the last choice; a failure, then **Try again**
- [x] T005 [US1] `engineer` Add `F/notes.tsx`: the note box, note and ✝ buttons, and the button beside the heading of
  II.2. Meets: FR-008. **Check**: `irenaeus.test.tsx`: every edition note and Bible note has a button that opens it; a
  reference with no link; Close and Escape return focus

## Phase 3: Story 2, read and search all five books (P1)

**Independent test**: read all five books, and follow a search result into a chapter that has no stop.

- [x] T006 [US2] `engineer` Add **Read it all** and the five buttons to `F/irenaeus-page.tsx`, and `F/search-box.tsx`,
  as contracts/page.md "Behavior" and "Loading" say. Needs T004. Meets: FR-003, FR-010, FR-011. **Check**:
  `irenaeus.test.tsx`: the other books are fetched at the first search and not before; the search changed while loading; 1
  result, 30, and **Show more**; nothing found; a result with a stop, and one without and the way back; one book fails,
  no partial results, and **Try again** asks only for it

## Phase 4: Story 3, find Irenaeus from the home page (P1)

**Independent test**: as a guest and a student, follow the banner to Irenaeus and **All fast tracks** to the Didache.

- [x] T007 [US3] `engineer` Add cases with the real list to `apps/web/tests/fast-tracks.test.tsx`: Irenaeus, then the
  Didache; the banner with Irenaeus and **All fast tracks**; a new, waiting, declined, or suspended person refused at
  `/fast-tracks/irenaeus` with nothing loaded; a visitor asked to sign in. Remove or loosen no present case. Needs T004.
  Meets: FR-012 to FR-014, SC-002, SC-008. **Check**: they pass

## Phase 5: Browser proof and finish

- [x] T008 `engineer` Add `.json` to the types in `tests/browser/server.ts`, and write `tests/browser/irenaeus.spec.ts`
  under the real security headers: from the banner; stops by mouse, touch, and keyboard; a search across books to a passage;
  a note; a Bible reference, its link, and the choice after a reload; another book; accessibility. Watch the network: no book
  on the home page or the list, one at the first stop, none twice. Make a book fail once, then **Try again** (SC-005), also
  in a search. A waiting person is refused and fetches no book. Needs T005 to T007. Meets: FR-009 to FR-011, FR-016,
  FR-017, SC-004 to SC-006, SC-008. **Check**: it passes
- [x] T009 `engineer` In the same file, check the layout at 320, 820, and 1,280 px: the page does not scroll sideways, and
  no two labels, stops, or the scene's title overlap. Add `/fast-tracks/irenaeus` to the narrow-screen list in
  `tests/browser/fast-tracks.spec.ts`. Needs T008. Meets: FR-018, SC-007. **Check**: it passes
- [x] T010 [P] `engineer` Add a step to `tests/e2e/member.spec.ts`: from the home page's banner open Irenaeus, see Book I's
  text, then the first stop of Book III and its text. Keep the Didache's step. Meets: SC-001. **Check**: lint and types
  pass here; it runs on dev in T013
- [x] T011 `engineer` In `docs/specs/017-irenaeus/verification.md` (new), record the sizes as built, on disk and compressed,
  against plan.md "Cost impact", and that no AWS resource, log, or alarm changed. Needs T006. Meets: VIII.3. **Check**: the
  books are within 5% of the plan and the page's own files under 20 KB compressed, or report it
- [ ] T012 `minion` Push `017-irenaeus` and open the pull request, on the owner's instruction recorded in spec.md
  "Status". The description says: no marker, because it is large and only a full release proves the new files; not
  high-risk by VII.8, with the reason in plan.md. **Check**: `gate` passes

## Phase 6: Release and accept

- [ ] T013 `senior-engineer` Merge with no marker and release to dev, with the `merge-and-release` skill. Needs T012.
  **Check**: the plan shows no unexpected change, and the release's end-to-end tests pass
- [ ] T014 `product-expert` Check the finished work once against spec.md, and record it in `verification.md`. Needs T013
- [ ] T015 **OWNER** Do the checks by hand in plan.md "Test strategy" (SC-001), and review what spec.md marks "proposed",
  "What looks wrong", and the open items. Needs T013. Blocks nothing on dev

## Order

T001, T002, and T003, then T004. After it T005, T006, and T007, then T008 and T009. T010 can be done at any time after
T004, and T011 after T006. Stories 2 and 3 both need T004, so the smallest useful part is Phases 1 and 2; all of it
ships together. No infrastructure or alarm task is needed (plan.md "Infra changes" and "Observability").

Nothing is blocked on the owner: the wording and heading order are settled for dev in spec.md.
