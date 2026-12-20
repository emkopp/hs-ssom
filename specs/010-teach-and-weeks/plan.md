# Implementation Plan: Teach and Weeks

**Branch**: `010-teach-and-weeks` | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

## Summary

Courses gain weeks that a teacher opens, a separate Teach section for editing, a syllabus, and a
richer editor with tables, pictures, and YouTube videos. Today's course record is extended in place,
so there is no migration and no new AWS service. The service withholds unopened content by default.
Delivered in three large pull requests.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 24, React 19

**Primary Dependencies**: Existing only: Hono, Zod, TanStack Router and Query, Quill 2.0.2, AWS SDK.
None added

**Storage**: DynamoDB `courses` table and the private `files` bucket, both existing

**Testing**: Vitest (unit, web, contract, integration with DynamoDB Local); Playwright, with a new
setup that needs no AWS

**Target Platform**: Lambda on ARM64; current desktop and phone browsers

**Project Type**: Web application in the existing monorepo

**Performance Goals**: A week of typical size shows within 1 second on a warm function

**Constraints**: Browser security rules change only as [contracts/api.md](contracts/api.md) says; no
content of unopened weeks reaches readers; no course words in logs

**Scale/Scope**: Up to 50 people; 40 weeks of 20 items in a course; about 9 new or rebuilt screens

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: no new service; under USD 0.10 a month added |
| II Infrastructure | Pass: OpenTofu only, released by CI. No bootstrap change |
| III Fixed stack; III.5 ADR | Pass **for PRs 1 and 2**. PR 3 waits for the owner to approve [ADR 0025](../../docs/adr/0025-pictures-and-youtube-in-course-text.md) |
| IV DynamoDB | Pass: access patterns in the spec, no index, no `Scan` |
| V Resilience | Pass: request keys on every change; existing logs, tracing, and alarm cover the new routes |
| VI Security | Pass: checks in the service, schemas at the boundary, private bucket, no new permission |
| VII Quality | Pass: tests below, with a Playwright test of the main journey |
| VIII Workflow | Pass: each pull request deploys and can be shown end to end |
| IX Constraints | Pass: schemas first in `packages/shared`; function memory and timeout below |

Re-checked after design: same result.

## Delivery

| PR | Delivers | Stories |
|----|----------|---------|
| 1 | Teach, weeks, opening and closing, the student's weekly page, preview, analytics changes, browser tests without AWS. Today's editor moves to Teach unchanged. Includes these documents | 1, 2 |
| 2 | New editor controls, tables, warning before losing writing, syllabus | 3, 4, tables of 5 |
| 3 | Pictures, YouTube videos, security rules, privacy page | Rest of 5 |

Tables come in PR 2 because they touch only the editor; PR 3 holds everything that changes the
security rules. Records of a release go in the next pull request. Suggested merge marker: none for
PRs 1 and 3, so that the full release runs; `[fast ci]` for PR 2.

## Access patterns

Listed in [spec.md](spec.md#access-patterns); operations in
[data-model.md](data-model.md#access-patterns).

## Data model (keys, GSIs)

One new item (`SYLLABUS`) and new optional fields on the outline. No key change, no index. Details and
the rules for older courses: [data-model.md](data-model.md).

## API contract

[contracts/api.md](contracts/api.md). Four new routes; reads gain `teaching=true`.

## Infra changes (OpenTofu modules touched)

| Module | Change | PR |
|--------|--------|----|
| `api` | Routes: `GET …/sections/{sectionId}` (1), `GET` and `PUT …/syllabus` (2), `POST …/pictures` (3) | 1, 2, 3 |
| `analytics` | Two saved queries and their view columns | 1, 2 |
| `web` | `img-src` and `frame-src` | 3 |

The `courses` function stays at 256 MB, 5 seconds, and 10 at once. Its work is short reads side by
side; saving ten pictures checks at most 20 MB in all. If tests on dev show a save over 3 seconds, the
timeout is raised and this note updated.

## IAM changes

None. The function already has `GetItem`, `Query`, `PutItem`, and `DeleteItem` on the table and read,
write, and delete on the files bucket.

## Observability

No new alarm or metric. The new routes are in the `courses` function, so its failure count, alarm,
structured logs, and tracing already cover them. Logs hold route names and IDs, never course words.

## Cost impact

Light load is the volumes in the spec, using the unit prices recorded in specs 001 and 009.

| Dimension | Idle | Light load |
|-----------|------|------------|
| API requests and Lambda, about 12,000 more | 0 | About USD 0.02 |
| DynamoDB reads and writes | 0 | About USD 0.03 |
| Picture storage, about 40 MB more each month | Under 0.01 | Under USD 0.01 |
| Picture requests and downloads, about 2.4 GB | 0 | Under USD 0.01; inside the free transfer allowance |
| **Total added** | **Under USD 0.01** | **Under USD 0.10** |

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Table or bucket unavailable | Refused with a retry message; nothing is shown by default |
| A read forgets `teaching` | Shows less, never more |
| Two teachers change a course at once | Version check; the second is told, and writing stays on screen |
| Course record too large | Refused at 350 KB with a message, before DynamoDB's 400 KB |
| Week with 20 long texts | 2 MB answer at most; Lambda allows 6 MB |
| Saving fails after pictures were moved | They are removed again; if that fails too, an unreachable file remains |
| Deleting a week partly fails | It is no longer listed, so nothing in it can be reached |
| Picture link runs out before it is shown | The week is asked for again, once |
| YouTube is down, blocked, or refuses the video | Its own message shows in the frame; the link below still works |
| Page left open over the release | Its changes are refused until it is reloaded |
| Cold start, concurrency, throttling | As today; `429` offers a retry |

## Test strategy

- **Unit**: this week and open/close rules; `forReaders`; older outlines; body schema, each addition
  and hostile versions of it; stored → editor → stored for every row of the conversion table; YouTube
  addresses, good and bad; JPEG check and removal of details, with real files from several sources.
- **Contract**: every route; every kind of person against every route, for open and unopened content,
  with and without `teaching` (SC-004); support views; request keys; refusals.
- **Integration** (DynamoDB Local): versions and concurrent changes; syllabus; moving and deleting
  pictures; deleting a text and a week with pictures.
- **Web**: Teach, week, syllabus, and reading pages; preview; warning before leaving; nothing from
  YouTube before Play.
- **Browser, without AWS**: from PR 1, the main journey (add a week, write, open, read as a student),
  accessibility checks on every new page, and the real security headers with no violations. PR 2 adds
  the editor by mouse and keyboard, and tables. PR 3 adds pictures and a stand-in for the player.
- **Infrastructure**: `validate`, lint, scan, and `plan`; a test that the security rules are exactly
  those in the contract.
- **On dev**: [quickstart.md](quickstart.md), including a real video, Firefox, and Safari.

## Rollback

Prefer fixing forward. Going back to the code before PR 1 is safe only until a course is saved:
afterwards, that code cannot read the new fields and shows an error for the course. It fails closed
and does not show unopened weeks. The same holds for texts that use PR 2's or PR 3's additions.
Releasing the newer code again restores them. The table's continuous backup covers lost data.

## Project Structure

### Documentation (this feature)

```text
specs/010-teach-and-weeks/   spec, plan, research, data-model, quickstart, contracts/, checklists/
docs/adr/0025-pictures-and-youtube-in-course-text.md
docs/design/mockups/teach-and-weeks.html
```

### Source Code (repository root)

```text
packages/shared/src/
├── access.ts           # courses.teach
├── courses.ts          # weeks, this week, forReaders
├── course-text.ts      # body additions
└── course-pictures.ts  # new: limits, JPEG check, removal of details (PR 3)
apps/api/src/
├── data/courses.ts     # week, syllabus, pictures
├── data/files.ts       # picture form and link (PR 3)
└── routes/courses/app.ts
apps/web/src/
├── features/courses/   # reading only: week list, week, syllabus, text, video
├── features/teach/     # new: classes, week editor, syllabus editor, and the text editor, moved here
├── routes/             # teach.tsx (new), courses.tsx, router.tsx
└── ui/member-links.tsx
infra/modules/          # api, analytics, web
tests/browser/          # new: Playwright without AWS (PR 1)
```

**Structure Decision**: The existing monorepo. Reading and teaching become separate feature folders,
so the reading pages cannot import editing code; a lint rule enforces it.

## Complexity Tracking

No violations to justify.
