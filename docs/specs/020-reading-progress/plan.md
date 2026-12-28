# Implementation Plan: Reading Progress in the Fast Tracks

**Branch**: `020-reading-progress` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md), approved by the owner on
2026-12-28 | **Design**: [ADR 0030](../../adr/0030-reading-progress-in-the-browser.md), accepted on 2026-12-28

## Summary

The browser keeps one small entry for each chapter that a reader marks, and one for the last chapter of each fast track.
Shared code in `apps/web/src/features/fast-tracks/progress/` reads and writes them and draws the marks, counts, and offer.
`FastTrackRoute` opens the progress of the person signed in and hands it to the page. The work ships in two pull requests:
the shared code with the whole Didache, then Irenaeus. No API, table, AWS resource, library, or role changes.

**It is built after spec 019 is merged**: see [Re-check after 019](#re-check-after-019).

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19 | **Dependencies**: existing only (Zod 4.6.7, which the web app
already has)

**Storage**: the browser's `localStorage`, as ADR 0030 has it

**Testing**: Vitest (`apps/web/tests`); Playwright without AWS (`tests/browser`)

**Constraints**: the present Content Security Policy, so no `style=`, `<style>`, or `data:` picture; no sideways scrolling
at 320 px; no change to the texts, notes, topics, subtitles, or stops

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0. See [Cost impact](#cost-impact) |
| II, III, IV | Pass: no infrastructure, new technology, table, or index. The spec lists the access patterns, and ADR 0030 is accepted |
| V, VI | Pass: no write reaches the service. What is kept is checked with a schema when read, and is never trusted for access |
| VII | Pass: tests are below. The first pull request is **high-risk in one narrow way** (VII.8): it changes the sign-in code |
| VIII | Pass: the slice needs no API, data, or infrastructure work. The non-obvious decision is ADR 0030 |
| IX | Pass: the schema is not in `packages/shared` because it is not API data yet (IX.2, IX.3; ADR 0030, 12). IX.6: the spec includes production, which only the owner releases |

Re-checked after design: same result.

## Delivery

| | First | Second |
|---|---|---|
| Holds | The shared code, the account's ID, the whole Didache, the privacy page, both style guides, these documents | Irenaeus |
| Shows | All four stories in the Didache | All four stories in both |
| High-risk (VII.8) | **Yes**: `auth.ts`. One review, of the sign-in change and of keeping people and support views apart | No, as long as no existing test is loosened |
| Marker (VII.6) | `[fast ci]`: the change runs on dev, and the pull request's own checks cover its whole risk | **None**, so that the full release runs |
| Undo | Revert the second first, then this one. **Keep the new point on the privacy page**: what was kept stays in readers' browsers | Revert it alone. Irenaeus is then as spec 019 left it, and the Didache is untouched |

- **Why two**: the Didache has 16 chapters, no addresses, and no loading, so it proves the shared code on the simple page. One
  pull request would be large, and Irenaeus could not be taken back alone.
- **Why the privacy page is in the first**: that is the first version that keeps anything (FR-024). Its new point says "a fast
  track", which is true while only the Didache keeps progress.
- **Why no marker on the second**: the owner approved production, and [production takes only a version that dev has tested in
  full](../../production.md#releasing). The one full release then serves both.
- The owner is changing the markers on another branch. If that is merged by then, the first still takes the marker that skips
  only the repeated checks: `tokens.css` is not a UI-only file there. Whoever merges reads VII.6 as it is then.

## Decisions

ADR 0030 decides the format, names, merging, versions, and the boundary. These are what it leaves open. There is no separate
research document, data model, or quickstart: they would hold only what is here.

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | A **React context**, set by `FastTrackRoute` around `OnDemand` | `OnDemand` and `list.ts` stay as they are, and `OnDemand` also loads pages that are not fast tracks. Props would change the type of every page's `load` |
| D2 | `useProgress()` throws without a provider | A default would be the one shared memory that ADR 0030 (11) rules out. Tests of the pages put the provider around them |
| D3 | `Auth.accountId()` returns the `sub` of the user that the sign-in library holds | It is there from the moment of signing in, and is the person, not the one viewed. Not `/api/me`, and not reading the token apart |
| D4 | The provider is keyed by account and by support session (none, or its end time), and opens its store once | Starting, ending, or changing a support view gives a new store without a reload, also when it was started in another tab |
| D5 | Memory for a browser that keeps nothing is a `Map` by account and fast track. A support view's memory is held by the page alone | The checks then last until the page is loaded again, also over a visit to another page of the site. The memory of a support view cannot outlive it |
| D6 | With full storage, what was kept before still shows, and new checks go to memory | The spec says that it "stays". Hiding it would look like a loss |
| D7 | `last` is set where the reader's choice is handled, never in an effect that follows the chapter shown | What shows on arrival must not count (FR-008) |
| D8 | Irenaeus uses `addressOf` of spec 019 for its section names; the Didache uses the chapter number as text | ADR 0030 (2). A test holds all 189 written out, as text and not worked out |
| D9 | The new count is spoken by one hidden `aria-live="polite"` element without `role="status"` | The present tests expect the search count to be the Didache's only `status`, so this leaves them unchanged. One for each control would speak 16 times in **Read it all** |
| D10 | The marks in the picture are one group after all stops | [Contract](contracts/progress.md#the-look): the stops' own rules would recolor them |
| D11 | A read part, entry, stop, or heading only adds to what is there. Unread, everything is exactly as today | Every present test of the pages then stays as it is |
| D12 | Beside the control, a book that is all read says "26 of 26 read in Book III" | The approved wording has no other form for it |
| D13 | Leaving **Read it all** by its own button does not set the last chapter | The reader chose a way of reading there, not a chapter |
| D14 | `merge` and `completedAt` are written and tested, and nothing on the page uses them yet | SC-008 and ADR 0030 (12) ask for it: a mistake in the format shows now, while it can still be changed |

## Re-check after 019

019 was being built on 2026-12-28, and was read as its [contract](../019-irenaeus-place/contracts/page.md) and
[plan](../019-irenaeus-place/plan.md). T001 checks the first three before the first pull request, and T013 the rest before the
second:

| What | This plan expects |
|------|-------------------|
| These documents, ADR 0030, and the pictures | On `main`. If not, they come with the first pull request |
| The Didache's files | As on 2026-12-28. The owner also asked for two fixes there. If its chapters have got addresses, an address decides there too (FR-010), and the plan is corrected first |
| The merge markers in VII.6 | See [Delivery](#delivery) |
| `address.ts` | `addressOf({ b, c })` gives `III.11` and `III.preface`, for all 173 |
| How the page knows that its address is plain | One place to ask, for the offer |
| Where a chapter is chosen: `go`, `goStop`, `jump`, opening by address, and Back and Forward | Few enough places to add `goneTo` to each, apart from whole books |
| `chapter.tsx` | A slot after the heading. This work adds one after the text |
| The line under Back and On, and the ids of the stops | The control stands above Back and On. The marks need no id |
| The dark book buttons in **Read it all** | They show the counts there too. The round row is gone |
| The setup of the page's tests | Has the router around the page. This work adds the provider |

If one differs in a way that changes a decision, the engineer stops and the `senior-engineer` corrects this plan.

## Access patterns

In [spec.md](spec.md#access-patterns), AP-1 to AP-3. All are in the reader's browser. None reaches a table.

## Data model (keys, GSIs)

No table, item, or index. The browser's keys and values are in
[ADR 0030](../../adr/0030-reading-progress-in-the-browser.md#what-is-kept), and what the code makes of them in
[the contract](contracts/progress.md#the-shared-code).

## API contract

None: no route or field changes, and nothing is sent. The contract between the shared code and the pages is
[contracts/progress.md](contracts/progress.md).

## Infra changes (OpenTofu modules touched)

None. The new color is only in the web app: the sign-in pages have no use for it, and their test compares only the colors that
they use. The dev plan should show no change to a resource beyond what every release shows. No function changes, so no
memory or timeout does (IX.4).

## IAM changes

None.

## Observability

No new log, metric, or alarm, and none may record progress (FR-016). A reader's browser that keeps nothing is told to the
reader, not to the school. Today's alarms watch the delivery of the site and `GET /api/me` (V.4), as for spec 019.

## Cost impact

| Dimension | Idle | Light load (50 people, 10 full visits each a month) |
|-----------|------|------------|
| CloudFront transfer | 0 | Under 5 MB a month: at most 8 KB more, compressed, in each visit |
| CloudFront requests | 0 | About 1,000: one or two more small files in each visit |
| S3, API, Lambda, DynamoDB | 0 | 0 |
| **Total added** | **About USD 0** | **About USD 0** |

This agrees with the spec. Prices were not looked up again, because the amounts are far below any allowance or cent. T009 and
T015 record the size as built.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Many readers at once | Static files, as today. No function or table, so concurrency, throttling, and cold starts do not apply |
| Storage blocked, full, damaged, older, or newer | [Contract](contracts/progress.md#opening-and-writing). The page never fails, and says when nothing is kept |
| Many accounts in one browser | About 50 KB each, of about 5 MB. If it fills up, see "full" |
| Two tabs | One entry for each write, so neither removes the other's (ADR 0030, 9) |
| A clock set back | A new act is timed a millisecond after the one it replaces |
| The account has no ID | Cannot happen while signed in. If it did, the page works from memory |

## Test strategy

Each rule once, in the cheapest suite that can prove it.

| Suite | Proves |
|-------|--------|
| **Plain and store** (Vitest, `progress.test.ts`) | The names, written out; the kept form of version 1, written out, which every later version must still read; merging in either order and twice, with undos and equal times; completion and its time; a clock set back; two tabs, as two stores over one storage; blocked, full on opening, full later, damaged, older, and newer, each with what was kept left unchanged; two accounts |
| **Pages** (Vitest) | Every place shows the same after a check and an undo; the counts' words from none to all; what sets the last chapter and what does not; the offer; the three sentences; reading everything marks nothing |
| **Through the route** (Vitest, `fast-tracks.test.tsx`) | The account comes from the sign-in, and nobody sees another's; a support view that starts and ends without a reload, and touches no storage |
| **Browser, without AWS** | What the others cannot: the real security rules, a real reload, the keyboard's place, tap sizes, 320 px, the bar and heading on one screen, accessibility, and that nothing is sent |
| **By hand on dev** (owner) | The look, and coming back the next day on a real phone |

**Existing tests**: none is loosened or removed. The pages' tests get the provider in their setup, and the privacy page's test
gets the new date.

## Rollback

See the last row of [Delivery](#delivery). Nothing needs to be moved or cleaned up: entries stay in the browsers, unused, and
count again if the work returns. A later version with a new format can also be taken back, because this one leaves
newer entries alone.

## Project Structure

```text
apps/web/src/features/fast-tracks/
├── progress/                 # new: progress.ts, store.ts, context.tsx, pieces.tsx, progress.css
├── didache/                  # first: page, chapter, chapter-bar, road, intro, about, didache.css
├── irenaeus/                 # second: page, chapter, chapter-bar, peaks, intro, about, irenaeus.css
├── list.ts, README.md        # an id never changes; how a new fast track gets progress
apps/web/src/auth/auth.ts     # accountId()
apps/web/src/routes/          # fast-tracks.tsx (the provider), privacy.tsx
apps/web/src/styles/tokens.css
apps/web/tests/               # progress.test.ts (new); didache, irenaeus, fast-tracks, auth, privacy, tokens
tests/browser/                # didache.spec.ts, irenaeus.spec.ts
docs/fast-tracks/style/2026-fast-track-style.md, docs/design/README.md   # FR-025
docs/specs/006-amazon-sign-in/contracts/pages-and-text.md                # the privacy page's source text
```

**Structure Decision**: shared from the start, unlike the rest of the two fast tracks, because ADR 0030 makes one format for
all, and the marks must be the same everywhere.

## Complexity Tracking

No violations to justify.
