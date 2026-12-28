---
description: "Task list for reading progress in the fast tracks"
---

# Tasks: Reading Progress in the Fast Tracks

**Input**: [plan.md](plan.md), [spec.md](spec.md), [contracts/progress.md](contracts/progress.md),
[ADR 0030](../../adr/0030-reading-progress-in-the-browser.md)

**Grouping**: two pull requests, each with all four stories: the Didache, then Irenaeus. `[US1]` to `[US4]` name the story.

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, or **OWNER**, at the start of each task.

## Rules for whoever runs these tasks

- `F/` below means `apps/web/src/features/fast-tracks/`.
- Do not change the texts, books, notes, topics, `STUDY`, `STOPS`, subtitles, any checksum, or either `bible.ts`. Do not copy
  the `chosen` variable from `bible.ts`: everyone shares it until a reload.
- All words are approved: spec.md "Wording". Use them exactly.
- In `F/didache/` and `F/irenaeus/`, name no document except `spec.md`, `plan.md`, or `data-model.md` in a comment: a test
  refuses it.
- No `style=`, `<style>`, `data:` picture, new library, or looser security rule. New shared classes start with `ft-`.
- Change an existing test only in its setup, or for the new date of the privacy page. If another one fails, the page changed
  something for unread chapters that it should not (D11). If it still seems needed, stop and report it.
- On Windows, run the tests from a folder path with a capital drive letter (`C:`). With a small one, Vitest finds no tests.

## First pull request: the shared code and the Didache

### Phase 1: Foundation

- [ ] T001 `engineer` **Blocked until spec 019 is merged to `main`.** Start `020-reading-progress` from `origin/main`, with
  these documents if they are not there yet. Go through the first three rows of plan.md "Re-check after 019". If something
  would change a decision, stop and report it. **Check**: beyond `main`, the branch holds documents only
- [ ] T002 `engineer` Write `F/progress/progress.ts` (ADR 0030, 1 to 8 and 12; D14). Needs T001. Meets: FR-007, FR-013 to
  FR-015, SC-008. **Check**: `apps/web/tests/progress.test.ts`:
  - both kept values of ADR 0030 written out as text, and read; not JSON, a wrong field, a wrong time, and a `v` of 0 are
    damaged; a `v` of 2 is newer
  - two sets with checks, undos, equal times, and different last chapters: the same result in either order, and no change
    when merged again; at the same time an undo wins
  - completion at the time of the latest stop; none after one undo; other sections do not matter; two fast tracks at once
- [ ] T003 `engineer` Write `F/progress/store.ts` (contract "Opening and writing"; D5, D6). Needs T002. Meets: FR-008,
  FR-011, FR-017, FR-018, SC-004, SC-006. **Check**: the same test file:
  - mark, undo, and mark again, opened anew each time; the exact keys; an undo stays as an entry with its time
  - with the clock set back, the new act is a millisecond later than the old one
  - two stores open on one storage each mark a different section, and one marks what the other has just undone: nothing is
    lost, and each act is stored as chosen
  - blocked, full on opening, full at a later write, damaged, older, and newer (on opening, and found before a write): no
    error, `keeping` is right, checks last until a reload, and what was stored before is the same text after
  - two accounts see nothing of each other, from storage and from memory; a support view touches no storage
- [ ] T004 `engineer` Add `accountId()` to `apps/web/src/auth/auth.ts` (D3). Write `F/progress/context.tsx`, and put the
  provider into `FastTrackRoute` in `apps/web/src/routes/fast-tracks.tsx` (D1, D2, D4). In `F/list.ts` and `F/README.md`, say
  that an `id` never changes once released, and that a new fast track gets its progress from `useProgress()` with lasting
  section names. Needs T003. Meets: FR-011, FR-013, FR-018. **Check**: `auth.test.tsx`: the ID after signing in, after a
  reload, and after a refresh; `null` once signing out begins. `fast-tracks.test.tsx`, with a small page that marks and shows:
  - the key holds the `sub` of the sign-in, also when `/api/me` describes someone else; a second account sees nothing
  - a support view starts and ends without a reload: empty in it, the person's own before and after, and no storage call
  - nothing shows once **Sign out** is chosen; a check made after the sign-in has expired is still kept as the same person's
- [ ] T005 `engineer` Add `--color-green` to `apps/web/src/styles/tokens.css`, and write `F/progress/pieces.tsx` and
  `progress.css` (contract "The look"). Needs T004. Meets: FR-019 to FR-021. **Check**: `tokens.test.ts`: the value of the
  green, and white against it at 3 to 1 or more. The rest is proven by T006 to T009

### Phase 2: Stories 1 and 2 in the Didache (P1)

**Independent test**: check off chapters by stop, in **Read it all**, and up to all 16, and undo one.

- [ ] T006 [US1] [US2] `engineer` In `F/didache/`, add the control, the marks in all five places, the part counts, the line
  under the picture, and the spoken count (contract "What shows where"; D9 to D11). Put the provider around the page in the
  setup of `didache.test.tsx`. Needs T005. Meets: FR-001 to FR-007, FR-013, FR-019, FR-020. **Check**: `progress.test.ts`: the
  16 names written out as text. `didache.test.tsx`:
  - for each of the 16: one control with its name; after one choice every place shows it, in words too; after another none does
  - none, some, and all read, for a part and the whole, word for word; no message box at the end
  - the focus and the chapter stay; the count is spoken after a check, once, also in **Read it all**, and not on moving
  - going through all 16 by On, and through **Read it all**, marks nothing (SC-005)
  - a kept chapter 17 is neither shown nor counted, and is still stored after

### Phase 3: Stories 3 and 4 in the Didache (P1, P2)

**Independent test**: read, leave, and return; then do it with blocked storage and in a support view.

- [ ] T007 [US3] [US4] `engineer` In `F/didache/`, set the last chapter and add the offer (contract "The last chapter and the
  offer"; D7, D13), the three sentences, and "Your progress" in `about.tsx`. Needs T006. Meets: FR-008, FR-009, FR-012,
  FR-016, FR-017. **Check**: `didache.test.tsx`: each row of the contract's table that applies; the offer's words, and that
  choosing it is like choosing the chapter; no offer on a first visit, or for a chapter that does not exist; each of the
  three sentences in its case; with blocked storage all 16 chapters open; the only keys stored are those of ADR 0030 and the
  Bible site
- [ ] T008 [US4] `engineer` Add the approved point at the end of "Who can see it" in `apps/web/src/routes/privacy.tsx` and in
  `docs/specs/006-amazon-sign-in/contracts/pages-and-text.md`, and set "Last updated" to the day of the pull request. Needs
  T001. Meets: FR-024. **Check**: `privacy.test.tsx`: the new point word for word, and the date

### Phase 4: Proof, documents, and release

- [ ] T009 `engineer` Extend `tests/browser/didache.spec.ts`. In a new `docs/specs/020-reading-progress/verification.md`,
  record the size of the page's own files before and after, on disk and compressed, any test whose setup changed, and that no
  AWS resource, log, or alarm changed. Needs T007, T008. Meets: FR-016, FR-019, FR-021 to FR-023, VIII.3, SC-003, SC-007, SC-009.
  **Check**: it passes, with:
  - check off three chapters, chapter 5 among them, load again, and continue by the offer; then another person in the same
    browser sees none of it, and the first sees all of it again
  - by keyboard only: check, undo, the focus stays on the control, and On; the control is at least 44 px high
  - at 320 px, no sideways scrolling with the offer, all six entries of a part read, and the list open; no entry cut off; at
    1240 by 860 and 390 by 800 px the bar and the first line of a read heading are both on the screen
  - accessibility with marks showing, at both sizes, on chapter 5, and in **Read it all**
  - no request but for the site's files, its settings, and `GET /api/me`, and none with a body
  - the web app grew by at most 8 KB compressed
- [ ] T010 `engineer` Describe the check control, the counts, and the offer in
  `docs/fast-tracks/style/2026-fast-track-style.md`, as parts of the page and in "Before it is called done", and the green
  there and in `docs/design/README.md` "Color": `#1E7B34`, for "read" only, always with its white ring and check. Correct
  "Text pairs" there only if it is no longer true. Needs T007. Meets: FR-025. **Check**: both name the same value as
  `tokens.css`, and the style says that a section's name and a fast track's `id` never change
- [ ] T011 `minion` **Waits for the owner's word to push.** Push the branch and open the pull request. The description gives the
  marker of plan.md "Delivery" in words, its reason, and that it is high-risk because it changes the sign-in code. Put the skip
  marker nowhere. Needs T009, T010. **Check**: `gate` passes
- [ ] T012 `senior-engineer` Review once, only `auth.ts`, `store.ts`, `context.tsx`, `fast-tracks.tsx`, and changed tests
  (VII.8). Then merge and release to dev with the `merge-and-release` skill. The date on the privacy page must be the day of the
  release. Needs T011. **Check**: the plan shows no unexpected change, and the smoke test passes

## Second pull request: Irenaeus

### Phase 5: All four stories in Irenaeus

**Independent test**: read all but one section of Book III and all but one stop, check off the last ones, leave, and return.

- [ ] T013 [US1] [US2] `engineer` Start a branch from `main`, and go through the other rows of plan.md "Re-check after 019". If
  something would change a decision, stop and report it. In `F/irenaeus/`, add what T006 added to the Didache, with both
  counts, and `addressOf` for the names (D8, D12). Needs T012. Meets: FR-001 to FR-007, FR-013, FR-019, FR-020, SC-001, SC-002.
  **Check**: `progress.test.ts`: the 173 names written out as text, so 189 in all. `irenaeus.test.tsx`:
  - each of the 173 can be checked and undone from its own control; each of the nine stops shows it in the picture, and a
    chapter without a stop changes no stop
  - beside the control: the stops at a stop, the book's sections elsewhere, nothing in **Read it all**
  - Story 2, scenarios 1 to 4, word for word; the last stop completes, and undoing one ends that
  - no control while a book loads or after it failed, but the marks and counts show
  - no check adds a step or changes the address; **Read it all** in all five books marks nothing
- [ ] T014 [US3] [US4] `engineer` In `F/irenaeus/`, add what T007 added to the Didache. Needs T013. Meets: FR-008 to FR-010,
  FR-012, FR-017. **Check**: `irenaeus.test.tsx`: each row of the contract's table; Story 3, scenarios 2 to 4; the offer for a
  preface, and after a subtitle that ends in a question mark; it adds one step, and is gone at the address of a chapter
  or book; an address wins over what was remembered; with blocked storage a chapter of each book opens
- [ ] T015 `engineer` Extend `tests/browser/irenaeus.spec.ts` with the cases of T009 that differ here: a reload with marks in
  the row, the grid, and the phone's list; continue by the offer; the bar and the heading on the screen for the read
  chapters I.7 and IV.7, at 1240 by 860 and 390 by 800 px; 320 px with a stop's entry read and both links of spec 019 showing;
  accessibility with marks, and in **Read it all**; no request that holds progress. Add the sizes to `verification.md`. Needs
  T014. Meets: FR-016, FR-021 to FR-023, VIII.3, SC-007, SC-009, SC-010. **Check**: it passes, spec 019's own tests are
  unchanged, and the web app grew by at most 8 KB compressed for both pull requests together
- [ ] T016 `minion` **Waits for the owner's word to push.** Push and open the pull request. The description says that it takes no
  marker, with the reason in plan.md "Delivery", and that it is not high-risk. Needs T015. **Check**: `gate` passes
- [ ] T017 `senior-engineer` Merge without a review, unless the description names a loosened test, and release to dev in full
  with the `merge-and-release` skill. Needs T016. **Check**: the plan shows no unexpected change, and the full release passes

### Phase 6: Accept

- [ ] T018 `product-expert` Check the finished work once against spec.md, and record it in `verification.md`. Needs T017
- [ ] T019 **OWNER** On dev, on a computer and a real phone: check off a few chapters in both fast tracks, sign out, and come
  back the next day. Look at the marks in both pictures. Needs T017. Blocks nothing on dev
- [ ] T020 **OWNER** When you want it: release that version to production, with spec 019, as in
  [docs/production.md](../../production.md#releasing). Needs T018

## Order

T001 to T020, one after another, except: T008 can be done any time after T001; T010 beside T009; T018 and T019 in either
order. The tasks of a phase change the same files, so nothing else is worth doing side by side. The smallest part that
can be shown is T001 to T006, but nothing is released without T007 and T008. No infrastructure or alarm task is needed (plan.md
"Infra changes" and "Observability"); the cost check is in T009 and T015.

**Blocked**: T001, and so all of it, until spec 019 is merged. T011 and T016 wait for the owner's word to push, and T020 for
their release. No decision is open.
