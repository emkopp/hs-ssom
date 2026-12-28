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
