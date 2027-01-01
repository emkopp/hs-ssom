# Design: Class Builder

For [spec 024](spec.md). The decisions and their reasons are in
[ADR 0033](../../adr/0033-classes-memberships-and-moving-courses.md) (Proposed). This file gives the detail that the plan
needs. It relies on ADR 0019 (roles read on every request), 0020 (files), 0026 (production level), 0028 (restore), and the
delete flow of [spec 013](../013-class-cleanup/research.md).

Words: **program** is today's `class` list. **Offering** is a built class. Use `offeringId` in code, never `classId`.

## R1. Access patterns

| ID | Who | Reads or writes | How | Order |
|----|-----|-----------------|-----|-------|
| AP-1 | Member | Their classes | Query `PERSON#u`, sk begins `OFFERING#`; query `LIST#OFFERING` and lists | Term, program, year |
| AP-2 | Member | May I open this class? | Get profile, attachment, offering | None |
| AP-3 | Member | Outline, text, document | As today, under `COURSE#<offeringId>` | Teacher's order |
| AP-4 | Admin | All classes | Query `LIST#OFFERING` | Term, program, year, group, title |
| AP-5 | Admin | People of a class | Query `OFFERING#o`, then get each profile | Name |
| AP-6 | Admin | A person's classes | As AP-1 | As AP-1 |
| AP-7 | Admin | Add or remove one person | Transaction, R3 | None |
| AP-8 | Admin | Preview and copy people | AP-5 twice, then R4 | Name |
| AP-9 | Admin | Create or change a class | Transaction, R3 | None |
| AP-10 | Admin | May a list value or class be deleted? | Query `LIST#OFFERING`, or `OFFERING#o` | None |

All reads of the table are strongly consistent. No scan, no new index. Volumes are tens of classes and hundreds of people.

## R2. Items

People table:

| Item | pk | sk | Attributes |
|------|----|----|------------|
| Term, group | `LIST#TERM`, `LIST#GROUP` | `<id>` | `name`, `retired`, `order`, `deleting?` |
| Program, year level (unchanged) | `LIST#CLASS`, `LIST#YEAR` | `<id>` | Programs gain `order` |
| Offering | `LIST#OFFERING` | `<offeringId>` | `programId`, `yearId`, `termId`, `groupId?`, `title?`, `description?`, `notes?`, `closed`, `version`, `deleting?`, `from?` |
| Person's side | `PERSON#<userId>` | `OFFERING#<offeringId>` | `as`, `addedAt`, `addedBy` |
| Class's side | `OFFERING#<offeringId>` | `MEMBER#<userId>` | The same |
| Move switch | `SETTING#MOVE` | `MOVE` | `state`: `moving` or `moved` |

- This changes the key names in the spec's table (`CLASS#` to `OFFERING#`). The shape is the one it recommends.
- `byStatus`, `byQueue`, and `byEmail` are unchanged. None of the new items has their attributes. Profiles stay in
  `byStatus`; after the move their `placements` attribute is ignored.
- Description and notes: at most 2,000 characters each. Notes are left out of every answer except to administrators and
  the class's teachers.
- Courses table: `COURSE#<offeringId>` with `OUTLINE`, `SYLLABUS`, `TEXT#<id>`, `UPLOAD#<id>` as today. Files:
  `files/<offeringId>/<itemId>`. `pending/` is unchanged. One ID segment, against two for old keys.

## R3. Writes and consistency

**Attach or remove** is one transaction: profile (`version` + 1, on the version read), history entry (with the offering
ID and `as`), the two attachment items, the request key, and, when attaching, the guard on the offering (ADR 0033, 5):
the offering put back as read, if its `version` is the same and it has no `deleting`. The profile's version makes a role
change, a status change, and the 40-class count safe against each other.

- Attaching needs status `approved` and the role `as`. The same attachment again succeeds and changes nothing. Changing
  `as` is the same write.
- **Role change**: the same transaction deletes both items of each attachment whose `as` the person no longer holds.
- **Suspend** keeps attachments, as it keeps placements. **Retire** (owner's command) deletes all of them, and person
  deletion also removes both sides of any it finds.
- **Create or change an offering**: guard the program, year, term, and group entries (put back as read, if not retired
  and not `deleting`). An unchanged value that is retired stays allowed.
- **Delete a list value**: mark `deleting`, query `LIST#OFFERING`, and either delete it or take the mark off and refuse.
  The guard stops a class from taking it meanwhile. From part 3 a program or year delete has no material to remove.
- **Delete an offering**: only when closed and with nobody attached, by the flow of spec 013 in the class-delete
  function: mark, wait 10 s for saves under way, check `OFFERING#o` and the material again, delete `COURSE#o` and
  `files/o/`, then the item. The guard makes attaching during a delete impossible.

## R4. Copying people (FR-013)

1. **Preview** (`GET`, writes nothing): the source's people in three lists, to add, already there, and left out with the
   reason (not approved, role lost, at 40 classes, class full).
2. **Confirm** (`POST` with the source and the user IDs that were shown, at most 200): read each again, then write
   **20 people per transaction**: 4 items each (profile, history, two sides), plus the offering guard and, in the last
   one, the request key. At most 82 of 100 items. Transactions run one after another, because they share the guard.
3. A person keeps `as`. Someone already attached is skipped, whatever their `as`. Someone in the source but not shown is
   not added. The source is not changed. A closed source may be copied.
4. If a transaction fails (someone changed meanwhile), earlier ones stand. The answer is 409; pressing again adds only
   the rest.

200 people are about 400 reads and 10 transactions, inside the admin function's 5 s. The plan should test this size.

## R5. Access

One pure function in `packages/shared` replaces `courseAccess` after the move. An attachment counts only while the person
holds its `as` role and is approved.

| Who | Read | Teaching view (unopened weeks, notes) | Change material |
|-----|------|---------------------------------------|-----------------|
| Administrator | Every class | Every class | Every class |
| Attached as teacher | Yes | Yes | Unless closed |
| Attached as student | Yes | No | No |
| Support, not in a view | Every class | No | No |
| Anyone else | No | No | No |

During a support view the viewed member's attachments are used and nothing can be changed, as today. Teach lists the
classes with a teaching view, so a closed class stays, read only.

## R6. API outline (the plan writes the contract)

| Route | Function |
|-------|----------|
| `GET/PUT /api/admin/terms`, `/groups`, `DELETE .../{id}` | admin |
| `GET /api/admin/offerings`, `PUT .../{id}` | admin |
| `GET .../{id}/material`, `DELETE .../{id}` | class-delete |
| `GET .../{id}/people`, `PUT/DELETE .../{id}/people/{userId}` | admin |
| `GET/POST .../{id}/copy` | admin (`POST` body up to 16 KB) |
| `GET /api/admin/people/{userId}/classes` | admin |
| `GET /api/classes`, `/api/classes/{offeringId}/...` (as `/api/courses/{classId}/{yearId}/...`) | courses |

`/api/admin/classes` keeps meaning programs. New routes mean old pages and strict reply schemas are not disturbed.
Until part 3 the web app shows `/api/courses` and `/api/classes` together.

## R7. The move

**Parts.**

1. Terms, groups, renaming, building classes. Members see nothing new. A program or year level that an offering uses
   cannot be deleted; the old cascade stays for the rest.
2. Attaching, copying, `/api/classes`, and the switch. Old courses and placements work as before, so nobody loses access.
   Also the restore and person-deletion commands (below), and production level 4.
3. Two pull requests. First the move command. Then, after it has run on **both** environments, removal of the old routes,
   placement screens and code.

**What part 2 code does with the switch**

| Switch | Old courses and placements | Offerings that have `from` |
|--------|----------------------------|----------------------------|
| None | As today | Hidden |
| `moving` | Read only; placement changes refused (409) | Hidden |
| `moved` | Gone from every list and refused | Shown |

Offerings built by hand have no `from` and are always shown. After `moved`, `/api/me` and the person page answer with
empty `placements`; the screens read classes instead.

**The command** (`scripts/`, owner only, `dev` or `prod`):

1. **Dry run**, the default: for each pair that has material or placed people, shows program, year, and counts. Pairs with
   neither make no class. It expects every program to be AA; another is listed and asked about, and keeps its program. It
   stops if a hand-built class has the same program, year, and term Fall 2026.
2. After the owner types the environment's name: create the term "Fall 2026" if missing, set `moving`, wait 10 s.
3. For each pair: an offering with `from: {classId, yearId}` and an ID made from (program, year, term), so a rerun makes
   the same one. Clear what an earlier run left under its keys. Copy `OUTLINE`, `SYLLABUS`, `TEXT#` (not `UPLOAD#`) and
   every file. Attach each placed person, **suspended ones too**: `teacher` if they have that role, else `student`.
4. **Verify**: every item and file has an identical copy, and what each person can read and change is the same as before
   (SC-003). Any difference stops here; old courses stay readable.
5. Set `moved`.

A stopped run is run again. `undo` removes the switch, which restores the old courses at once. It refuses to copy while
`moved`, so a rerun cannot overwrite later work. **`tidy`**, some weeks later and asked for separately, deletes old
`COURSE#c#y` items and `files/c/y/`; after it there is no `undo`. Production's history then keeps them 31 more days.

**Order.** Release part 2 to dev, move dev and check it. Release part 2 to production, move production in a quiet hour,
and check it. Only then merge the removal. If the removal ever reaches an environment that was not moved, nothing is
lost: classes are missing until the command runs. The command must not depend on the released code.

**Other code that reads old keys**

| Code | Change, and when |
|------|------------------|
| `scripts/restore.ts` | Part 2. Attachments are part of a person's access: asked about with them, and both sides follow the one answer. Never write one side alone. Offerings, lists, and the switch restore as records. Count new course keys and files. Restoring to before a move brings back the old state, so run the move again if the removal is released |
| `data/person-delete.ts`, `retire` | Part 2, R3 |
| `data/class-delete.ts` | Parts 1 and 3 |
| `scripts/course.ts` | Part 3: loads into an offering |
| `infra/modules/analytics/queries`, `views.tf` | Part 3 (dev only) |
| Local tables seed, `test-users`, browser tests | With each part |

**Unaffected**: completions (same program and year IDs, names already copied), fast tracks and reading progress (no class
data), personal notes.

## R8. Infrastructure, IAM, cost, limits

- **OpenTofu**: new API routes, and `aws_lambda_permission` entries for `/api/classes` and the offering delete routes.
  No table, index, bucket, or function.
- **IAM**: no change to any function's policy or to the boundary. Check in integration tests that no transaction uses
  `ConditionCheck`; DynamoDB Local does not enforce IAM.
- **Cost (I.1)**: idle unchanged. Light load: a few extra small reads and writes, well under USD 0.01 a month. The move
  copies a few files once, and old and new are both stored until `tidy`: under USD 0.01.
- **Limits and failures**: 40 classes per person, 200 people per class. `LIST#OFFERING` is one partition, read whole:
  fine for hundreds of classes. Failed transactions answer 409 and are retried by the person. Reserved concurrency and
  the existing failure alarms stay.
- **Rollback**: part 1, release the previous version. Part 2, below level 4 is refused, so fix forward; before the move,
  old courses are untouched. Move, `undo`. Removal, release the part 2 version again.
