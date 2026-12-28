# Implementation Plan: Chapter Navigation in the Irenaeus Fast Track

**Branch**: `018-irenaeus-chapters` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md), approved by the owner on
2026-12-28

## Summary

The page now remembers a stop, and a chapter without a stop is an exception. This turns that round: the page remembers
the **chapter being read**, and the stop, the topic, the pressed book button, Back, and On all follow from it. On top of
that comes one new component, the chapter bar, and one new data file, the 173 approved subtitles. All of it is web code
in the `irenaeus/` folder. No API, table, AWS resource, library, role, or address changes.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19 | **Dependencies**: existing only

**Storage**: none

**Testing**: Vitest (`apps/web/tests`); Playwright without AWS (`tests/browser`)

**Constraints**: the present Content Security Policy, so no `style=` or `<style>`; no sideways scrolling at 320 px; no
change to the Didache's files, the books, or the words in `STUDY`, whose checksums stay as they are

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0. See [Cost impact](#cost-impact) |
| II, III, IV | Pass: no infrastructure, new technology, table, or index. No design or ADR is needed |
| V, VI | Pass: no write, and no protected route changes |
| VII | Pass: tests are below. **High-risk in one narrow way** (VII.8): existing tests that state the old Back, On, "Back to stop 5", and "Go stop by stop" are replaced. One review, of those changes only |
| VIII, IX | Pass: the slice needs no API, data, or infrastructure work. IX.6: dev only when planned; the owner approved production on 2026-12-28 |

Re-checked after design: same result.

## Delivery

One pull request, with these documents and the two changed files in `docs/fast-tracks/style/`. The parts cannot be used
apart: a chapter bar without the new Back and On would contradict them.

**Marker: `[fast ci]`**. The pull request's browser tests prove all of it under the real security headers, and no new kind
of file is published. The present step for Irenaeus in `tests/e2e/member.spec.ts` stays true and does not change.

## Decisions

There is no separate research document, data model, or quickstart: they would hold only what is here.

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | The page keeps one `place`, `{ b, c }`, in place of `current` and `alone`. Stop, topic, neighbors, and pressed book button are worked out from it | One source, so the picture, book buttons, and bar cannot disagree (FR-006, FR-008). Not chosen: a third state beside the two |
| D2 | Subtitles are a list for each book in `subtitles.ts`, at the chapter's own number (0 is the preface). They come with the page's script | They must show before a book has loaded, and load none (FR-014). Not chosen: adding them to the book files, which would change checksummed text |
| D3 | A test reads the bold column of [subtitles.md](subtitles.md) and compares all 173 | It proves "word for word" against what the owner approved (FR-010). `architecture-steps.test.ts` reads a document the same way. A later change must be made in both |
| D4 | The six topics without a stop get a list of their own in `study.ts`, **outside** `STUDY` and `STOPS` | `STUDY` has a checksum, and `STOPS` draws the picture. Neither may change (FR-009, FR-011) |
| D5 | The style file alone chooses between the row of six and the phone's box, at 64em. Both are in the page and the other is `display: none`; the full list is one element for both | No measuring in code, no flash, and larger text gets the box by itself. 64em (1,024 px) is where an entry becomes too narrow for its number and "Stop 1" on one line. The page's other layout change stays at 50em |
| D6 | The row's position and the open list belong to the `place` object they were made for. A new `place`, even the same chapter again, puts the row back around the chapter and closes the list | Covers a book chosen while the list is open, and FR-003's "the six MUST include it", without extra code for each way in |
| D7 | On a move to a chapter, the page scrolls so that the bar is at the top. If the first line of the chapter's heading is then not on the screen, it scrolls to the heading instead | FR-005. The bar is above the search row, so today's scroll to the heading would hide it. The second rule is for search results still showing between them, very large text, and small windows |
| D8 | An arrow that leads nowhere has `aria-disabled="true"` and does nothing. It is not `disabled` | A `disabled` button drops the keyboard's place as it turns off, which FR-016 forbids |
| D9 | The chapter and its topic share one layout element, with the topic left out where there is none | The chapter's heading stays the same element, as today |

## Access patterns

In [spec.md](spec.md#access-patterns), AP-1 and AP-2. Neither reaches a table.

## Data model (keys, GSIs)

No key, item, or index. In the web code:

| Name | File | Shape | Rule |
|------|------|-------|------|
| `SUBTITLES` | `subtitles.ts` | Five lists of text, Book I first | 32, 36, 26, 42, 37 long; equal to subtitles.md; no two alike within a book |
| `Place` | `places.ts` | `{ b: number; c: number }` | `c` is 0 for the preface |
| `ASIDES` | `study.ts` | `{ topic, at: [b, c] }`, six | polycarp III.3, four III.11, eve-mary III.22, spirit III.24, adam IV.39, tree V.16. With `STOPS`, each of the 15 topics once, in 15 different chapters |

Plain functions in `places.ts`: the stop at a place, the topic at a place, the place before and after (or none), a
place's name, the words of Back and On, and where the row of six starts.

## API contract

None: no route or field changes. What the page does is in [contracts/page.md](contracts/page.md).

## Infra changes (OpenTofu modules touched)

None. The dev plan should show no change to a resource beyond what every release shows. No function changes, so no
memory or timeout does (IX.4).

## IAM changes

None.

## Observability

No new log, metric, or alarm. The landing alarm watches the delivery of the site, and today's alarms watch
`GET /api/me` (V.4), as for spec 017.

## Cost impact

| Dimension | Idle | Light load (50 people, 10 full visits each a month) |
|-----------|------|------------|
| CloudFront transfer and requests | 0 | 0: about 5 KB more, before compression, for each new download of the page's script. [Spec 017's plan](../017-irenaeus/plan.md#cost-impact) already counts all five books in every visit, so opening more of them adds nothing to it |
| S3, API, Lambda, DynamoDB | 0 | 0 |
| **Total added** | **About USD 0** | **About USD 0** |

This agrees with the spec. Prices were not looked up again, because the amounts are far below any allowance or cent.
T006 records the size as built.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Many readers at once | Static files from CloudFront, as today. No function or table, so concurrency, throttling, and cold starts do not apply |
| A book is loading or could not be loaded | The bar, its subtitles, Back, and On still work. The chapter shows spec 017's message and **Try again** |
| Several chapters chosen quickly | The last one shows, as today: a book that arrives late changes nothing else |
| Search results showing when a chapter is chosen | The heading comes into view, and the bar may be above the screen (D7) |

## Test strategy

- **Data** (web): the 173 subtitles against subtitles.md; the 15 topics in 15 chapters, each of the six beside a chapter
  that holds one of its key phrases; every checksum and count of spec 017 unchanged.
- **Plain functions** (web): Back and On over all 173 places in order and in reverse, with their words at each kind of
  border; the row at the start, middle, and end of a book.
- **Page** (web): everything in [contracts/page.md](contracts/page.md) that needs no real layout.
- **Browser, without AWS**, under the real security headers: both sizes of FR-005, touch, keyboard, 320 px, no cut-off
  subtitle in any book, which books are fetched, and accessibility with the list closed and open.
- **Existing tests**: only those that state what the spec ends are replaced, each by one at least as strict. The
  Didache's do not change (SC-008).
- **By hand on dev** (owner): the look, on a computer and a phone.

## Rollback

Revert the commit and release. Nothing is stored, in AWS or in the browser.

## Project Structure

```text
apps/web/src/features/fast-tracks/irenaeus/
├── subtitles.ts        # new: the 173 subtitles
├── places.ts           # new: plain functions over places
├── chapter-bar.tsx     # new: the row, the box, and the list
├── irenaeus-page.tsx   # place, moves, scrolling, Back and On
├── study.ts            # ASIDES
├── search-box.tsx      # "Go chapter by chapter"
├── about.tsx           # one sentence
└── irenaeus.css
apps/web/tests/         # irenaeus-text, irenaeus-logic, irenaeus
tests/browser/irenaeus.spec.ts
docs/fast-tracks/style/ # the chapter bar convention, already written on this branch
```

**Structure Decision**: inside the fast track's own folder, as spec 017. The convention is for every fast track, but the
code is not shared yet: the Didache is out of scope, and one user is too few to know what should be common.

## Complexity Tracking

No violations to justify.
