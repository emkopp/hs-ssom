---
description: "Task list for chapter navigation in the Irenaeus fast track"
---

# Tasks: Chapter Navigation in the Irenaeus Fast Track

**Input**: [plan.md](plan.md), [spec.md](spec.md), [subtitles.md](subtitles.md), [contracts/page.md](contracts/page.md)

**Grouping**: one pull request. `[US1]` to `[US3]` name the story in spec.md.

**Who**: `engineer`, `minion`, `senior-engineer`, `pm`, or **OWNER**, at the start of each task.

## Rules for whoever runs these tasks

- `F/` below means `apps/web/src/features/fast-tracks/irenaeus/`. T001 to T006 are best done by one engineer, in order.
- Do not change `F/books/`, the `STUDY` or `STOPS` values, any checksum, or anything of the Didache.
- Do not reword a subtitle or any other approved words. Report what looks wrong.
- Name no document except `spec.md`, `plan.md`, or `data-model.md` in a comment in `F/`: a test refuses it.
- No `style=` or `<style>`, new library, or looser security rule. New classes start with `ir-`. Use the design tokens.
- Replace an existing test only where it states what the spec ends, with one at least as strict. List each one replaced
  for T008.
- On Windows, run the tests from a folder path with a capital drive letter (`C:`). With a small one, Vitest finds no tests.

## Phase 1: Foundation

- [x] T001 `engineer` Write `F/subtitles.ts` from the bold column of subtitles.md, with a script that is not committed;
  `F/places.ts`; and `ASIDES` in `F/study.ts`: plan.md "Data model" and D2 to D4. Meets: FR-001, FR-007, FR-009, FR-010.
  **Check**: `apps/web/tests/irenaeus-text.test.ts`: all 173 equal subtitles.md, read with `?raw`; the numbers of entries
  equal the books' chapters; 15 topics in 15 chapters, each of the six with a key phrase in its chapter; the count of
  source files goes from 20 to 22. `apps/web/tests/irenaeus-logic.test.ts`: On from the preface of Book I passes all 173
  places once and ends at V.36, and Back returns; the words within a book, at a preface, and between books; the row's
  start at I.preface, I.1, I.8, and I.31

## Phase 2: Story 2, read on, chapter by chapter (P1)

First, because the chapter bar needs the page to know the chapter being read.

**Independent test**: from I.8, On until I.10 and Back until I.7; then all nine stops with the picture.

- [x] T002 [US2] `engineer` In `F/irenaeus-page.tsx`, replace `current` and `alone` with one `place` (D1), and give the
  chapter one layout with or without a topic (D9). Back, On, the picture, the book buttons, search results, and leaving
  **Read it all** follow contracts/page.md "Moving" and "Topic beside the chapter". Change the button's words in
  `F/search-box.tsx`. Needs T001. Meets: FR-006 to FR-009, FR-011, FR-013. **Check**: `apps/web/tests/irenaeus.test.tsx`:
  Story 2, scenarios 1 to 6; no Back at the preface of Book I and no On at V.36; a result in a chapter without a stop
  marks its book and no stop, and Back goes to the chapter before; **Go chapter by chapter** returns to a chapter without
  a stop; focus on the heading after each move, also while its book loads

## Phase 3: Story 1, open any chapter from the bar (P1)

**Independent test**: on a computer, choose each book, then its preface, a chapter with no stop, and its last chapter.

- [x] T003 [US1] `engineer` Build `F/chapter-bar.tsx` with the row, arrows, list button, box, and list, and put it in the
  page: contracts/page.md "The chapter bar", D5, D6, D8. Add the scrolling of D7 to the page, and the sentence of FR-012
  to `F/about.tsx`. Needs T002. Meets: FR-001 to FR-003, FR-005, FR-006, FR-012 to FR-014, FR-016. **Check**:
  `irenaeus.test.tsx`: Story 1, scenarios 1 to 7, except what is on the screen; every entry of every book's list, with its
  subtitle and stop; an arrow at an end keeps focus and does nothing; opening the list moves focus to the present entry,
  and Close and Escape return it; a book, a stop, and the same entry again each close the list and put the row back; no
  bar in **Read it all**; only Book I is fetched while looking; the bar works while a book loads and after it failed;
  headings skip no level. In `irenaeus-text.test.ts`, the count of source files goes to 23

## Phase 4: Story 3, find a chapter on a phone (P1)

**Independent test**: at 390 and 320 px, by touch only, open a chapter with no stop in each book.

- [x] T004 [US3] `engineer` Style the bar in `F/irenaeus.css`: the row and grid from 64em, the box and one-column list
  below it (D5). Follow the owner's approved picture: peach ground with a Deep flame line under it, white entries, the
  present one filled. The book buttons stay as they are. Subtitles wrap, and nothing is cut. Needs T003. Meets: FR-002 to
  FR-004, FR-017. **Check**: T005; and look once at 1240 by 860 and 390 by 800 px, with the list closed and open

## Phase 5: Browser proof and finish

- [x] T005 `engineer` Extend `tests/browser/irenaeus.spec.ts`, and replace its old Back steps. Needs T004. Meets: FR-004,
  FR-005, FR-014, FR-016, FR-017, SC-001, SC-002, SC-004 to SC-007. **Check**: it passes, with these cases:
  - at 1240 by 860 and 390 by 800 px, after each of the five book buttons, and after the entries I.7 and IV.7 (the
    longest headings), `#ir-chapters` and the first line of the heading are both on the screen
  - at 1240 px six entries show, and neither the box nor its list; at 390 px the box shows, and not the row
  - by touch at 390 and 320 px: the box, the list with the present entry in view, and a chapter without a stop in each
    book. The page does not scroll sideways, and in all five open lists no entry's content is wider or taller than the entry
  - by keyboard only: the list, Escape, an entry, an arrow to the end of the book, On into Book II
  - looking through the row and the list fetches no book, and a chapter of another book fetches that one, once
  - accessibility with the list closed and open, on both layouts
- [x] T006 `engineer` In `docs/specs/018-irenaeus-chapters/verification.md` (new), record the size of the page's script and
  style as built, on disk and compressed, against [spec 017's](../017-irenaeus/verification.md), the replaced tests, and
  that no AWS resource, log, or alarm changed. Needs T005. Meets: VIII.3, FR-015. **Check**: the page's own files are
  under 20 KB compressed, the books are the same size, and `git diff main --stat` lists nothing of the Didache or `infra/`
- [x] T007 `minion` When the owner has said to: commit the branch, with these documents and the two files in
  `docs/fast-tracks/style/`, push it, and open the pull request. The description gives: the fast marker, with the reason in
  plan.md "Delivery"; high-risk only because existing tests are replaced, with the list from verification.md. Put the skip
  marker nowhere. Needs T006. **Check**: `gate` passes

## Phase 6: Release and accept

- [x] T008 `senior-engineer` Review once, only the replaced tests (VII.8). Then merge with `[fast ci]` and release to dev,
  with the `merge-and-release` skill. Needs T007. **Check**: the plan shows no unexpected change, and the smoke test passes
- [x] T009 `pm` Check the finished work once against spec.md, and record it in `verification.md`. Needs T008
- [ ] T010 **OWNER** On dev, look at the bar on a computer and a phone, and read the six topic notes that are shown for the
  first time. Needs T008. Blocks nothing on dev

## Order

T001 to T010, one after another: T002 to T004 change the same page, so nothing is worth doing side by side. The smallest
part that can be shown is T001 to T004, and all of it ships together. No infrastructure or alarm task is needed (plan.md
"Infra changes" and "Observability"); the cost check is in T006.

Nothing is blocked on a decision. T007 waits for the owner's word to commit and push.
