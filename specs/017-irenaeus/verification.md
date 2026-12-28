# Verification: The Irenaeus Fast Track

## Size of the new web files (T011, VIII.3), 2026-12-27

From `npm run build`; compressed with `gzip -9`.

| File | On disk | Compressed | Plan, compressed |
|------|---------|------------|------------------|
| Book I | 267 KB | 91 KB | 91 KB |
| Book II | 330 KB | 108 KB | 108 KB |
| Book III | 285 KB | 95 KB | 95 KB |
| Book IV | 388 KB | 128 KB | 128 KB |
| Book V | 247 KB | 81 KB | 81 KB |
| **All five** | **1,517 KB** | **503 KB** | **504 KB** |
| The page's script, with the study data | 32 KB | 12 KB | Under 20 KB |
| The page's style | 9 KB | 2 KB | (with the line above) |

All within the plan, so [plan.md](plan.md#cost-impact) stands: about USD 0 a month added. The books are fetched only as
the page needs them. No AWS resource, log, metric, or alarm changed, and nothing under `infra/` or `.github/` did.

## Checks on the owner's computer

| Command | Result |
|---------|--------|
| `npm run check` | Passed |
| `vitest run` (unit, web, contract) | 4,366 passed |
| `playwright test --config playwright.browser.config.ts` | 53 passed |

The member journey's new step (`tests/e2e`) runs on dev, in the release.

## One change from the plan

The short label of each stop ("The mosaic") is drawn beside the stop's button, not inside it. Inside, the browser
accessibility check failed: the button's name, "Stop 1: The king and the fox", as
[contracts/page.md](contracts/page.md#behavior) gives it, does not contain the visible label. A click or touch on the
label still opens the stop. A person who speaks commands may say a label and not be understood: naming the label in the
button's name too would fix that, and is the owner's to decide.
