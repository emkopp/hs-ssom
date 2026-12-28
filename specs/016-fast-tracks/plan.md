# Implementation Plan: Fast Tracks and an Architecture Page

**Branch**: `016-fast-tracks` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

## Summary

Two new parts of the web app, made of fixed content that ships with it. **Fast Tracks** is a list in code, a banner,
and the Didache rebuilt from the owner's mockup. **Architecture** draws the two existing diagram models as React
components. Two abilities decide who is shown what. There is no new route in the service, table, AWS resource, or
library, and the Content Security Policy does not change.

Delivered in two pull requests and one release to dev.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 24, React 19

**Primary Dependencies**: Existing only: TanStack Router and Query, Zod, Vite. None added

**Storage**: None in AWS. One word in the browser's `localStorage`

**Testing**: Vitest (unit, contract, web); Playwright without AWS (`tests/browser`) and on dev (`tests/e2e`)

**Target Platform**: Current desktop and phone browsers

**Project Type**: Web application in the existing monorepo

**Performance Goals**: The Didache and the diagrams are fetched only when opened, each well under 1 MB

**Constraints**: The present Content Security Policy; no `style=` or `<style>` in the source
(`apps/web/tests/build.test.ts`); no private name or path in the repository; no sideways scrolling at 320 px

**Scale/Scope**: Up to 50 people; 4 new pages; 1 fast track, built for several

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: nothing new is billable. See [Cost impact](#cost-impact) |
| II Infrastructure | Pass: no OpenTofu change |
| III Fixed stack; III.5 ADR | Pass: no new framework, library, or service, so no ADR is needed ([research R1](research.md#r1-drawing-the-diagrams)) |
| IV DynamoDB | Pass: access patterns are in the spec; no table or index changes |
| V Resilience | Pass: no new write; failure modes are below |
| VI Security | Pass. VI.5: there is no protected route here, as the spec concludes ("Access, stated honestly"). The service still decides abilities and checks every request |
| VII Quality | Pass: tests are below. Both pull requests are high-risk (VII.8). One merge marker departs from VII.6, a SHOULD; the reason is in [Delivery](#delivery) |
| VIII Workflow | Pass: the slice needs no API, data, or infrastructure work, and the plan says so for each |
| IX Constraints | Pass: abilities are defined in `packages/shared`. IX.6: dev only |

Re-checked after design: same result.

## Delivery

| PR | Delivers | Stories | Why it is high-risk |
|----|----------|---------|---------------------|
| 1 | `fasttracks.view`, the links, banner, list, Didache, privacy wording, and guide. Includes these documents | 1, 2, 4 | Permission checks |
| 2 | `architecture.view`, Support for administrators, the Architecture page, corrected diagrams, and the change to which files count as documents | 3 | Permission checks; a workflow |

**One release.** The owner asked for both parts to reach dev together. So PR 1 is merged with `[skip ci]`, which
releases nothing, and PR 2 follows with **no marker**, so that the full release runs for both, with the end-to-end
tests. VII.6 would normally give PR 1 a release of its own; holding it back is only to meet that request. Merge PR 1
only when PR 2 is ready for its review, because any other release of `main` would carry PR 1 along.

Pull request 2 can be undone alone by reverting its commit. Undoing only pull request 1 afterwards may need a small fix by
hand, because both change the list of abilities. The tests would show it.

## Access patterns

Listed in [spec.md](spec.md#access-patterns). AP-1 is today's `GET /api/me`, unchanged. AP-2 is in the browser only.

## Data model (keys, GSIs)

No key, item, or index changes. The content's types, counts, and checksums, and the one browser setting, are in
[data-model.md](data-model.md).

## API contract

No new route and no new field. `abilities` in the answer of `GET /api/me` can hold two new values, `fasttracks.view`
and `architecture.view`, which `packages/shared` defines for both sides. The table is in
[contracts/pages.md](contracts/pages.md#abilities).

A page opened before the release refuses an answer with an ability it does not know, and says that the account could
not be loaded. Loading it again fixes this once the release has finished. In the few minutes between the update of
the functions and the publishing of the web files, it does not. That is accepted on dev.

## Infra changes (OpenTofu modules touched)

None. The dev plan will still show the functions updated in place, because their code includes `packages/shared`.
Anything else in that plan is unexpected and stops the release.

No function's memory or timeout changes (IX.4).

`.github/workflows/checks.yml` changes in PR 2: files under `docs/architecture/` no longer count as "only documents",
because the site is now built from them ([research R3](research.md#r3-one-source-for-the-site-and-the-documents)).

## IAM changes

None.

## Observability

No new log, metric, or alarm. The flows are covered by what exists (V.4): the landing alarm watches the delivery of
the site, and the alarms for people failures and API server errors watch `GET /api/me`, the only request these pages
need. No reading is recorded, as the spec requires.

If a page's own code cannot be fetched, the reader is told so on the page. No alarm sees that, as with the PDF viewer
today.

## Cost impact

| Dimension | Idle | Light load (50 people, 10 visits each a month) |
|-----------|------|------------|
| CloudFront transfer, at most 0.3 GB, and requests | 0 | 0: inside the 1 TB and 10 million requests a month recorded in [spec 001's plan](../001-walking-skeleton/plan.md) |
| S3 storage of web files, under 1 MB for each release | Under USD 0.01 | Under USD 0.01 |
| API, Lambda, DynamoDB | 0 | 0: no request is added |
| **Total added** | **About USD 0** | **About USD 0** |

This agrees with the spec's estimate, so nothing needs the owner's approval. Prices were not looked up again, because
the amounts are far below any allowance or cent.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Many readers at once | Static files from CloudFront. No function or table is involved beyond `GET /api/me` |
| Lambda concurrency, throttling, cold start | As today, for `GET /api/me` only |
| The account cannot be read | Home shows no banner and only Account; the pages show today's message and Retry |
| The code or text of a page cannot be fetched | A message on the page. Loading the page again tries again. Old files stay published, so an open page keeps working after a release |
| The browser refuses `localStorage` | The Bible choice lasts until the page is closed |
| An unknown fast track in the address | The present "not found" page |
| A diagram model and its document page differ | The tests fail, so the change cannot be merged |
| Bible Gateway or YouVersion changes its addresses | Links open the wrong place. Nothing detects this. Both forms answered on 2026-12-27 |
| Text measured before the brand font arrives | The diagram is laid out again when the font is ready |

## Test strategy

- **Unit and contract** (`apps/api/tests`): the new rows for every role and status; an administrator never has
  `support.impersonate`; a support view of a guest has exactly a guest's abilities; `/api/me` lists the new ones.
- **The text is whole** (web): 16 chapters, 99 verses in the expected split, 2,902 words, 123 references, 151 notes, of
  which 14 belong to a chapter as a whole; all 21 key phrases in their verses; both checksums. A search of the new
  source for private file names and folder paths finds none.
- **Web**: every row of the spec's Access table as links and as direct visits; the list, banner, and "All fast tracks"
  with one and with two entries; an unknown address; search, notes, topic notes, Bible links for both sites, and
  storage that refuses; the privacy points; steps, date, and both views on the Architecture page; Support as an
  administrator and as support.
- **One source** (web): each document page holds the same model and the same patterns as the site shows.
- **Browser, without AWS**, under the real security headers, which fail on any violation:
  - the Didache: stops by mouse, touch, and keyboard, search to a verse, a note opened and closed, the choice of Bible
    site kept after a reload, 320 px, and accessibility;
  - none of its text is fetched on the home or list page (SC-008);
  - Architecture: trace, patterns, switch, steps, 320 px, and accessibility.
- **On dev**, in the release: the existing member journey gains Fast Tracks, the Didache, and being refused
  `/support` and `/support/architecture`.
- **By hand on dev**: [quickstart.md](quickstart.md), for what tests cannot show.

Existing tests change only where a table or list gains the new links and abilities. None is removed or loosened.

## Rollback

Revert the commit on `main` and release. No stored data changes, so nothing has to be converted back. A page left open
on the newer version sees fewer abilities and hides the links. The Bible choice left in a browser is harmless.

## Project Structure

### Documentation (this feature)

```text
specs/016-fast-tracks/   spec, plan, research, data-model, quickstart, contracts/, checklists/
```

### Source Code (repository root)

```text
packages/shared/src/access.ts            # the two abilities
apps/web/src/
├── features/fast-tracks/
│   ├── README.md                        # how to add one (FR-024)
│   ├── list.ts                          # the one list, newest first
│   ├── fast-tracks-page.tsx, banner.tsx, fast-tracks.css
│   └── didache/                         # page, road, chapter, notes, search, Bible links, style,
│                                        # text.ts (the Didache and Riddle's notes), study.ts
├── features/architecture/               # PR 2: page, layout.ts, patterns.ts, steps.ts, diagram,
│                                        # panel, style
├── features/support/support-page.tsx    # PR 2: the tools, and the Architecture link
├── routes/                              # fast-tracks.tsx, support.tsx, home.tsx, privacy.tsx, router.tsx
└── ui/member-links.tsx
apps/web/tests/, apps/api/tests/, tests/browser/, tests/e2e/member.spec.ts
docs/architecture/                       # PR 2: corrected; patterns.json added
.github/workflows/checks.yml, scripts/tests/workflows.test.ts   # PR 2
specs/004-roles-and-admin/contracts/access.md                   # each PR adds its ability
specs/006-amazon-sign-in/contracts/pages-and-text.md            # PR 1: the privacy wording
```

**Structure Decision**: The existing monorepo. Each fast track has its own folder, and nothing outside it imports from
it except the list, which does so only when its page is opened.

## Complexity Tracking

No violations to justify.
