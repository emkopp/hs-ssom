# Verification: Keep the Reader's Place in the Irenaeus Fast Track

Built, released to dev, and [accepted](#acceptance-t011-2026-12-28) on 2026-12-28. The owner's try on a real phone (T012)
is open.

## What was checked

| Check | Result |
|-------|--------|
| Re-check of plan.md against the merged fixes (T001) | Every row holds; no decision changed |
| Present Irenaeus web tests before any change | 98 passed |
| Irenaeus web tests after | 167 passed |
| Irenaeus browser tests, without AWS | 49 passed |

The check of T001 says that the branch holds only this spec's documents beyond `main`. It did not: it was started from
the branch of spec 020, which also holds the move of the specs into `docs/specs/`.

## One thing the plan did not have

A whole book's address is opened before its book has arrived, and the page is then too short to put the preface's heading
at the top. The page puts it there when the book arrives, unless the reader has scrolled since. It does the same after a
dark book button in **Read it all**.

## Size of the page's files (FR-004 and VIII.3 cost check)

| File | Before | After | Compressed before | Compressed after |
|------|--------|-------|-------------------|------------------|
| Script | 40.53 kB | 42.58 kB | 15.88 kB | 16.71 kB |
| Style | 11.95 kB | 12.07 kB | 2.84 kB | 2.87 kB |

Under 3 KB compressed in all. No AWS resource, log, or alarm changed. No library was added.

## Replaced tests (for the review of T010)

| Test | What it said | What it says now |
|------|--------------|------------------|
| `irenaeus.test.tsx`, "reads one book at a time, and returns to the stop" | **Read it all** marks no book; the round `Book V` button; leaving returns to stop 2; **Read it all** then opens the last book chosen | The book being read is marked; the dark button; leaving at once returns to stop 2; leaving after another book opens its first stop |
| `irenaeus.test.tsx`, "has a button for every edition note and Bible note", and "opens the note on the heading of II.2" | Press the round `Book` buttons | Press the dark ones |
| `irenaeus.spec.ts`, "each of the five books can be read to its end", and "a note marker takes a tap of 44 px" | Press the round `Book` buttons | Press the dark ones |

Only setup changed, not what is asserted: the router is put around the page in `irenaeus.test.tsx` and
`irenaeus-layout.test.tsx`, and the count of source files in `irenaeus-text.test.ts` went from 24 to 25.

## Acceptance (T011), 2026-12-28

**Accepted for dev**, with the notes below. The owner's try on a real phone (T012) is still open.

Evidence: [pull request 110](https://github.com/emkopp/hs-ssom/pull/110), whose `gate` passed, merged as `ee0d2a6`; and
the [release to dev](https://github.com/emkopp/hs-ssom/actions/runs/52383279139), whose plan said "No changes" to the
infrastructure and whose smoke test passed. The one review under VII.8 found no problems. No test was run again for this
check: each criterion was matched to a test that the gate runs, or, where the table says "read", to the merged code.

"Logic" and "page" are `irenaeus-logic.test.ts` and `irenaeus.test.tsx` in `apps/web/tests/`; "browser" is
`tests/browser/irenaeus.spec.ts`.

| Requirement | Proof |
|-------------|-------|
| FR-001: the address names what is read | Logic, "has 178 different names"; page, "opens every chapter of Book" (1 to 5) and "opens Book … whole from its address"; browser, "loading again, Back, and Forward" and "an address opens with the bar and heading on screen" |
| FR-002: one step for each change, and none for anything else | Page, "adds one step for each change" and "adds no step for anything else"; the tests of both links; browser, the length of the history in "loading again, Back, and Forward" |
| FR-003: the plain address as before | Browser, "a guest comes from the banner". The links that lead to it are unchanged (read) |
| FR-004: only the book and chapter; nothing recorded | Logic, the 178 names. The place stands after the `#`, which a browser does not send, and nothing in the change stores or sends it (read) |
| FR-005: an address that names nothing | Logic, "finds nothing in"; page, "opens the plain page and address"; browser, "one that names nothing is the plain one" |
| FR-006: one book loaded | Page, for all 173 chapters; browser, "an address fetches its own book only" |
| FR-007: the link to the picture | Page, "the link to the picture", at all nine stops and at seven chapters without one; browser, at stops 1, 5, and 9 in both sizes. The quieter look is read in the style file |
| FR-008: **Read it all** | Page, "reading a whole book"; browser, "an address of a whole book opens at its preface" |
| FR-009: "Back to the results" | Page, all four tests of it; browser, the 45th result at both sizes |
| FR-010: usable by all, 320 px, bar and heading on the screen | Browser, "both links work by keyboard alone", "at 320 px nothing scrolls sideways", and the address tests at 1240 by 860 and 390 by 800 px |
| FR-011: the rest unchanged | No file of the text, topics, subtitles, routes, or signing in is in the merge. **The Didache did change**: see below |
| FR-012: the rule for every fast track | Read: the line is in the style, word for word as in [contracts/page.md](contracts/page.md#the-line-in-the-fast-track-style) |

| Outcome | Result |
|---------|--------|
| SC-001: 173 of 173, and 5 of 5 | Met in the page tests, by heading. A real browser opened a sample |
| SC-002: five ways, loading again, Back and Forward | Met in the gate's browser, at the computer size. At the phone size, loading again and Back are tested at three chapters |
| SC-003: next stop in 2 choices | Met: the link leads to the marked stop from every stop, and a stop opens in one choice. No test walks all nine in a row |
| SC-004: 5 of 5 books, one row of buttons | Met |
| SC-005: 1 choice back to the result | Met |
| SC-006: 1 book of 5 | Met |
| SC-007: keyboard only; 320 px; accessibility check finds 0 problems | 320 px: met. Keyboard: both new links, a stop, the chapter bar, and On are tested; the book buttons, **Read it all**, and the results are ordinary buttons (read). Accessibility: 0 **serious or critical** problems, with both links showing at 320 px, and in **Read it all**. The check, as for the whole site, does not report lesser ones |
| SC-008: the Didache's tests and spec 017's checks | Met. The Didache's existing tests are unchanged, and new ones were added. The word-for-word checks are unchanged; only the count of source files went up by one |

**Two changes that the owner approved**

- The same pull request fixed two faults on the Didache page: sideways scrolling with large text, and a heading over an
  empty list in chapter 5. FR-011 says that the Didache does not change. The owner asked for both with this work.
- "Back to the results" stands after the heading's caption, not directly after the heading, and **Read it all** has more
  space above it. FR-009 is still met.

**Not proved**

- Nobody has recorded trying the four stories on dev. The signed-in tests on dev were skipped by the fast marker, and
  run in the next full release.
- A real phone: its own Back, and returning after the phone closed the page in the background. That is T012.
- Any browser other than Chromium, and a real screen reader.
- After opening an address, that the topic shows, and on a phone that the box shows the chapter and its subtitle. Both
  follow the chapter being read, as for a chosen chapter (read), but no test says so for an address.

**Before production**: the owner approved production on 2026-12-28
([spec.md](spec.md#before-the-next-production-release)). This release was a fast one, so it did not keep a tested bundle.
Production needs a version with a full dev release first ([production guide](../../production.md)).
