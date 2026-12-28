# Implementation Plan: The Irenaeus Fast Track

**Branch**: `017-irenaeus` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

## Summary

One new folder, `irenaeus/`, and one entry at the start of the list of fast tracks. The page is rebuilt from the
owner's mockup in React, on the pattern of [spec 016](../016-fast-tracks/plan.md). What is new is size: the five books
are separate files, fetched one at a time. No role, ability, route, navigation link, AWS resource, or library changes,
and the Content Security Policy stays as it is.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19 | **Dependencies**: existing only (TanStack Query, Vite)

**Storage**: none in AWS; one word in the browser's `localStorage`

**Testing**: Vitest (`apps/web/tests`); Playwright without AWS (`tests/browser`) and on dev (`tests/e2e`)

**Constraints**: the present Content Security Policy; no `style=` or `<style>`; nothing private in the repository; no
sideways scrolling at 320 px; no change to the Didache's files

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0. See [Cost impact](#cost-impact) |
| II, III, IV | Pass: no infrastructure, new technology, table, or index. No ADR is needed |
| V, VI | Pass: no write and no protected route. VI.5: as the spec concludes in "Access" |
| VII | Pass: tests are below. Not high-risk by VII.8 (no permission check, workflow, or stored data changes, and no test is removed or loosened), so `gate` is enough |
| VIII, IX | Pass: the slice needs no API, data, or infrastructure work. IX.6: dev only when planned; the owner approved production on 2026-12-28 |

Re-checked after design: same result.

## Delivery

One pull request, which includes these documents. **No merge marker**: it is large, and only the full release proves the
new files on dev. The base is spec 016's pull request 1, already on `main`.

## Decisions

There is no separate research document or quickstart: these are the choices, and the checks by hand are in
[Test strategy](#test-strategy).

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | Each book is a JSON file, `irenaeus/books/book-1.json` to `book-5.json`. The page imports only its address (`?url`, as the PDF viewer does) and reads it with `fetch` | A browser may remember a failed `import()`, so **Try again** would not ask again (FR-011). `fetch` does ask again. The present `connect-src 'self'` allows it. Not chosen: a code chunk for each book |
| D2 | TanStack Query keeps the books: one query for each, `staleTime` and `gcTime` infinite, `retry: false`, `networkMode: 'always'`. Search turns on all five | Gives no second fetch, "what was chosen last is shown", and **Try again** for only what is missing (FR-010). It is the way the page's own code is fetched today |
| D3 | An answer counts as a failure unless it is OK, is JSON, and holds the book asked for. **Try again** uses `cache: 'reload'` | A wrong or remembered answer must not pass as a book |
| D4 | Each file is one line, `JSON.stringify` of the mockup's book with leftover web markup removed ([clean-markup.mjs](clean-markup.mjs), owner, 2026-12-27). The folder is added to `.prettierignore` | Formatting would make the files much larger, and Vite copies them as they are |
| D5 | The search text is used 200 ms after the last key, as in the mockup | Marking a whole book at each key would be slow |
| D6 | No code is shared with `didache/` | About 150 lines are alike (word matching, the note box, Bible addresses), but the rules differ: shortest search, notes by book and not chapter, books that load. Sharing would change the Didache's files, which FR-014 forbids. Worth another look at a third fast track |

## Access patterns

In [spec.md](spec.md#access-patterns), AP-1 to AP-4. None reaches a table. AP-1 is today's `GET /api/me`.

## Data model (keys, GSIs)

No key, item, or index. The content's shapes, counts, checksums, and stops are in [data-model.md](data-model.md).

## API contract

None: no route or field changes. What the page does is in [contracts/page.md](contracts/page.md).

## Infra changes (OpenTofu modules touched)

None. The site already publishes `.json` files under `assets/` with the right type and a lasting cache, and CloudFront
already compresses them. The dev plan should show no change to a resource beyond what every release shows. Anything else
stops the release.

No function changes, so no memory or timeout does (IX.4).

## IAM changes

None.

## Observability

No new log, metric, or alarm. The landing alarm watches the delivery of the site, and today's alarms watch
`GET /api/me` (V.4). If a book cannot be fetched, the reader is told, and no alarm sees it, as with page code today.

## Cost impact

Measured from the mockup's data on 2026-12-27, in the exact form of D4. "Sent" is gzip; Brotli is about 4% less.

| File | On disk | Sent |
|------|---------|------|
| Book I | 267 KB | 91 KB |
| Book II | 330 KB | 108 KB |
| Book III | 285 KB | 95 KB |
| Book IV | 388 KB | 128 KB |
| Book V | 247 KB | 81 KB |
| **All five** | **1,518 KB** | **504 KB** |
| Page code, style, and study data | Under 60 KB, estimated | Under 20 KB, estimated |

| When | Sent |
|------|------|
| Not opened (home page, list) | 0 |
| Opened, first stop | About 110 KB: the page and Book I |
| Everything read, or one search | About 525 KB, once; the browser then keeps the files |

| Dimension | Idle | Light load (50 people, 10 full visits each a month) |
|-----------|------|------------|
| CloudFront transfer, under 0.3 GB even if nothing is kept, and requests | 0 | 0: inside the allowance recorded in [spec 001's plan](../001-walking-skeleton/plan.md) |
| S3 storage, 1.5 MB more for each release that changes a book | Under USD 0.01 | Under USD 0.01 |
| API, Lambda, DynamoDB | 0 | 0 |
| **Total added** | **About USD 0** | **About USD 0** |

This is the "almost nothing" that the owner expects, and agrees with the spec. Prices were not looked up again, because
the amounts are far below any allowance or cent. T011 records the sizes as built.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Many readers at once | Static files from CloudFront. No function or table beyond `GET /api/me`, so concurrency, throttling, and cold starts are as today |
| A book cannot be fetched | The message and **Try again**. "Start here", the scene, the topic, and other books stay |
| Some books fail in a search | No partial results. **Try again** asks only for those missing |
| A release while the page is open | Published files stay, so books still load. If one does not, the message says to load the page again |
| The page's own code cannot be fetched | Today's message |
| `localStorage` refuses | The Bible choice lasts until the page is closed |
| A whole book is about 55,000 words on a slow phone | Shown one book at a time, and D5. Checked by hand on a phone |

## Test strategy

- **The text is whole** (web): every row of [data-model.md](data-model.md#checks), with a checksum for each book and the
  study data, so that any changed word fails; every key phrase in its passage; a note for every marker; nothing private
  in the folder.
- **Web**: the page with a stand-in for `fetch`: which books are asked for and when, a failure and **Try again**, moves
  and focus, all notes, search and its limits, Bible links for both sites, headings.
- **The list** (web): both fast tracks, Irenaeus first; the banner features it with **All fast tracks**; a person
  without access is refused at the address and nothing is loaded.
- **Browser, without AWS**, under the real security headers, failing on any violation: the visit of SC-006, the network
  (FR-009, FR-010), a book that fails once (SC-005), 320 px, labels that do not overlap, and accessibility.
- **On dev**, in the release: the member journey opens Irenaeus from the banner and reads a second book.
- **By hand on dev** (owner): as a guest and as a student, from the banner, walk the nine stops, read the five books, and
  search (SC-001); on a phone, scroll the picture and open Book IV in **Read it all**; open one link at each Bible site;
  briefly in Firefox or Safari; open the Didache once.

The Didache's own tests do not change (SC-009).

## Rollback

Revert the commit and release. The banner features the Didache again. No stored data changes, and the Bible choice left
in a browser is harmless.

## Project Structure

```text
apps/web/src/features/fast-tracks/
├── list.ts                    # one new entry, first
└── irenaeus/
    ├── irenaeus-page.tsx      # default export: state, moves, focus
    ├── intro.tsx              # "Start here"
    ├── peaks.tsx              # the scene and its nine stops
    ├── chapter.tsx, topic.tsx, notes.tsx, search-box.tsx, bible-link.tsx, about.tsx
    ├── books.ts               # types, addresses, and loading (D1 to D3)
    ├── search.ts, passage.ts, bible.ts    # plain functions
    ├── study.ts               # "Start here", 15 topics, 9 stops, 5 parts
    ├── irenaeus.css
    └── books/book-1.json … book-5.json
apps/web/tests/                # irenaeus-text, irenaeus-logic, irenaeus; fast-tracks gains cases
tests/browser/                 # irenaeus.spec.ts; fast-tracks.spec.ts and server.ts gain a line each
tests/e2e/member.spec.ts       # one step
.prettierignore                # the books
```

**Structure Decision**: as spec 016: a folder of its own, which nothing but the list imports from.

## Complexity Tracking

No violations to justify.
