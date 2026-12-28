# Implementation Plan: Keep the Reader's Place in the Irenaeus Fast Track

**Branch**: `019-irenaeus-place` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md), approved by the owner on
2026-12-28

## Summary

The page writes what is being read after the `#` of its address, such as `/fast-tracks/irenaeus#III.11`, and reads it on
opening and on the browser's Back and Forward. **Read it all** follows the dark book buttons, and two quiet links lead to
the picture and to the search results. All of it is web code in the `irenaeus/` folder, with one new file, and one line
in the fast track style. No API, table, AWS resource, library, role, or route changes.

**It is built after `irenaeus-ux-fixes` is merged**: see [Re-check after the rebase](#re-check-after-the-rebase).

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19 | **Dependencies**: existing only (TanStack Router 1.170.46)

**Storage**: none. The browser keeps the addresses in its own history

**Testing**: Vitest (`apps/web/tests`); Playwright without AWS (`tests/browser`)

**Constraints**: the present Content Security Policy, so no `style=` or `<style>`; no sideways scrolling at 320 px; no
change to the Didache's files, the books, `STUDY`, `STOPS`, the subtitles, or signing in

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0. See [Cost impact](#cost-impact) |
| II, III, IV | Pass: no infrastructure, new technology, table, or index. No architect's design is needed: it uses the router that the site has |
| V, VI | Pass: no write, and no protected route changes |
| VII | Pass: tests are below. **High-risk in one narrow way** (VII.8): existing tests that state the round row of book buttons and the old **Read it all** are replaced. One review, of those changes only |
| VIII, IX | Pass: the slice needs no API, data, or infrastructure work. The address decision is D1 here, and the rule for every fast track goes in the style. IX.6: dev only when planned; the owner approved production on 2026-12-28 |

Re-checked after design: same result.

## Delivery

One pull request, with these documents and the changed style file. The stories change the same few lines of the same page,
and **Read it all** must agree with the address, so splitting them would only repeat the work.

**Marker: `[fast ci]`**, by VII.6 as it is today: the change runs on dev, so it must be released, and the pull request's
own checks and browser tests cover its whole risk. The owner is changing the markers on another branch. Whoever merges
reads VII.6 as it is then, and picks the marker that **releases the web app to dev and may skip repeating the checks on
`main`**.

## Decisions

There is no separate research document, data model, or quickstart: they would hold only what is here.

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | The place is written after the `#`: `#III.11`, `#III.preface`, and `#III` for a whole book. Nothing else is a place, not even `#iii.11` | A browser never sends that part to a server or to another site, so the school cannot record what was read (FR-004). It needs no new route. The form is the one the page already cites by, so a passage could be added later. Not chosen: `?at=`, which is sent to the server, and which makes the router scroll to the top on Back; a path, which is also sent and needs a route |
| D2 | `address.ts` builds all 178 names once, and reads an address by looking it up among them | No pattern to get wrong: what is not in the list names nothing (FR-005) |
| D3 | The page uses `useRouter().history` (`push`, `replace`, `flush`, `subscribe`), and not `window.history` or `useNavigate` | The router numbers each step, and the editor's warning about unsaved text relies on those numbers. `useNavigate` would show the chapter a moment later, but focus must move at once |
| D4 | What is shown stays in the page's state, set at once on a choice, and the address is written beside it. A subscriber sets the state from the address on `BACK`, `FORWARD`, and `GO` only, and only when the path is still this page's | Today's behavior and tests of "at once" stay true, and the page does not answer its own writing |
| D5 | On the first choice from the plain address, the page first **replaces** the plain address with the name of what is shown (I.8), calls `history.flush()`, and then adds the step | One Back then shows I.8 at its start, and the next leaves the page. If the entry stayed plain, the router would scroll it to the top of the page on Back. Without `flush`, the router joins the two writes into one, and I.8 is lost |
| D6 | Choosing what is already open adds no step. From the plain address, it replaces the address with the name | The address then names what the reader went to |
| D7 | While the page is open, `window.history.scrollRestoration` is `manual`; on leaving it goes back to what it was | Otherwise the browser puts back its own old scroll position after the page has gone to the chapter |
| D8 | `place` stays the chapter last read, and `whole` is the book shown in **Read it all**. Leaving goes to `place` if it is in that book, else to the book's first stop. An address of a whole book, when opened, sets `place` to that book's first stop | It gives Story 3, scenario 3 without remembering anything more |
| D9 | The search itself moves from `search-box.tsx` up to the page, which passes the results down | The page has to know whether there are results. The box stays mounted, so **Show more** is kept |
| D10 | The two links are `<button type="button">` styled as quiet links | They do not lead to an address, and an `<a href="#…">` would add a step (FR-002) |

**What the next spec must know** (arriving at the chapter after signing in): the part after the `#` reaches no server, so
that work must keep it in the browser while the person signs in.

## Re-check after the rebase

`irenaeus-ux-fixes` was read on 2026-12-28 while still being built. Once it is merged, T001 compares these with `main`:

| What it changes | What this work expects |
|-----------------|------------------------|
| `showChapter` puts the book buttons, else the bar, else the heading at the top | Used as it is for every chapter shown, by address too. In **Read it all** it goes to the heading alone |
| `Chapter` has a `note` slot, and on narrow screens the topic stands there | The results link goes directly after the heading, before "The edition's heading" and the topic |
| `Peaks` slides the picture when the stop changes, and `media.ts` holds the width checks | The link to the picture does not slide it a second way: it only brings the stop into view if it is not (contract) |
| `irenaeus-text.test.ts` counts 24 source files | 25 with `address.ts` |
| New tests press the round `Book I` buttons in **Read it all** (note markers), and `irenaeus-layout.test.tsx` shows the page without a router | The first press the dark buttons instead; the second gets the router around it, as in T002 |
| Its text in `docs/specs/018-irenaeus-chapters/contracts/page.md` | Still agrees with [contracts/page.md](contracts/page.md) |

If one differs in a way that changes a decision above, the engineer stops and the `senior-engineer` corrects this plan.

## Access patterns

In [spec.md](spec.md#access-patterns), AP-1. It does not reach a table.

## Data model (keys, GSIs)

No key, item, or index. In the web code:

| Name | File | Shape | Rule |
|------|------|-------|------|
| `Shown` | `address.ts` | `{ b: number; c: number \| null }` | `c` is 0 for the preface, and `null` for the whole book |
| Address of a `Shown` | `address.ts` | text | 173 chapters and prefaces, and 5 books: 178, all different. Once released, they never change |

## API contract

None: no route or field changes. What the page does is in [contracts/page.md](contracts/page.md).

## Infra changes (OpenTofu modules touched)

None. The dev plan should show no change to a resource beyond what every release shows. No function changes, so no
memory or timeout does (IX.4).

## IAM changes

None.

## Observability

No new log, metric, or alarm, and none may record the place (FR-004). The landing alarm watches the delivery of the site,
and today's alarms watch `GET /api/me` (V.4), as for spec 017.

## Cost impact

| Dimension | Idle | Light load (50 people, 10 full visits each a month) |
|-----------|------|------------|
| CloudFront transfer and requests | 0 | 0: about 1 to 2 KB more in the page's script. Loading again may fetch one book, which [spec 017's plan](../017-irenaeus/plan.md#cost-impact) already covers by counting all five in every visit |
| S3, API, Lambda, DynamoDB | 0 | 0 |
| **Total added** | **About USD 0** | **About USD 0** |

This agrees with the spec. Prices were not looked up again, because the amounts are far below any allowance or cent.
T008 records the size as built.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Many readers at once | Static files from CloudFront, as today. No function or table, so concurrency, throttling, and cold starts do not apply |
| The book of the address is loading or fails | Spec 017's messages and **Try again** under the chapter's heading, which already has the focus |
| The page above the chapter grows after it was scrolled to (a font or the picture arrives late) | The browser tests load each address again, and check the heading once the fonts and the book are there |
| Back and Forward pressed quickly | The last one shows. A book that arrives late changes nothing else |
| An address that names nothing | The plain page. The address is replaced, with no step |

## Test strategy

- **Plain functions** (web): 178 addresses, all different, each read back to what it names; a few written out in full, so
  that a later change cannot break shared links unseen; what names nothing.
- **Page** (web), with the router's in-memory history: every address opens its heading; every way of moving adds one step,
  and what must add none does not; **Read it all**; both links.
- **Browser, without AWS**, under the real security headers: loading again, real Back and Forward, scroll positions, the
  number of steps, one book fetched, phone and wide sizes, 320 px, keyboard only, and accessibility.
- **Existing tests**: only those that state what the spec ends are replaced, each by one at least as strict. Putting the
  router around the page in a test's setup is not a loosening. The Didache's tests do not change (SC-008).
- **By hand on dev** (owner): a real phone, because a phone's own Back gesture and its closing of pages in the background
  cannot be tested here.

## Rollback

Revert the commit and release. Nothing is stored. Addresses already shared then open the page as the plain one does.

## Project Structure

```text
apps/web/src/features/fast-tracks/irenaeus/
├── address.ts          # new: the 178 names, and reading one
├── irenaeus-page.tsx   # address, steps, Read it all, both links
├── search-box.tsx      # results from the page; which was opened last
├── chapter.tsx         # a slot directly after the heading
├── peaks.tsx           # an id on each stop
└── irenaeus.css        # the quiet links; the round row's rules go
apps/web/tests/         # irenaeus, irenaeus-logic, irenaeus-text, irenaeus-layout
tests/browser/irenaeus.spec.ts
docs/fast-tracks/style/2026-fast-track-style.md   # one line (FR-012)
```

**Structure Decision**: inside the fast track's own folder. The rule is for every fast track, but the code is not shared
yet: the Didache follows later, and that is when to see what is common.

## Complexity Tracking

No violations to justify.
