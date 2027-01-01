# Implementation Plan: Class Builder

**Branch**: `024-class-builder` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md) | **Tasks**: [tasks.md](tasks.md)

**Design**: [research.md](research.md) (R1 to R8) and [ADR 0033](../../adr/0033-classes-memberships-and-moving-courses.md),
approved by the owner on 2027-01-01. **Contracts**: [API](contracts/api.md), [screens](contracts/screens.md),
[the move command](contracts/move.md).

## Summary

Administrators keep four lists (programs, year levels, terms, groups) and build classes from them. Teachers and students
are attached to a class. Courses then belong to classes, and today's courses move to AA, Fall 2026.

Words: **program** is today's `class` list (`classId` stays). An **offering** is a built class (`offeringId`). Screens say
"class".

The owner's points of 2027-01-01, which this plan and the tasks keep:

1. At most 40 classes for each person and 200 people in a class.
2. A closed class is read only for its teachers too. Administrators may edit it.
3. Only approved people can be added. The move keeps suspended people's places.
4. A person attached as a student cannot edit, even with the teacher role.
5. Addresses of old courses lead to the list of classes.
6. A course that is not AA keeps its program, and the move command asks first.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js 24, React 19 | **Dependencies**: existing only

**Storage**: the people table, courses table, and files bucket that exist | **Testing**: Vitest (unit, web, contract,
integration against DynamoDB Local), Playwright without AWS and on dev

**Project type**: the monorepo's web app, API, shared package, and owner commands

**Scale**: tens of classes, hundreds of people

No open questions that block building. Two spec gaps are listed under [Gaps](#gaps-and-choices-made-here).

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: no new resource, well under USD 0.01 a month |
| II Infrastructure | Pass: routes and invoke permissions in OpenTofu. The move is a data command that only the owner runs (II.6) |
| III Stack | Pass: nothing new |
| IV DynamoDB | Pass: patterns first, no scan, no new index or table |
| V Resilience | Pass: idempotent writes, the present alarms cover the new routes |
| VI Security | Pass: no IAM change, every route checks on the server, Zod at the boundary |
| VII Testing | Pass: each part tested at each level it touches |
| VIII, IX | Pass: ADR 0033, three slices, all ten sections below |

Re-checked after the design: same result.

## 1. Access Patterns

AP-1 to AP-10 of [R1](research.md#r1-access-patterns): a member's classes, may this person open this class, course
material, all classes, a class's people, a person's classes, add or remove one person, preview and copy, create or change
a class, and may a value or class be deleted. All are strongly consistent reads or queries on keys.

## 2. Data Model

| Item | pk | sk | Attributes |
|------|----|----|------------|
| Term, group | `LIST#TERM`, `LIST#GROUP` | `<id>` | `name`, `retired`, `order`, `deleting?` |
| Program, year level | `LIST#CLASS`, `LIST#YEAR` | `<id>` | as today; programs gain `order?` |
| Offering | `LIST#OFFERING` | `<offeringId>` | `programId`, `yearId`, `termId`, `groupId?`, `title?`, `description?`, `notes?`, `closed`, `version`, `deleting?`, `from?` |
| Person's side | `PERSON#<userId>` | `OFFERING#<offeringId>` | `as`, `addedAt`, `addedBy` |
| Class's side | `OFFERING#<offeringId>` | `MEMBER#<userId>` | the same |
| Move switch | `SETTING#MOVE` | `MOVE` | `state`: `moving` or `moved` |
| History (existing items) | `PERSON#<userId>` | `CHANGE#...` | gain `offering?: {id, as}` |

No new table, and no GSI: none of the new items has an attribute of `byStatus`, `byQueue`, or `byEmail`. Courses table:
`COURSE#<offeringId>`. Files: `files/<offeringId>/<itemId>`.

## 3. API Contract

[contracts/api.md](contracts/api.md). New paths only (`/api/admin/terms`, `/groups`, `/offerings`, `/api/classes`), so
pages already open are not disturbed. The one change to an existing reply, two history actions and their class, ships in
part 1, before part 2 writes any, because pages refuse a field or action they do not know.

## 4. Infra Changes

| Part | `infra/modules/api` |
|------|---------------------|
| 1 | 8 admin routes, 2 class-delete routes, 2 `aws_lambda_permission` entries for class-delete |
| 2 | 6 admin routes, 13 courses routes, 2 permissions for `/api/classes` and `/api/classes/*` |
| 3 | Removes the 13 `/api/courses` routes and their 2 permissions. `infra/modules/analytics` queries and views (dev) |

No new table, index, bucket, or function. `infra/envs/prod/compatibility.json` goes from 3 to 4 in part 2.

Functions keep their size (IX.4):

| Function | Memory, timeout | Why it still suits |
|----------|-----------------|--------------------|
| admin | 256 MB, 5 s | The largest work is a copy of 200 people: reads 25 at a time, 10 transactions. Tested at that size |
| courses | 256 MB, 5 s | At most 40 outlines read at once for Teach |
| class-delete | 256 MB, 29 s | One class's material; the flow of spec 013 |
| people | 256 MB, 10 s | One extra read for the switch |

## 5. IAM Changes

None, for any function, the boundary, or CI. Every transaction uses `Put` and `Delete` only, never `ConditionCheck`
(functions have no right for it, and DynamoDB Local does not enforce IAM, so a test forbids it). The owner commands use
the owner's sign-in.

## 6. Observability

- Structured log lines `offering.save`, `offering.attach`, `offering.detach`, `offering.copy` (counts only), and the
  present `entry.delete` line with `offering`. IDs, never names, addresses, titles, or notes.
- `PeopleOperationFailure` and the API 5xx alarm cover every new route. No new alarm: each flow already has one (V.4).
- X-Ray tracing is on for each function already.
- The move command prints its counts and differences; it writes no names to any log.

## 7. Cost Impact

Billable dimensions: DynamoDB reads, writes, and storage; Lambda and API Gateway requests; S3 storage and requests.

- Idle: unchanged.
- Light load: an extra read or two on a page, and 4 to 6 item writes for each person attached. Well under USD 0.01 a
  month in each environment.
- A copy of 200 people: about 400 reads and 800 transactional writes, once. Under USD 0.01.
- The move: material is copied once and stored twice until `tidy`. Under USD 0.01.

## 8. Scaling Limits and Failure Modes

| Case | What happens |
|------|--------------|
| 40 classes for a person, 200 in a class | Refused with `too_many_classes` or `class_full`. Keeps every change to one person in one transaction (under 100 items) |
| Two administrators fill the last places of a class at the same moment | The 200 can be passed by one or two: the guard does not count. Nothing depends on the exact number. The 40 is exact, by the person's version |
| Something changed meanwhile | The transaction fails as a whole: 409, and the person tries again |
| A copy stops part way | Earlier groups of 20 stand, each person complete. Pressing again adds the rest |
| A class delete stops | The mark stays, nothing can attach or save, and any request finishes it (spec 013) |
| `LIST#OFFERING` grows | One partition read whole: fine for hundreds of classes |
| Throttling, concurrency, cold starts | On-demand tables; reserved concurrency unchanged; no new function |
| The move stops while `moving` | Old courses stay readable and cannot change. Run it again, or `undo` |

## 9. Test Strategy

| Level | What it proves |
|---|---|
| Unit | `classAccess`, every row of [R5](research.md#r5-access) with open and closed; shapes and limits |
| Integration (DynamoDB Local) | Both sides written and removed together; guards against delete, rename, and retire; role change, suspend, retire, person deletion; copy at 200; restore; the move, rerun, undo, tidy |
| Contract | Each new route for each kind of person and both kinds of view; **notes absent** for all but administrators and the class's teachers; old shapes still accepted by today's schemas |
| Web | Forms, lists, refusals, and empty group list |
| Browser, no AWS | Build a class and add a teacher and a student (SC-001); 320 px, 200% text, accessibility check |
| On dev | The present tests; the owner's checks in each part |

## 10. Rollback

- **Part 1**: release the previous version. The new items are ignored by it. One limit: once a program has been given an
  order, the previous version's Admin page cannot list programs, so fix forward then.
- **Part 2**: production refuses a version below level 4, so fix forward. Before the move, old courses are untouched.
- **The move**: `npm run move -- <env> undo` brings the old courses back at once. Work done in the new classes since is
  not carried back. After `tidy` there is no undo.
- **Removal**: release the part 2 version again.

## Decisions Made Here

These are details of building ADR 0033, not changes to it.

| # | Decision | Why |
|---|----------|-----|
| D1 | `classAccess(person, as, closed)` answers `edit`, `view` (teaching view, no change), `read`, or nothing | R5 has a row (closed, teacher) that three values cannot say |
| D2 | In a **role view** there are no attachments. The record in hand is the support person's own, so reading attachments by its ID would show their classes as the role's | Same rule as placements today (spec 004) |
| D3 | `notes` leave the API only for `admin.change` and for the class's teaching view. Support has `admin.view` and gets none | FR-003 |
| D4 | The guard on a list entry is conditioned on `name`, `retired`, and `order` as read, and no `deleting`, because entries have no version | Putting one back must not undo a rename made meanwhile |
| D5 | Attach and remove write one history entry each. A role change or retiring that removes attachments writes only its own entry | One entry for each of 40 would pass the limit of 100 items |
| D6 | History entries name their class as `class: {name, as}`, resolved when read; a deleted one reads "A deleted class" | Names are not copied (R2) |
| D7 | `order` on a program is optional, and a save that leaves it out keeps the stored one | Pages already open do not send it |
| D8 | The offerings list answers with `move` (`none`, `moving`, `moved`), and screens hide placement controls from it | `/api/me` and the person page are strict shapes that cannot gain a field |
| D9 | Addresses: `/classes/$offeringId...` and `/teach/classes/$offeringId...`; management at `/admin/classes` and `/admin/lists` | No clash with the old two-part course addresses, which redirect from part 3 |
| D10 | Part 2 is two pull requests: the service and owner commands, then the screens | The first can be reviewed as high-risk on its own; the second changes only what is shown |

## Gaps and Choices Made Here

For the `product-expert` (task T001). The build goes on with the choice shown unless the owner says otherwise.

| Gap | Choice |
|-----|--------|
| The People page filters by class and year placements, which end with the move | The filters go after the move; a class's page lists its people |
| "Class and year" on Your account, and the default of the completion form, come from placements | Both come from the person's classes after the move |
| The spec does not say it goes to production, and IX.6 needs that. ADR 0033 does | Add one line to the spec |
| The spec's access table says `CLASS#` where the ADR says `OFFERING#` | Correct the spec |
| The privacy page says "your class and year" | Kept, unless the `product-expert` gives new words for part 2 |

No new screen pattern: the screens follow the lists, person page, and section bar that exist, so the
`user-experience-expert` was not asked.

## Delivery

Three parts, five pull requests. `main` stays fit for production after each one.

| PR | Part | Holds | Marker | Review |
|----|------|-------|--------|--------|
| 1 | Part 1 | Terms, groups, renaming, building and deleting classes, history shape | none | yes (`infra/`, permissions) |
| 2A | Part 2 | Attaching, copying, `/api/classes`, the switch, deletion and restore, level 4 | none | yes |
| 2B | Part 2 | Screens for people, copy, courses and teaching from classes | none | only if a check is loosened |
| 3A | Part 3 | The move command; `scripts/course.ts` loads into a class | `[fast ci]` | yes (migrates data) |
| 3B | Part 3 | Old routes, placement screens and code removed; analytics | none | yes. **Not merged before both environments are moved** |

Each can be undone as section 10 says. 2A is safe alone: nothing on screen changes. 2B needs 2A.

**Order with production**: release part 2 to dev, move dev, check. Release part 2 to production, move production in a
quiet hour, check. Only then merge 3B. PR 1 may go to production with part 2 or before it.

## The Owner's Steps

1. After PR 1 is on dev: add the term "Fall 2027" and build a class there.
2. After part 2 is on dev: check that old courses work as before; then `npm run move -- dev`, read the list,
   `npm run move -- dev run`, and check (contract, "Checks").
3. Release to production, then the same for `prod`.
4. Weeks later, if all is well: `npm run move -- <env> tidy`.

Do not release production from a `main` that holds 3B until production has been moved. Nothing would be lost, but
classes would be missing until the command ran.

## Project Structure

```text
docs/specs/024-class-builder/   spec.md, research.md, plan.md, tasks.md, contracts/
apps/api/src/                   data/{offerings,people,courses,class-delete,person-delete}.ts, routes/, lib/access.ts
apps/web/src/                   features/{admin,courses,teach,account}/, routes/
packages/shared/src/            access.ts, people.ts, offerings.ts (new), courses.ts, errors.ts
scripts/                        move.ts (new), restore.ts, people.ts, course.ts
infra/modules/                  api/, analytics/
```

No `data-model.md` or `quickstart.md`: section 2 and R2 are the data model, and the checks are in the tasks and the
move contract, so nothing is said twice.
