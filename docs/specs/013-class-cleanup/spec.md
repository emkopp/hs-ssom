# Feature Specification: Class Cleanup

**Feature Branch**: `013-class-cleanup`

**Created**: 2026-12-21

**Status**: Built, not released. The owner approved the page wording on 2026-12-21. Results are in
[verification.md](verification.md)

**Input**: User description: "i want to modify this spec to manage the deletions on the website and not
via script". It first asked for "owner-only commands to list classes and year levels and retire or delete
the ones ticked in a checklist file". The import of a course from a file is a separate, later spec.

## Clarifications

### Session 2026-12-21

- Q: Where are classes and year levels deleted? → A: On the website, not with a script
- Q: Who may permanently delete a class or year level on the website? → A: Every administrator, the same
  people who can retire one today
- Q: Can several be deleted at once? → A: No. One at a time, each with its own Delete button
- Q: Must an entry be retired before it can be deleted? → A: Yes. An active entry has Retire, and
  Delete appears only once it is retired

## User Scenarios & Testing *(mandatory)*

A **class** is a group such as a school year, a **year level** is a level such as AA, and a **course** is
the material of one class at one year level. An **administrator** already adds, renames, retires, and
restores both on the page **Classes and year levels**. This spec adds deleting.

### User Story 1 - Delete a class for good (Priority: P1)

On production, "nothing is left" is true only after the history expires: for 30 days the owner can restore
everything to a time before the delete ([spec 014](../014-production/spec.md)).

An administrator opens **Classes and year levels**, retires a test class that should never have existed,
and then deletes it. The page shows exactly what will be lost and asks for a typed confirmation. The class and all its
material are then gone.

**Why this priority**: Dev is to be cleared of its present classes, and today a class can only be retired.

**Independent Test**: With two retired classes that both have weeks, texts, a syllabus, pictures, and documents,
delete one. Nothing of it is left, and the other is unchanged.

**Acceptance Scenarios**:

1. **Given** a retired class in which no one is placed, **When** an administrator chooses to delete it, **Then**
   the page shows how many weeks, texts, and files will be lost and says that this cannot be undone, and
   nothing has changed yet.
2. **Given** that confirmation, **When** the administrator types what it asks and confirms, **Then** the
   class and its courses at every year level are gone: outlines, texts, syllabus, documents, and pictures.
3. **Given** that confirmation, **When** the administrator cancels or types something else, **Then**
   nothing changes.
4. **Given** a retired class in which 3 people are placed, **When** an administrator chooses to delete it, **Then**
   it is refused with "3 people are placed here", and nothing changes.
5. **Given** someone who is not an administrator, **When** they try to delete a class in any way, **Then**
   it is refused. A support person sees the lists, as today, with no way to delete.
6. **Given** an active class, **When** an administrator looks at it, **Then** it has no Delete button. Once
   they retire it, the button appears. After a restore, it is gone again.

---

### User Story 2 - Delete a year level for good (Priority: P2)

An administrator deletes a year level that is no longer used, in the same way.

**Why this priority**: The same need, but year levels are few and rarely wrong.

**Independent Test**: With two year levels in two classes, delete one level. Its courses are gone in both
classes, and the classes and the other level's courses are unchanged.

**Acceptance Scenarios**:

1. **Given** a retired year level in which no one is placed, **When** an administrator deletes it and confirms,
   **Then** the year level and its courses in every class are gone, and the classes stay.
2. **Given** a retired year level in which people are placed, **When** an administrator chooses to delete it,
   **Then** it is refused as in Story 1.

### Edge Cases

- **It changed after the confirmation was shown**: if the entry was renamed, restored, or given material or
  people, the delete is refused, and the page shows the new state.
- **A delete is sent for an active entry**, for example from an old page: refused, and nothing changes.
- **Someone was being placed just as the entry was retired**: people are counted again before anything is
  lost. If someone is found, the delete is refused and nothing is lost.
- **The delete stops halfway**: the entry stays in the list, retired, and the page says that it was not
  finished. Deleting it again removes the rest.
- **The page is closed or loses its connection during a delete**: the same, or the delete is complete.
- **Two administrators delete the same entry**: it is deleted once. The second is told that it is gone.
- **A member has the course open while it is deleted**: their next request finds nothing, as for any course
  that does not exist.
- **A teacher saves to the course while it is deleted**: nothing they saved is left behind.

## Requirements *(mandatory)*

### Functional Requirements

**Choosing**

- **FR-001**: The page **Classes and year levels** MUST show administrators a **Delete** button on each
  retired class and year level, and none on an active one. Each delete is for one entry, with its own
  confirmation.
- **FR-002**: Before a delete, the page MUST show the entry's name, how many weeks, texts, and files will be
  lost, and that this cannot be undone.
- **FR-003**: Nothing MUST change until the administrator has typed the word "delete" and confirmed. Cancel,
  Escape, or anything else typed MUST change nothing.

**Deleting**

- **FR-004**: A delete MUST be refused while anyone is placed in the entry, whatever that person's status.
  The message MUST give the number of people and no names or addresses.
- **FR-005**: A delete MUST be refused if the entry no longer matches what the confirmation showed.
- **FR-006**: Deleting MUST remove the entry and all material of its courses, including files that no outline
  mentions any more. The entry itself MUST go last, so that a stopped delete is still listed and can be
  finished.
- **FR-007**: The service MUST refuse to delete an active entry. It MUST make sure, after the entry was
  retired and before anything is lost, that no placement made at that moment was missed.
- **FR-008**: Nothing of any other class or year level MUST change.
- **FR-009**: Sending the same delete twice MUST NOT do more than sending it once.
- **FR-010**: The page MUST show that a delete is running, and then whether it is done, refused, or not
  finished, with what to do next.

**Safety**

- **FR-011**: Only an approved person with the administrator role MUST be able to delete. The service MUST
  check this for each request, and MUST refuse when anything is unknown.
- **FR-012**: The right to delete a class's material MUST be given only to the part of the service that does
  it, and MUST reach nothing but courses and their files.
- **FR-013**: Each delete MUST leave a record of who did it, when, and to which entry, by ID. Records, logs,
  and error messages MUST NOT hold names, course text, or file names.
- **FR-014**: The new parts of the page MUST be usable by keyboard and screen reader and on a narrow screen,
  as the rest of the site.

### Out of Scope

A script or checklist file; importing a course from a file; undoing a delete; deleting several
entries at once; removing people's placements from this page; deleting one course, week, or syllabus.

### Access Patterns

| # | Who | Operation | How often | Size |
|---|-----|-----------|-----------|------|
| AP-1 | Administrator | Counts the people placed in one entry | Before each delete, and during it | Hundreds of people |
| AP-2 | Administrator | Counts the material of one entry's courses | Before each delete | Tens of courses |
| AP-3 | Administrator | Deletes an entry with its courses and files | A few times a year | Up to hundreds of items and files |
| AP-4 | Service | Records a delete | With AP-3 | One record |

### Key Entities

- **Class**, **Year level**: entries with a name that are active or retired (spec 004). Until now they were
  never deleted.
- **Course**: the outline, texts, syllabus, documents, and pictures of one class at one year level (specs
  005 and 010).
- **Placement**: puts a person in one class at one year level (spec 004). Never changed here.
- **Delete record**: who deleted which entry, and when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An administrator deletes a class in under 1 minute, without leaving the page.
- **SC-002**: After a delete, 0 items and 0 files of that entry's courses are left, and 100% of the others'
  are unchanged.
- **SC-003**: In 100% of tests with an unconfirmed, outdated, or unauthorized delete, nothing is lost.
- **SC-004**: 0 entries with a placed person are deleted.
- **SC-005**: A delete stopped at any step is finished by deleting the entry again.

## Cost Impact

No new service. A few hundred reads and deletes each time, inside the free allowance. Expected added
monthly cost: USD 0 at idle and at light load.

## Assumptions

- "Delete" is permanent, as the owner chose on 2026-12-20, and is refused while people are placed, as the
  owner chose on 2026-12-21. An administrator takes people out on their pages first.
- The confirmation asks for the word "delete" and not the entry's name, because names can hold
  characters that are hard to type, such as the dash in a school year.
- Retiring and restoring stay as they are on the page. Retiring closes an entry to new placements.
- Files have no older versions, so a deleted file cannot be brought back. Database items could be recovered
  from the backups for a limited time, but only by restoring a whole table.
- The daily analytics copies (spec 009) keep what they already hold until they expire, up to 30 days.
- New page wording is approved by the owner before it is built.

## Dependencies

- Spec 004: classes, year levels, placements, and the administrator role. This spec ends its rule that
  entries are never deleted.
- Specs 005 and 010: what a course is made of.
- Constitution II.6: agents test locally and delete nothing on dev.

## Delivery

One pull request and one release. The owner applies one bootstrap update in between (plan.md).
