# Implementation Plan: Teacher Course Management

**Branch**: `005-course-management` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

## Summary

A course for each class and year level, with sections holding written text and documents. One
new function, one new table, and one new private file bucket. Three feature releases, then one
pull request for records and fixes, and one in reserve. **It fits in the limit of 5 (DC-001).**

[ADR 0020](../../docs/adr/0020-course-content-editor-pdf-and-files.md) records the new
libraries, the file storage, and the browser security rule changes. The owner approved
it on 2026-12-08. Reasons for each choice are in [research.md](research.md).

## Technical Context

**Language**: strict TypeScript, Node.js 24, React 19 (unchanged)

**New dependencies**: TipTap (editor, web only), PDF.js (`pdfjs-dist`, web only), AWS SDK S3
client and presigners (API only). No HTML sanitizer: see R2.

**Storage**: one on-demand DynamoDB table; one private S3 bucket

**Testing**: Vitest (unit, contract, web, DynamoDB Local integration), Playwright

**Platform**: existing Lambda, HTTP API, CloudFront, S3 (dev only)

**Constraints**: files up to 10 MB; Lambda requests and responses stop at 6 MB, so files go
between the browser and S3 directly

**Scale**: about 50 people; volumes in the spec's access patterns

## Constitution Check

| Rule | Result |
|------|--------|
| I.1, I.2 Cost stated, pay per request | Pass |
| I.3 No always-on resources | Pass |
| II.1–II.5 OpenTofu; bootstrap changes applied by the owner from `main` | Pass, one owner step |
| III.1–III.3 Fixed stack | Pass |
| III.5 New libraries and storage use | ADR 0020, approved 2026-12-08 |
| IV Access patterns first, no `Scan` | Pass |
| V.1 Stateless, idempotent writes | Pass |
| V.4 An alarm for each flow | Pass, shared with the account alarm (10 free metrics are all used) |
| VI.1, VI.4, VI.5 Least privilege, schema checks, server-side access | Pass |
| VI.3 Private buckets, "public access only through CloudFront" | Pass: nothing is public. Signed links are authenticated, short-lived access; recorded in ADR 0020 |
| VII, VIII, IX | Pass |

Rechecked after design: unchanged.

## Delivery: pull requests

One block each, built in one pass (DC-002, DC-003). Each release's record travels in the next
pull request.

| PR | Slice | Demonstrates | Owner steps afterwards |
|----|-------|--------------|------------------------|
| 1 | These documents; `infra/bootstrap` permissions for the file bucket; course table, `courses` function, access rules for every kind of person, course list and section editing | Stories 1 and 4 | Merge, approve, **apply `infra/bootstrap` from `main`**, check |
| 2 | Written text: schema, editor, reader | Story 2 | Merge, approve, check |
| 3 | Documents: bucket, upload, checks, PDF reading, download, security rule changes | Story 3 | Merge, approve, check |
| 4 | Records, every-person-against-every-action check, README, cost check, fixes | Success criteria | Merge, check cost |
| 5 | Reserve: only if needed | | |

PR 3 needs the bootstrap step from PR 1. Records still open from spec 004 may travel in PR 1.

## Project Structure

```text
packages/shared/src/courses.ts      # schemas, limits, the text format, courseAccess()
apps/api/src/data/courses.ts        # table access
apps/api/src/data/files.ts          # file storage (S3; a local stand-in for development)
apps/api/src/routes/courses/        # app.ts, lambda.ts
apps/web/src/features/courses/      # pages, editor, reader, PDF viewer
infra/modules/{data,api,web,monitoring}, infra/bootstrap/ci.tf
```

## Access patterns

[Spec](spec.md#access-patterns), mapped in the [data model](data-model.md#access-patterns).

## Data model

[Data model](data-model.md): table `courses`, no indexes; bucket `files`.

## API contract

[API](contracts/api.md), [access](contracts/access.md), [pages and text](contracts/pages-and-text.md).

## Infra changes

| Module | Change | PR |
|--------|--------|----|
| `bootstrap` | Boundary: object read, write, delete in the dev files bucket. Deploy role: manage that bucket. Plan roles: read its settings. CI roles: denied its objects | 1 |
| `data` | `courses` table | 1 |
| `api` | `courses` function and routes | 1–3 |
| `monitoring` | The account failure alarm's description covers courses | 1 |
| `data` | `files` bucket: private, encrypted, HTTPS only, cross-origin rules for the site, `pending/` removed after 1 day | 3 |
| `web` | Security rules: the files bucket in `connect-src`, and `worker-src 'self'` | 3 |
| `scripts/plan-guard.ts` | Also stop a release that would delete or replace the files bucket | 3 |

| Function | Memory | Timeout | Reserved concurrency | Why |
|----------|--------|---------|----------------------|-----|
| `courses` | 256 MB | 5 s | 10 | As the others. Files never pass through it; a copy inside S3 of 10 MB takes well under 5 s |

## IAM changes

| Role | Permissions |
|------|-------------|
| `courses` | `GetItem`, `Query`, `PutItem`, `DeleteItem` on `courses`; `GetItem`, `Query` on `people` |
| `courses` (PR 3) | `GetObject`, `PutObject`, `DeleteObject` on the files bucket's objects |

No wildcard actions. The bootstrap change is the only widening of the ceiling.

## Observability

- Existing structured logs, correlation IDs, and tracing. Never titles, text, or file names
  (FR-016); items appear by ID.
- Server failures count in the existing `people-failures` alarm; crashes in the API 5xx alarm.
- An upload goes straight to S3, so its failure is seen by the teacher, not by an alarm. A
  failure to accept it is counted.

## Cost impact

| Scenario | Expected added cost per month |
|----------|-------------------------------|
| Idle, 1 GB of files | About USD 0.03 |
| Light load | Under USD 0.20 |

Estimates from general pricing knowledge, not a fresh price check. Downloads of a few GB are
within the monthly free data transfer. Alarm metrics stay at 10.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Table or bucket unavailable | Refused with a retry message; never allowed by default |
| Two teachers change a course at once | Version check; the second gets `conflict` |
| Course record size | At most 25 × 20 entries, well under the 400 KB item limit |
| Upload abandoned or refused | Left in `pending/`, removed after a day |
| Delete partly fails | The course no longer lists the item, so it cannot be reached; a stray file only costs storage |
| A signed link is passed on | Works for 5 minutes at most |
| Cold start, concurrency | As the other functions; `429` offers a retry |

## Test strategy

- **Unit**: `courseAccess` for every role, status, placement, and view (SC-003); the text
  format against hostile input (SC-004); file type checks.
- **Contract**: every route, including each refusal.
- **Integration** (DynamoDB Local): versions, limits, retries.
- **Web**: pages per access; pasting; the PDF viewer with a stand-in.
- **On dev, by the owner**: upload, read, download, a phone, and the browser console for
  security rule violations (DynamoDB Local and the file stand-in cannot prove S3 or the rules).
- Release browser tests are unchanged: the test users are guests and must be refused courses.

## Still to prove

| ID | Unknown | When, and if it fails |
|----|---------|-----------------------|
| U1 | The editor works under the security rules (no injected styles) | PR 2 web build; configure or replace |
| U2 | PDF.js renders under them, including fonts | PR 3 on dev; adjust its font setting |
| U3 | Browser upload with the bucket's cross-origin rules | PR 3 on dev |
| U4 | The new boundary and deploy permissions suffice | PR 3 release; a second bootstrap step |

## Rollback

Revert the pull request and release. PR 1: the new table is removed (the release guard asks
for the owner's override). PR 3: the same for the bucket. The bootstrap permissions can stay.
