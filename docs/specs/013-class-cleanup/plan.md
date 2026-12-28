# Implementation Plan: Class Cleanup

**Branch**: `013-class-cleanup` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

## Summary

Administrators get a **Delete** button on retired classes and year levels, with a dialog that shows what will
be lost and asks them to type "delete". A new function with its own rights marks the entry, waits 10 seconds,
checks again, deletes files and items, and removes the entry last. One pull request and one release, with a
small bootstrap update by the owner in between.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 24, React 19, Vite 8

**Primary Dependencies**: none added

**Storage**: the people and courses tables and the files bucket, all existing; one new optional field and one
new kind of item

**Testing**: Vitest (unit, contract, web), DynamoDB Local (integration), Playwright (local browser tests)

**Target Platform**: current desktop and phone browsers; AWS Lambda behind the existing gateway

**Project Type**: web app and API in the existing monorepo

**Performance Goals**: the numbers in the dialog within 3 seconds; an ordinary delete within 20 seconds,
including the 10-second wait (SC-001: under 1 minute with the typing)

**Constraints**: the gateway's 30 seconds; nothing lost before the second check; no text, file name, or
class name in logs, errors, or records

**Scale/Scope**: tens of classes, a few year levels, hundreds of people, hundreds of items and files

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: USD 0 added |
| II Infrastructure | Pass: all in OpenTofu. Only the owner applies the bootstrap change, which II.5 allows from `main`. Agents delete nothing on dev (II.6) |
| III Fixed stack | Pass: one more Lambda function, and no new service, so no ADR is needed |
| IV DynamoDB | Pass: patterns are listed; no new index; no `Scan` |
| V Resilience | Pass: request keys; repeated and stopped deletes are safe; limits below; the existing alarm covers the flow |
| VI Security | Pass: a role of its own with exact rights; the ability is checked on each request |
| VII Quality | Pass: tests first, below |
| VIII Workflow | Pass: one slice, shown end to end. The class story comes before the year level story |
| IX Constraints | Pass: schemas in `packages/shared`; all ten sections are below |

Re-checked after design: same result.

## Design

Reasons are in [research.md](research.md), fields in [data-model.md](data-model.md), and interfaces in
[contracts/api.md](contracts/api.md) and [contracts/pages.md](contracts/pages.md).

**Shared** (`packages/shared/src/people.ts`): the schemas of the API contract.

**API**

- `apps/api/src/data/class-delete.ts` (new): the material and state of an entry, and the steps of
  [R4](research.md). The wait, the clock, and the time budget are passed in, so tests do not wait.
- `apps/api/src/routes/class-delete/app.ts` and `lambda.ts` (new): the two routes for each list.
- `apps/api/src/data/files.ts`: `list(prefix)`, for the bucket and in memory. Only the new function has the
  right to use it.
- `apps/api/src/data/people.ts`: `saveEntry` is refused while an entry is being deleted; entries carry
  `deleting`. The comment "never deleted" goes.
- `apps/api/src/routes/courses/app.ts`: its class and year lists leave out entries being deleted.
- `apps/api/src/local/server.ts`: the new routes, before the admin ones. `scripts/build.ts`: the new zip.

**Web** (`apps/web/src/features/admin/`): `delete-entry.tsx` (new) holds the button and dialog;
`classes-page.tsx` shows it.

**Documents**: spec 004's data model (entries can now be deleted), `docs/operations.md` (a short "Classes and
year levels" section after "People"), and the architecture page if it lists the functions.

## Access patterns

AP-1 to AP-4 of the spec, each with its key in [data-model.md](data-model.md#access-patterns).

## Data model (keys, GSIs)

One optional field, `deleting`, on entries, and one new item, the delete record. No new index and no
migration ([data-model.md](data-model.md)).

## API contract

Four new routes: `GET /api/admin/{classes,years}/{id}/material` and `DELETE /api/admin/{classes,years}/{id}`.
Three changed replies ([contracts/api.md](contracts/api.md)).

## Infra changes (OpenTofu modules touched)

| Module | Change |
|--------|--------|
| `infra/modules/api` | Function `class-delete`: 256 MB, as the others; **29 seconds**, the most the gateway can use ([R3](research.md)); 2 at a time. One integration, 4 routes, and permission for the gateway to call it on those routes only |
| `infra/modules/function` | A right can carry a condition. Before, one that was given would have been dropped without a word |
| `infra/envs/dev` | Passes the new zip and the existing table and bucket values |
| `infra/bootstrap` | One statement in the permissions boundary, below. **The owner applies it** |

Expected dev plan: the new function with its role, policy, log group, integration, routes, and permissions to
add; the code of the functions that use the changed files to update; nothing to destroy.

## IAM changes

Role of `class-delete`:

| Rights | On | For |
|--------|----|-----|
| `GetItem`, `Query`, `PutItem`, `DeleteItem` | people table | The caller, people, entries, the mark, the record |
| `Query` | index `byStatus` | Counting people |
| `Query`, `DeleteItem` | courses table | Courses |
| `s3:ListBucket`, only names that begin with `files/` | files bucket | Finding files |
| `s3:DeleteObject` | `files/*` and `pending/*` in the files bucket | Deleting files |

It cannot read or write a file. Permissions boundary (bootstrap): `ListCourseFiles`, `s3:ListBucket` on dev's
files bucket with the same limit. The other functions' own policies do not have it, so nothing else can list.
The "deny" rules for CI roles do not change.

## Observability

- Requests are logged as for every route. A finished or refused delete adds one line with the kind, the ID,
  and the result, and no name.
- Server failures count in `PeopleOperationFailure`, so the existing `people-failures` alarm covers the new
  flow (V.4). No new alarm, since the free ones are used up. Refusals do not count.
- X-Ray tracing is on, as for every function (V.3).

## Cost impact

USD 0 at idle and at light load. A delete runs the function for about 10 to 30 seconds and makes a few hundred
small requests, a few times a year. All of it is inside the free allowances, and deleting reduces what is
stored.

## Scaling limits and failure modes

| Limit or failure | What happens |
|------------------|--------------|
| The bootstrap update was not done | The numbers cannot be loaded, so nothing can be deleted |
| More material than one request can delete | The page repeats the request until it is done |
| The function stops, or the page closes | The entry stays, marked. **Finish deleting** goes on from there |
| It stops before the second check | Nothing is lost. **Finish deleting** checks again, and may refuse and remove the mark |
| A placement or course save arrives late | Found by the second check: the mark is removed and nothing is lost |
| Two administrators at once | Both end well, and one is told that it was already deleted |
| An old page renames or restores a deleted entry | An empty entry appears again ([R6](research.md)) |
| More than 2 deletes at once | The others are refused by Lambda and can be tried again |
| DynamoDB slows requests down (throttling) | The AWS library tries again; if that fails, the delete is not finished and can be |
| Cold start | Under a second more, beside a 10-second wait |
| During a release, the old courses function does not know the mark | A save in those minutes could be lost with the class. Do not delete while a release runs |

## Test strategy

Tests come first (VII).

- **Unit** (`apps/api/tests/unit/class-delete.test.ts`): the state changes with each kind of change and not
  with an unfinished upload; the time budget; an unusual ID never reaches a prefix; lists longer than 1,000;
  the wait is longer than the timeouts of the admin and courses functions, read from `infra/modules/api`.
- **Contract** (`apps/api/tests/contract/class-delete.test.ts`, `access-matrix.test.ts`,
  `admin-classes.test.ts`, `courses.test.ts`): every reply of the API contract; every role, no sign-in, and a
  support session; `deleting` in the lists; saving refused; courses not there; no name or text in errors or
  logs.
- **Integration** (`apps/api/tests/integration/class-delete.test.ts`, DynamoDB Local and files in memory):
  a class, then a year level, with everything else compared before and after (SC-002); each status of a placed
  person; a placement and a course save during the wait; stopped after each step and finished (SC-005);
  the same key twice; two at once; files no outline mentions; unfinished uploads.
- **Web** (`apps/web/tests/admin-classes.test.tsx`): each row of [contracts/pages.md](contracts/pages.md),
  focus, what is read out, and the request key kept across repeats.
- **Local browser test** (`tests/browser/classes.spec.ts`): add, fill, retire, and delete a class; narrow
  screen and accessibility check of the dialog.
- **Infrastructure**: `npm run infra:check`, and read-only plans of dev and of bootstrap.
- **After each release**: no change. No automatic test deletes anything on dev. The dev checks are in
  [quickstart.md](quickstart.md).

## Rollback

Revert the pull request and release. The function and routes go. A left-over `deleting` mark is ignored by the
old code, and the entry can be restored, but what was deleted stays deleted. The extra statement in the
boundary does no harm and can stay until the next bootstrap update.

## Delivery

One pull request, then: the owner merges, applies the bootstrap update, and approves the release
([quickstart.md](quickstart.md)). Suggested merge marker: **none**. New rights and routes are proven only by a
full release, not by the pull request's checks.

## Project Structure

```text
docs/specs/013-class-cleanup/              spec, plan, research, data-model, quickstart, contracts/
packages/shared/src/people.ts
apps/api/src/data/                    class-delete.ts (new), files.ts, people.ts
apps/api/src/routes/                  class-delete/ (new), courses/app.ts
apps/api/src/local/server.ts          scripts/build.ts
apps/api/tests/                       unit, contract, integration
apps/web/src/features/admin/          delete-entry.tsx (new), classes-page.tsx, admin.css
apps/web/src/features/account/api.ts
apps/web/tests/admin-classes.test.tsx tests/browser/classes.spec.ts
infra/modules/api/                    infra/envs/dev/   infra/bootstrap/ci.tf
docs/operations.md                    docs/specs/004-roles-and-admin/data-model.md
```
