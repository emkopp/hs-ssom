---
description: "Task list for keeping the reader's place in the Irenaeus fast track"
---

# Tasks: Keep the Reader's Place in the Irenaeus Fast Track

**Input**: [plan.md](plan.md), [spec.md](spec.md), [contracts/page.md](contracts/page.md)

**Grouping**: one pull request. `[US1]` to `[US4]` name the story in spec.md.

**Who**: `engineer`, `minion`, `senior-engineer`, `pm`, or **OWNER**, at the start of each task.

## Rules for whoever runs these tasks

- `F/` below means `apps/web/src/features/fast-tracks/irenaeus/`. T001 to T008 are best done by one engineer, in order.
- Do not change `F/books/`, `STUDY`, `STOPS`, the subtitles, any checksum, the Didache, `apps/web/src/routes/`, or
  `apps/web/src/auth/`.
- The three new texts are approved word for word: spec.md "Wording".
- Name no document except `spec.md`, `plan.md`, or `data-model.md` in a comment in `F/`: a test refuses it.
- No `style=` or `<style>`, new library, or looser security rule. New classes start with `ir-`. Use the design tokens.
- Replace an existing test only where it states what the spec ends, with one at least as strict. List each one replaced
  for T010.
- On Windows, run the tests from a folder path with a capital drive letter (`C:`). With a small one, Vitest finds no tests.

## Phase 1: Setup

- [x] T001 `engineer` **Blocked until `irenaeus-ux-fixes` is merged to `main`.** Rebase `019-irenaeus-place` on
  `origin/main`, and go through plan.md "Re-check after the rebase" against the merged code. If something there would
  change a decision, stop and report it. **Check**: the branch holds only `docs/specs/019-irenaeus-place/` beyond `main`, and
  the present Irenaeus tests pass on it before any change

## Phase 2: Story 1, come back to the chapter (P1)

**Independent test**: open five chapters in the five ways, load again, and go Back and Forward five times.

- [x] T002 [US1] `engineer` Write `F/address.ts` (D1, D2; plan.md "Data model", `Shown`). Put the router around the page in
  the setup of `apps/web/tests/irenaeus.test.tsx` and `irenaeus-layout.test.tsx`: `RouterContextProvider` with
  `createAppRouter(createMemoryHistory(…))`, which draws at once. Needs T001. Meets: FR-001, FR-004, FR-005. **Check**:
  `irenaeus-logic.test.ts`: 178 different addresses, each read back; `#III.11`, `#I.preface`, `#V.36`, and `#IV` written
  out; every example in the contract that names nothing. The count of source files in `irenaeus-text.test.ts` goes up by
  one, and the present page tests pass with only their setup changed
- [x] T003 [US1] `engineer` In `F/irenaeus-page.tsx`, open from the address, add steps, and follow Back and Forward: D3 to
  D7, contract "Opening" and "Steps". Needs T002. Meets: FR-001 to FR-006. **Check**: `irenaeus.test.tsx`:
  - each of the 173 chapter addresses opens with its heading focused, and asks for its own book only
  - book button, entry, stop, Back, On, and result each add one step; everything in the contract's last row, and choosing
    again what is open, adds none
  - from the plain address, I.9 and III.1, then Back, Back, and Forward show I.9, I.8, and I.9, focused; the list closes
  - an address that names nothing gives the plain page and address, and no step; a failed book keeps the chapter, also
    after **Try again**

## Phase 3: Story 3, read the whole of the book I am in (P2)

Before Story 2, because it completes the address.

**Independent test**: from a chapter of each book, **Read it all**, change books, load again, and leave it.

- [x] T004 [US3] `engineer` In `F/irenaeus-page.tsx`, let **Read it all** open the book being read, let the dark buttons
  choose and mark the book, and give it its address and steps: D8, contract "Read it all". Remove the round row, and its
  rules from `F/irenaeus.css`. Replace the tests that press the round buttons or expect no marked book. Needs T003. Meets:
  FR-001, FR-002, FR-008. **Check**: `irenaeus.test.tsx`: Story 3, scenarios 1 to 5, from all five books; the five
  addresses of whole books; leaving after IV to V gives V.2, and after IV to V to IV gives the chapter left

## Phase 4: Story 2, find the next stop (P2)

**Independent test**: all nine stops, by the link and the picture alone.

- [x] T005 [US2] `engineer` Add the link below Back and On in `F/irenaeus-page.tsx`, the ids in `F/peaks.tsx`, and the quiet
  look in `F/irenaeus.css`: D10, contract "The link to the picture" and "Both links". Needs T004. Meets: FR-002, FR-007,
  FR-010. **Check**: `irenaeus.test.tsx`: the right words at each of the nine stops; no link at I.9, at the six chapters
  that have a topic only, or in **Read it all**; the marked stop gets the focus; no step

## Phase 5: Story 4, go back to the search results (P2)

**Independent test**: search, **Show more**, open a late result, and return from the heading and from the end.

- [x] T006 [US4] `engineer` Move the search up to `F/irenaeus-page.tsx`, pass the results to `F/search-box.tsx`, remember
  the one opened last, and show the link in both places, with a slot after the heading in `F/chapter.tsx`: D9, D10,
  contract "Back to the results". Needs T005. Meets: FR-002, FR-009, FR-010. **Check**: `irenaeus.test.tsx`: Story 4,
  scenarios 1 to 3, with a result past the 30th; after On to other chapters it still leads to the result opened last; the
  first result if none was opened, or after the words changed; no step

## Phase 6: Browser proof and finish

- [x] T007 `engineer` Extend `tests/browser/irenaeus.spec.ts`, and replace the steps there that press the round buttons.
  Needs T006. Meets: FR-001, FR-002, FR-006, FR-007, FR-009, FR-010, SC-002 to SC-007. **Check**: it passes, with:
  - from the plain address, a chapter in each of the five ways; loading again at each; Back and Forward five times; one
    more Back leaves the page. `history.length` grows by one each time. This also proves the `flush` of D5
  - at 1240 by 860 and 390 by 800 px, loading `#III.11`, `#IV.7`, and `#V.36` again after scrolling away, and Back to
    each: once the fonts and the book are there, the bar and the heading's first line are on the screen, and the heading
    has the focus. `#IV` shows its preface's heading at the top
  - opening `#IV.20` fetches Book IV only; `#II.99` starts at **Start here** with the plain address
  - the link to the picture shows the marked stop at stops 1, 5, and 9, at both sizes, also after the picture was slid
    away by hand; and "Back to the results" shows a result past the 30th
  - by keyboard only, both links; at 320 px, no sideways scrolling with a search and both links showing; accessibility
    with both links showing, and in **Read it all**
- [x] T008 `engineer` Add the line of contract "The line in the fast track style" to
  `docs/fast-tracks/style/2026-fast-track-style.md`. In `docs/specs/019-irenaeus-place/verification.md` (new), record the size of
  the page's script and style before and after, on disk and compressed, the replaced tests, and that no AWS resource, log,
  or alarm changed. Needs T007. Meets: FR-004, FR-011, FR-012, VIII.3. **Check**: the page's own files grew by under 3 KB
  compressed, and `git diff main --stat` lists nothing of the Didache, `infra/`, the routes, or signing in
- [x] T009 `minion` When the owner has said to: push the branch and open the pull request. The description gives: the marker
  from plan.md "Delivery", in words, with its reason; and that it is high-risk only because existing tests are replaced,
  with the list from verification.md. Put the skip marker nowhere. Needs T008. **Check**: `gate` passes

## Phase 7: Release and accept

- [x] T010 `senior-engineer` Review once, only the replaced tests (VII.8). Then merge with the marker of plan.md "Delivery",
  after reading VII.6 as it is then, and release to dev, with the `merge-and-release` skill. Needs T009. **Check**: the
  plan shows no unexpected change, and the smoke test passes
- [x] T011 `pm` Check the finished work once against spec.md, and record it in `verification.md`. Needs T010
- [ ] T012 **OWNER** On dev, on a real phone: open a few chapters, use the phone's own Back, switch to other apps for a
  while and return, and try both links. Needs T010. Blocks nothing on dev

## Order

T001 to T012, one after another, except that T011 and T012 can be done in either order. T002 to T006 change the same page,
so nothing is worth doing side by side. The smallest part that can be shown is T001 to T003, and all of it ships together.
No infrastructure or alarm task is needed (plan.md "Infra changes" and "Observability"); the cost check is in T008.

**Blocked**: T001, and so all of it, until `irenaeus-ux-fixes` is merged. T009 waits for the owner's word to push. No
decision is open.
