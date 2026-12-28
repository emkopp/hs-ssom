# Implementation Plan: How Often a Class Meets

**Branch**: `012-week-cadence` | **Date**: 2026-12-20 | **Spec**: [spec.md](spec.md)

## Summary

The Add weeks dialog gets a **How often** choice: every week, every 2 weeks, or every month. The
shared date rules learn the three steps, with "every month" keeping the weekday's place in the month.
Each class remembers its choice in a new optional field, `every`, on its outline, saved by the change
that adds the weeks. One pull request, with no infrastructure change.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 24, React 19, Vite 8

**Primary Dependencies**: none added or removed; dates use the built-in `Date` in UTC

**Storage**: the courses table; one optional field on the outline item

**Testing**: Vitest (unit, contract, web), DynamoDB Local (integration), Playwright (local browser
tests)

**Target Platform**: current desktop and phone browsers; the existing `courses` function

**Project Type**: web app and API in the existing monorepo

**Performance Goals**: none new; the dialog's list updates as the teacher types, as today

**Constraints**: pages open over the release keep working for students ([R2](research.md)); "Every
week" gives exactly today's dates (SC-004)

**Scale/Scope**: the shared date rules and schemas, one service write, one dialog, and their tests

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: USD 0 added |
| II Infrastructure | Pass: no OpenTofu change; released by CI |
| III Fixed stack | Pass: nothing new, so no ADR is needed |
| IV DynamoDB | Pass: no new access pattern, key, or index; no `Scan` |
| V Resilience | Pass: the write stays one conditional transaction with its request key; no new flow |
| VI Security | Pass: Zod checks the new field on both sides; who may change a class is unchanged |
| VII Quality | Pass: tests first, below |
| VIII Workflow | Pass: one slice, deployable and shown end to end |
| IX Constraints | Pass: the schema and date rules are in `packages/shared`, used by the API and the web app |

Re-checked after design: same result.

## Design

Reasons are in [research.md](research.md), the stored field in [data-model.md](data-model.md), and
the interfaces in [contracts/api.md](contracts/api.md) and [contracts/pages.md](contracts/pages.md).

**Shared** (`packages/shared/src/courses.ts`)

- `EVERY`, `everySchema`, and `type Every`.
- `storedOutlineSchema`: `every` defaulting to `week`. `saveCourseSchema` and `courseSchema`: `every`
  optional.
- `nextWeekDate(sections, every = 'week')` and `addedWeeks(sections, { count, from, ids, every =
  'week' })`, through one private `stepFrom(date, every, steps)` that applies the monthly rule. The
  defaults keep today's callers and results.

**API**

- `apps/api/src/data/courses.ts`, `saveOutline`: the new outline takes `every` from the change, or else
  from the stored outline. Everything else about the write is unchanged.
- `apps/api/src/routes/courses/app.ts`: the course reply has `every` only in a teaching view, and the
  reply to a change has it.

**Web** (`apps/web/src/features/teach/`)

- `add-weeks.tsx`: the **How often** group; `every` starts from `course.every ?? 'week'`; the offered
  date follows the choice until the date is changed by hand; the change that adds the weeks also sets
  `every`.
- `use-changes.ts`: no change. `outlineOf` sends no `every`, so other changes keep the stored one.

**Documents**: the Add weeks line of `docs/specs/010-teach-and-weeks/contracts/pages.md`, and FR-006 of
spec 010, point to this spec.

## Access patterns

None new. AP-2 reads the field with the outline; AP-5 writes it in the same transaction as the weeks
([data-model.md](data-model.md)).

## Data model (keys, GSIs)

One optional field, `every`, on the existing outline item. No new key, index, or migration: a missing
field is read as `week` ([data-model.md](data-model.md)).

## API contract

`GET /api/courses/{course}?teaching=true` and the reply to `PUT /api/courses/{course}` gain `every`.
The `PUT` body may carry it. Readers' replies are unchanged. A wrong value is refused with `400
invalid_request` ([contracts/api.md](contracts/api.md)).

## Infra changes (OpenTofu modules touched)

None. The release gives new code to the functions built from the shared package and publishes the
website. The `courses` function keeps 256 MB and 5 seconds: one more field does not change its work,
and those values already meet spec 010's targets.

## IAM changes

None. The `courses` function already reads and writes the outline item.

## Observability

None new. A refused value is counted with the other `400` answers. The courses alarms count server
failures only, and a wrong value is not one. Logs name no class, week, or value, as before.

## Cost impact

USD 0 added at idle and at light load. At most 20 more bytes on each class's outline item, no new
request, and the same number of reads and writes.

## Scaling limits and failure modes

| Limit or failure | What happens |
|------------------|--------------|
| A Teach page from before the release is still open | It may say that it could not load or save until reloaded. What it saved is kept, and its changes never send `every`, so the class's frequency is kept |
| A student's page from before the release | Unaffected: readers' replies do not change |
| New website with the old service, for the minutes of a release | The class reads as every week. Adding weeks is refused, as the old service does not know `every`, and works when tried again after the release |
| Two teachers add weeks at once | The second is refused as changed meanwhile, as today; after a reload, the first one's frequency is chosen |
| A fifth weekday in a month that has four | The month's last such weekday ([R3](research.md)) |
| 20 monthly weeks | Dates run for 20 months, and the class stays within 40 weeks |

## Test strategy

Tests come first (VII).

- **Unit** (`apps/api/tests/unit/course-weeks.test.ts`): each frequency from a first date; the monthly
  examples of [R3](research.md); a fifth weekday; across a year end; February in 2027 and 2028;
  counted from the first date; the offered date for each frequency; with no frequency given, today's
  results (SC-004); the schemas accept the three values and refuse others; an outline without `every`
  reads as `week`.
- **Contract** (`apps/api/tests/contract/courses.test.ts`): a change with `every` saves it; a change
  without it keeps it; a wrong value is `400 invalid_request` and saves nothing; a teaching view has
  it; a reader's view does not.
- **Integration** (`apps/api/tests/integration/courses.test.ts`): saved in DynamoDB Local with the
  weeks, kept by a later change without it, and read as `week` from an outline stored without it.
- **Web** (`apps/web/tests/teach.test.tsx`): the dialog starts with the class's frequency, or every
  week; the offered date follows the choice until the date is changed by hand; the list shows the
  dates of each frequency; adding sends the weeks and `every` in one change; Cancel sends nothing; the
  group is named "How often".
- **Local browser tests** (`tests/browser/weeks.spec.ts`): add 5 weeks every 2 weeks and see their
  dates; open Add weeks again and find "Every 2 weeks" and the next date.
- **After each release**: no change. The dev checks are in [quickstart.md](quickstart.md).

## Rollback

Revert the pull request and release. Saved `every` fields stay on outlines and are ignored: the old
`storedOutlineSchema` drops fields it does not know. No data to undo.

## Delivery

One pull request. Suggested merge marker: **fast**. The change is covered by the pull request's own
tests, and the tests after a release do not touch adding weeks.

## Project Structure

```text
docs/specs/012-week-cadence/           spec, plan, research, data-model, quickstart, contracts/
packages/shared/src/courses.ts
apps/api/src/data/courses.ts      apps/api/src/routes/courses/app.ts
apps/web/src/features/teach/add-weeks.tsx   (and its styles, if the group needs any)
apps/api/tests/                   unit/course-weeks, contract/courses, integration/courses
apps/web/tests/teach.test.tsx     tests/browser/weeks.spec.ts
docs/specs/010-teach-and-weeks/        spec.md (FR-006), contracts/pages.md (Add weeks)
```
