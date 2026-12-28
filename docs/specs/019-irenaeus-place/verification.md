# Verification: Keep the Reader's Place in the Irenaeus Fast Track

Built on 2026-12-28 (T001 to T008). Not pushed, released, or accepted.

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
