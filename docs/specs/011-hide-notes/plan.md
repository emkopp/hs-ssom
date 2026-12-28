# Implementation Plan: Hide Notes

**Branch**: `011-hide-notes` | **Date**: 2026-12-20 | **Spec**: [spec.md](spec.md)

## Summary

One constant in the shared rules, `NOTES_SHOWN`, is `false`. While it is, no role has the `notes.own`
ability, so the links disappear and the service refuses notes with no change to the notes code itself.
Signing in leads to Courses, or to the account page for people without courses. The home and privacy
pages get their new words. One pull request.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 24, React 19, Vite 8

**Primary Dependencies**: none added or removed

**Storage**: unchanged; the notes table and its contents stay

**Testing**: Vitest (unit, contract, web), DynamoDB Local (integration), Playwright (local browser tests
and the tests of the released site)

**Target Platform**: current desktop and phone browsers; the existing functions

**Project Type**: web app and API in the existing monorepo

**Performance Goals**: none new

**Constraints**: showing notes again is one changed line and a release (FR-008)

**Scale/Scope**: one constant, two routes of the web app, two pages of words, and the tests

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: USD 0 added |
| II Infrastructure | Pass: no OpenTofu change; released by CI |
| III Fixed stack | Pass: nothing new, so no ADR is needed |
| IV DynamoDB | Pass: no new access pattern; refused requests never reach the table |
| V Resilience | Pass: no new write or flow; existing logs, tracing, and alarms stay |
| VI Security | Pass: the service refuses, not only the pages; no permission changes |
| VII Quality | Pass: tests below. The journey after each release changes from notes to signing in |
| VIII Workflow | Pass: one slice, deployable and shown end to end |
| IX Constraints | Pass: the switch is in `packages/shared`, used by the API and the web app |

Re-checked after design: same result.

## Design

Reasons are in [research.md](research.md); pages, words, and access in
[contracts/pages-and-access.md](contracts/pages-and-access.md).

**Shared rules**

- `packages/shared/src/notes-shown.ts` (new): `NOTES_SHOWN`, with how to show notes again.
- `packages/shared/src/access.ts`: `abilitiesOf` leaves out `notes.own` while it is `false`. The table of
  roles keeps it, so the role's real rights are still written down.

**Web app**

- `routes/arrival.tsx` (new): `arrivalFor(account)`, which gives `/courses` to someone with
  `courses.view` and `/account` to anyone else; and the page that sends an old `/notes` link there.
- `routes/auth-callback.tsx`: goes to `arrivalFor`, and to `/account` if the account cannot be read. An
  Amazon connection in progress still goes to `/account` first.
- `routes/router.tsx`: `/notes` shows the notes page, or the arrival page while notes are hidden. Nothing
  says "Your notes" on the way.
- `routes/home.tsx` and `routes/privacy.tsx`: the approved words.
- No change to `features/notes/`, the menu, or the account page: they already follow the ability.

**API**: no code change. `requireAbility('notes.own')` answers `403` before any note is read.

**Documents**: `docs/operations.md` gets "Showing notes again"; `README.md`, the brand style's notes
section, the access table of spec 004, and the wording sources of specs 003 and 006 say what changed.

## Access patterns

None new (spec.md). Arriving at Courses uses the present list of courses.

## Data model (keys, GSIs)

None: nothing stored changes, so there is no `data-model.md`. The notes table keeps its keys, its items,
and its protection against deletion by a plan.

## API contract

No route or schema changes. `GET` and `POST /api/notes` and `DELETE /api/notes/{noteId}` answer
`403 forbidden` to everyone who is signed in, and `401` without signing in, as now. `GET /api/me` no
longer lists `notes.own`; it stays a valid value.

## Infra changes (OpenTofu modules touched)

None. The notes function, table, routes, and alarms stay. The release gives new code to the functions
that share the rules (up to five) and publishes the website: 0 to add, 0 to destroy.

## IAM changes

None. The notes function keeps its access to its table, for when notes are shown.

## Observability

None new. The three notes alarms stay and count only server failures, not refusals, so hiding notes cannot
set them off. The `landing` check and the release's smoke test expect `401` from `/api/notes` without
signing in. The sign-in check in front of the service gives that answer, so both go on working.

## Cost impact

USD 0 added at idle and at light load. The saved notes, the idle function, and the three notes alarms,
which are inside the free ten, cost the same as today. Signing in asks for courses in place of notes.

## Scaling limits and failure modes

| Limit or failure | What happens |
|------------------|--------------|
| A page from before the release is still open | Adding, listing, or deleting is refused; the page says so in its present words. Nothing saved changes |
| New website with old functions, for the minutes of a release | Notes links are still offered by the old answer, and `/notes` already leads away. Nothing is lost |
| The account cannot be read after signing in | The account page says so and offers Retry |
| The switch and the rules disagree | Not possible: both the pages and the service read the one constant |

## Test strategy

Tests come first (VII). Tests replace the switch's small file to see both states; tried on 2026-12-20 for
the service's and the website's tests ([research.md](research.md) R2).

- **Unit** (`access.test.ts`): hidden, every role has its row without `notes.own`; shown, exactly the row
  it has today.
- **Contract** (`access-matrix.test.ts`): hidden, every role and status is refused by each notes route, and
  the store is not touched. The notes tests run with notes shown.
- **Integration** (`notes.test.ts`, `notes-delete.test.ts`): unchanged; they test stored notes directly.
  One more: a note saved with notes shown is the same after being refused while hidden (SC-004).
- **Web**: arrival for each role and for people not yet approved; `/notes` leads there and asks for no
  notes; no link to notes anywhere (SC-001); the new words. The notes pages' tests run with notes shown.
- **Local browser tests**: no notes link for a student or a teacher, and the old address leads to Courses.
- **After each release** (`tests/e2e`): `member.spec.ts` (new) signs in, stays signed in after a refresh,
  finds no notes, is refused by the notes and admin services, and needs a new sign-in after signing out.
  `notes.spec.ts` is kept and skipped while notes are hidden, because the released service refuses them.
- **On dev**: [quickstart.md](quickstart.md).

## Rollback

Revert the pull request, or set `NOTES_SHOWN` to `true`, and release. No data to undo.

## Delivery

One pull request. Suggested merge marker: **none**, because the tests that run only after a release change,
and the fast marker would skip them.

## Project Structure

```text
docs/specs/011-hide-notes/            spec, plan, research, quickstart, contracts/pages-and-access.md
packages/shared/src/             notes-shown.ts (new), access.ts, index.ts
apps/web/src/routes/             arrival.tsx (new), auth-callback.tsx, router.tsx, home.tsx, privacy.tsx
apps/web/tests/                  arrival.test.tsx (new), auth, account, home, privacy, support
apps/api/tests/                  unit/access, unit/access-check, unit/support-session,
                                 contract/access-matrix, contract/notes*, contract/me, contract/support,
                                 integration/notes
tests/browser/weeks.spec.ts      tests/e2e/  member.spec.ts (new), notes.spec.ts, sign-in.ts
docs/operations.md, docs/design/README.md, README.md
```
