# Verification: Chapter Navigation in the Irenaeus Fast Track

## Size of the page's files (T006, VIII.3), 2026-12-28

From `npm run build`; compressed with `gzip -9`. "Before" is [spec 017's record](../017-irenaeus/verification.md).

| File | On disk before | On disk now | Compressed before | Compressed now |
|------|----------------|-------------|-------------------|----------------|
| The page's script, with the study data and subtitles | 32 KB | 40 KB | 12 KB | 15 KB |
| The page's style | 9 KB | 12 KB | 2 KB | 3 KB |
| All five books | 1,506 KB | 1,506 KB | 500 KB | 500 KB |

The page's own files are 18 KB compressed, under the 20 KB that spec 017 planned. They grew by about 4 KB, against the
about 5 KB before compression that [plan.md](plan.md#cost-impact) expected for the script: the subtitles, the chapter
bar, and its styles. The cost stays about USD 0 a month added.

No AWS resource, log, metric, or alarm changed, and nothing under `infra/`, `.github/`, or the Didache did.

## Tests replaced (for the review under VII.8)

Only tests that stated what this spec ends.

| File | Was | Now |
|------|-----|-----|
| `apps/web/tests/irenaeus.test.tsx`, "asks for Book I only" | No Back button at I.8 | "Back to chapter 7" and "On to chapter 9" at I.8 |
| the same, "goes Back, On, and to the first stop of a book" | Back and On from stop to stop | Three tests: chapter by chapter; across books and at both ends of the work; the five book buttons and a topic without a stop |
| the same, "reads one book at a time" | "Go stop by stop" | "Go chapter by chapter" |
| the same, "leads a result to its stop, or to its chapter alone and back" | "Back to stop 5" | A result marks its chapter and book and no stop, that button is gone, and Back goes to the chapter before, also after **Read it all** |
| `apps/web/tests/irenaeus-text.test.ts`, "names no file" | 20 source files | 23 |
| `tests/browser/irenaeus.spec.ts`, "a guest comes from the banner" | "Back to 8" from stop 9 | "Back to chapter 35" from V.36 |
| the same, "a search across the books" | "Back to stop" | The bar shows III.3, and "Back to chapter 2" |

## Checks on the owner's computer

| Command | Result |
|---------|--------|
| `npm run check` | Passed |
| `vitest run --project web irenaeus didache fast-tracks` | 188 passed |
| `playwright test --config playwright.browser.config.ts irenaeus` | 21 passed |

The full test suites and the other browser tests are left to the pull request's `gate` check. The look was checked once
on screenshots at 1240 by 860 and 390 by 800 pixels, with the list closed and open.

## Acceptance (T009), 2026-12-28

**Accepted for dev**, with the notes below. The owner's own look on dev (T010) is still open.

Evidence: [pull request 104](https://github.com/emkopp/hs-ssom/pull/104), whose `gate` passed, merged as `8a54bb8`; and the
[release to dev](https://github.com/emkopp/hs-ssom/actions/runs/52348926899), whose plan said "No changes" to the
infrastructure and whose smoke test passed. No test was run again for this check: each criterion was matched to a test
that the gate runs, or, where the table says "read", to the merged code.

"Logic", "text", and "page" are `irenaeus-logic.test.ts`, `irenaeus-text.test.ts`, and `irenaeus.test.tsx` in
`apps/web/tests/`; "browser" is `tests/browser/irenaeus.spec.ts`.

| Requirement | Proof |
|-------------|-------|
| FR-001, FR-002: all 173 entries, with number, subtitle, and stop; the present one marked | Text, "are one for each chapter and preface"; page, "lists every entry of every book" and "stands between the book buttons and the search" |
| FR-003: six at a time, arrows, the whole list | Page, "moves the row by six"; logic, "start the row"; browser, "a wide screen has the row of six" |
| FR-004: the box on a phone | Browser, the same test, and "by touch" at 390 and 320 px |
| FR-005: book buttons unchanged; bar and heading both on the screen | Page, "opens a book at its first stop"; browser, "the bar and the heading are both on the screen" at both sizes. The buttons' names, subtitles, and styles are unchanged (read) |
| FR-006: the bar follows the reader | Page: book button, entry, stop, Back, On, and "leads a result to its passage" |
| FR-007: Back and On, also between books and at both ends | Logic, "go On through all 173 once" and "name where Back and On lead"; page, "crosses from book to book" |
| FR-008: nine stops; one marked only while its chapter is read | Page, "goes On and Back" and "asks for Book I only"; text, "has nine stops in order" |
| FR-009: the six topics, each beside its one chapter | Text, "the topics without a stop"; logic, 15 places with a topic and no more; page, "Four Gospels" beside III.11 |
| FR-010: approved subtitles word for word | Text, "are the 173 approved ones, word for word" |
| FR-011: edition's headings and text unchanged | Text, the checksums and counts of spec 017; page, "under the full heading" |
| FR-012: the sentence in "About this text" | Read: it is there, word for word. No test covers it |
| FR-013: the rest as spec 017 has it | The tests of spec 017, with only the changes listed under "Tests replaced" |
| FR-014: looking loads no book; opening loads its own, once | Browser, "looking through the chapters fetches no book" |
| FR-015: the Didache unchanged | No file of the Didache or its tests is in the merge |
| FR-016: keyboard, touch, screen reader | Browser, "works by keyboard alone" and "by touch"; page, the focus tests and Escape |
| FR-017: 320 px, nothing cut off | Browser, "by touch at 320 px", in all five lists. The box itself is not measured; its styles wrap the words and cut nothing (read) |

| Outcome | Result |
|---------|--------|
| SC-001: any chapter in at most 3 choices | Met in the gate's browser, by book, list, and entry in all five books. Not done on dev by a signed-in person: T010 |
| SC-002: 5 of 5 book buttons, all nine stops | Met. The tests choose seven stops; stops 7 and 8 use the same code and data (read) |
| SC-003: 173 subtitles, 173 headings | Met: FR-010 and FR-011 |
| SC-004: bar and heading on the screen, 5 of 5, both sizes | Met |
| SC-005: 1 book of 5 downloaded while looking | Met |
| SC-006: 320 px | Met |
| SC-007: keyboard only; accessibility check finds 0 problems | Keyboard: met. Accessibility: 0 **serious or critical** problems, with the list closed and open, on both layouts. The check, as for the whole site, does not report lesser ones |
| SC-008: spec 017's checks and the Didache's tests | Met |

**Not checked**: the signed-in tests on dev were skipped by the fast marker. They run in the next full release; their
Irenaeus step uses none of the words this spec changed (read). A real phone and a real screen reader were not used.

**Before production**: the item in [spec.md](spec.md#before-the-next-production-release) was settled by the
owner on 2026-12-28: production is approved.
