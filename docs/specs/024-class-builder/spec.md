# Feature Specification: Class Builder

**Feature Branch**: `024-class-builder`

**Created**: 2027-01-01

**Status**: Ready for design. The owner answered every question on 2027-01-01 ([Clarifications](#clarifications)).

**Input**: The owner, 2027-01-01: "I want to restructure the classes in year levels section. I want these values, the
classes, the AA, the BA, the MA, and the year levels, to be like parts of selectors, like options, stored in the system.
And I will use them to build a class. So for example, if I wanted to make a 2027 fall class, I would create a class AA.
I would select the AA, then I would select the 2027 fall [...] and then I would give some basic course information, like
maybe who the teacher is, and just some other description about it, some notes about it [...] then I would save the
course, which would then show up for students that are attached to it. So that course would become an object that could
have people attached to it."

## In Short

| | Today | After |
|---|---|---|
| Lists | Classes, year levels | **Programs** (AA, BA, MA), **year levels**, **terms** (Fall 2027), and optional **groups** |
| A course | Exists by itself for every class and year level pair | A **class** that an administrator builds and saves |
| A person | Is placed in a class and year level | Is added to a class |
| Next year | Same course, same material | A new class with its own people and material |

"Program" is the new name for what the site calls a class today, so that "class" can mean the thing you build.

## Clarifications

### Session 2027-01-01

- Q: Does every class have a year level? → A: Yes.
- Q: Can two classes have the same program, year level and term? → A: Yes. Today the AA is one set of classes, all in
  one per term. Later another school may teach one, for example in Spanish, so there is a further, optional
  designator. It is "dynamic", and used only when needed. This spec calls it a **group**.
- Q: After a term, do students still see the class? → A: Yes, read only, until an administrator removes them.
- Q: Where does today's course material go? → A: Under AA, Fall 2026. AA, Spring 2027 will be created next, as the
  second semester of that class.
- Q: Are notes for staff only? → A: Yes.

## User Scenarios & Testing

### User Story 1 - Keep the option lists (P1)

An administrator adds, renames, orders, retires and deletes programs, year levels and terms.

1. **Given** the lists, **When** an administrator adds the term "Fall 2027", **Then** it can be chosen for a new class.
2. **Given** a retired value, **When** a class is built, **Then** it is not offered, and classes that use it still show it.
3. **Given** a value that any class uses, **When** an administrator tries to delete it, **Then** the delete is refused.

### User Story 2 - Build a class (P1)

An administrator picks a program, a year level and a term, then adds a title, teachers, a description and notes.

1. **Given** the three lists, **When** an administrator saves a class, **Then** it appears in the list of classes.
2. **Given** a saved class, **When** it is edited, **Then** its people and material stay with it.
3. **Given** several teachers chosen for one class, **When** each opens Teach, **Then** each sees it and can build its weeks.
4. **Given** a teacher, **When** they open Teach, **Then** they see only the classes they are a teacher of.

### User Story 3 - Attach people (P1)

1. **Given** a class, **When** an administrator adds a student, **Then** the student sees it in their courses.
2. **Given** a person's page, **When** an administrator adds a class there, **Then** the class's people include them.
3. **Given** a student removed from a class, **When** they next ask for any of it, **Then** they are refused.

### User Story 4 - Copy people from another class (P2)

An administrator setting up AA, Spring 2027 brings over the people of AA, Fall 2026 in one step.

1. **Given** a new class, **When** an administrator chooses "Copy people from another class" and picks one, **Then** they
   see who would be added, and nothing changes until they confirm.
2. **Given** they confirm, **Then** those teachers and students are attached to the new class, and stay in the old one.
3. **Given** someone already attached to the new class, **Then** they are left as they are, not added twice.

## Requirements

- **FR-001**: The system MUST keep four lists: programs, year levels, terms, and groups. Administrators add to them as
  needed. The group list starts empty, and while it is empty no screen asks for or shows a group.
- **FR-002**: A class MUST have one program, one year level, and one term. It MAY have a group, a title, a description,
  and notes. More than one class MAY have the same program, year level and term, told apart by group or title.
- **FR-003**: Notes MUST be shown only to administrators and the class's teachers. The description is shown to everyone
  in the class.
- **FR-004**: Only administrators MUST be able to create, change, or delete classes and list values, and to add or
  remove people.
- **FR-005**: Teachers and students MUST be attached to a class the same way, with which of the two they are. Only a
  person with the teacher role can be attached as a teacher.
- **FR-006**: The two views, a person's classes and a class's people, MUST never disagree.
- **FR-012**: An administrator MUST be able to assign several teachers to one class, and one teacher to several
  classes. Teach MUST list only the classes the signed-in teacher is assigned to.
- **FR-007**: Students MUST see only the classes they are attached to. The rules for who may read and change course
  material (spec 005, FR-011 to FR-015) stay, with "placed in" read as "attached to".
- **FR-008**: A class MAY be closed. Its people can then read it but not change it, until an
  administrator removes them.
- **FR-009**: A class with people attached MUST NOT be deleted. Deleting one removes its material, with the
  confirmation of spec 013.
- **FR-010**: Existing courses, their material, and where people are placed MUST survive the change: they become AA,
  Fall 2026 classes, each with the year level it has now.
- **FR-011**: Completions already recorded MUST stay as they are.

- **FR-013**: An administrator MUST be able to copy the people of one class into another, each as teacher or student as
  before. Anyone who may not be attached that way now, such as a suspended person or a teacher who no longer has the
  role, is left out and listed. Copying the same class again adds nobody twice. Only people are copied, not material.

### Access patterns and DynamoDB

You asked which way the attachment should point. **Recommendation: both ways**, as two small items written in one
transaction, so that one can never exist without the other.

| Item | Partition key | Sort key | Answers |
|---|---|---|---|
| Class | `LIST#OFFERING` | `<classId>` | All classes |
| Person's side | `PERSON#<userId>` | `CLASS#<classId>` | My classes; may this person open this class? |
| Class's side | `CLASS#<classId>` | `MEMBER#<userId>` | Who is in this class? |

- Each question is one query or read, strongly consistent, with no scan and no new index.
- A single item with an index for the other direction is the other choice. It is less code, but the index can lag, so
  someone just removed could still be listed.
- A list of people inside the class item is not advised: it has a size limit and concurrent edits collide.
- Names are read from the person, not copied onto the class's side, so a rename changes one item.

This replaces the key of every course (`COURSE#<classId>#<yearId>` and its files), so the `architect` makes a short
design and ADR before the plan.

### Out of Scope

Students enrolling themselves, grades, attendance, dates and rooms, copying material from an earlier class (a good
next step), and changes to fast tracks.

## Delivery

1. The term list, the renaming, and building a class.
2. Attaching people, copying them from another class, and courses shown from classes.
3. Moving the existing courses and placements over, and removing the old ones.

Parts 1 and 2 must not take access away from anyone before part 3 is done.

## Success Criteria

- **SC-001**: An administrator builds a Fall 2027 class and adds a teacher and a student in under 3 minutes.
- **SC-002**: The student sees it at their next page load.
- **SC-003**: After the move, everyone can open exactly what they could open before.

## Cost Impact

No new services. A few more small items in the same table: no visible change to the monthly cost.
