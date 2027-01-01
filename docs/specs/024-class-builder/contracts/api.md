# Contract: API

Shapes go in `packages/shared` first (IX.2). Every route needs a token; every write takes an `idempotency-key` header and
is refused in a support view. IDs are GUIDs. Replies are strict, so an optional field is left out, never sent as null.

## Part 1: Lists and Classes

| Route | Ability | Function | Body, answer |
|-------|---------|----------|--------------|
| `GET /api/admin/terms`, `/groups` | `admin.view` | admin | `{items: [{id, name, retired, order, deleting?}]}` |
| `PUT /api/admin/terms/{id}`, `/groups/{id}` | `admin.change` | admin | `{name, retired, order}` |
| `DELETE /api/admin/terms/{id}`, `/groups/{id}` | `admin.change` | admin | 204. Retired only. `in_use` when a class has it |
| `GET /api/admin/offerings` | `admin.view` | admin | `{move, offerings: [offering]}` |
| `PUT /api/admin/offerings/{id}` | `admin.change` | admin | `saveOffering`, answers `offering` |
| `GET /api/admin/offerings/{id}/material` | `admin.change` | class-delete | `material`, as spec 013 |
| `DELETE /api/admin/offerings/{id}?state=` | `admin.change` | class-delete | `{done}`. Closed and with nobody only: `not_closed`, `people_attached` |

- `offering`: `{id, programId, yearId, termId, groupId?, title?, description?, notes?, closed, version, deleting?}`.
  `notes` only for `admin.change` (D3).
- `saveOffering`: the same without `id` and `deleting`; `version` 0 creates. `title` at most 100 characters, one line.
  `description` and `notes` at most 2,000, line breaks allowed, no other control characters. Body at most 32 KB.
- A save needs each chosen value to exist, not be deleting, and not be retired unless the class has it already.
- Classes with `from` are left out, and refused as not found, until `move` is `moved`.
- `DELETE /api/admin/classes/{id}` and `/years/{id}` (programs and year levels) now refuse `in_use`.
- `saveClass` gains optional `order` (D7). Replies carry it only when set.
- Person detail: `changes[].action` gains `class-add` and `class-remove`, and a change may carry `class: {name, as}`.
  Nothing writes them before part 2.
- New error codes: `in_use`, `not_closed`, `people_attached`, `class_full`, `too_many_classes`, `courses_moving`.

## Part 2: People of a Class

All `admin.view` for `GET` and `admin.change` otherwise, in the admin function.

| Route | Body, answer |
|-------|--------------|
| `GET /api/admin/offerings/{id}/people` | `{people: [{userId, name, email, as, status, roles, version}]}`, by name |
| `PUT .../people/{userId}` | `{version, as}`, answers `decisionResult` |
| `DELETE .../people/{userId}` | `{version}`, answers `decisionResult` |
| `GET .../copy?from={offeringId}` | `{add: [person], already: [person], leftOut: [person + reason]}`. Writes nothing |
| `POST .../copy` | `{from, userIds}` (at most 200, body at most 16 KB), answers `{added, leftOut}` |
| `GET /api/admin/people/{userId}/classes` | `{classes: [{id, as, programName, yearName, termName, groupName?, title?, closed}]}` |

- `as` is `teacher` or `student`. Adding needs status `approved` and that role. The same again succeeds and changes
  nothing; another `as` replaces it.
- `person`: `{userId, name, email, as}`. `reason`: `not_approved`, `role_lost`, `too_many_classes`, `class_full`.
- Copy: 20 people in each transaction, the request key in the last. Someone already attached is skipped. Someone not
  among `userIds` is not added. A failed transaction answers 409.
- `PUT /api/admin/people/{userId}/placements` answers `courses_moving` while `moving`, and from `moved` on.
- After `moved`, `/api/me` and the person detail answer with empty `placements`.

## Part 2: `/api/classes` (courses function, `courses.view`)

The same 13 routes as `/api/courses`, with `/api/classes/{offeringId}` in place of
`/api/courses/{classId}/{yearId}`: list, one class, save, syllabus (read and save), pictures, week, add text, read and
save text, start upload, add document, document link. Bodies and limits are unchanged.

- List: `{classes: [{id, programName, yearName, termName, groupName?, title?, closed, mayEdit, summary?}]}`, ordered by
  term, program, year level, group, title. With `teaching=true`, only those with a teaching view; summaries when there
  are at most 40.
- One class: today's course reply, with `className` as the program's name, plus `termName`, `groupName?`, `title?`,
  `closed`, `description?`, and, **only with `teaching=true`**, `notes?`.
- Access is `classAccess` (D1). A change to a closed class by anyone but an administrator is 403. A class that is
  deleting, hidden by the switch, or not attached answers as today's routes do.

## The Switch, as Old Routes See It (part 2)

| `move` | `/api/courses` | Placement changes |
|--------|----------------|-------------------|
| none | as today | as today |
| `moving` | reading as today with `mayEdit` false; every write `courses_moving` | `courses_moving` |
| `moved` | the list is empty; every other route is 404 | `courses_moving` |
