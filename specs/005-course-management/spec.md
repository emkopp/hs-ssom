# Feature Specification: Teacher Course Management

**Feature Branch**: `005-course-management`

**Created**: 2026-12-08

**Status**: Built and released to dev in 4 pull requests, not yet closed. Open: the owner's
checks on dev ([record](verification.md#open-checks)) and the month's cost check (SC-006).

**Input**: User description: "Spec 005: teacher course management, kept deliberately simple.
Once an administrator has set up a class and year level and placed a teacher in it (spec 004),
that teacher can build the course for it, and the students placed there can read it." The full
description gave the course, content, access, limit, out-of-scope, and delivery rules that are
set out below.

## Clarifications

### Session 2026-12-08

- Q: May one person teach one course and study another? → A: No. Anyone with the teacher role
  can edit every course they are placed in.
- Q: What can support read when not viewing as a particular person? → A: Every course, look only.
  A student or teacher role view shows no course.

## User Scenarios & Testing *(mandatory)*

A **course** belongs to one class and year level. It is a list of **sections**, and each section
holds **items**: documents and written text. "Placed" means given that class and year level by an
administrator (spec 004).

### User Story 1 - Build the outline, and read it (Priority: P1)

A teacher opens the course for a class and year they are placed in and sets out its sections,
such as "Weeks 1 and 2". Students placed there see the same outline.

**Why this priority**: It is the frame everything else goes in, and it proves the access rules.

**Independent Test**: As a placed teacher, add, rename, reorder, and delete sections; as a placed
student, see them; as anyone else, be refused.

**Acceptance Scenarios**:

1. **Given** a placed teacher, **When** they open their courses, **Then** each class and year they
   are placed in has one course, empty until someone adds to it.
2. **Given** a course, **When** a teacher adds, renames, reorders, or deletes a section, **Then**
   every teacher and student of that course sees the change when they next open it.
3. **Given** a course with 25 sections, **When** a teacher adds another, **Then** it is refused
   with a clear message.
4. **Given** a placed student, **When** they open the course, **Then** they can read it and are
   offered no way to change it, and a change sent without the screen is refused.
5. **Given** a guest, a waiting person, or a student or teacher placed elsewhere, **When** they
   ask for the course by any route, **Then** they are refused.

---

### User Story 2 - Write text in a section (Priority: P2)

A teacher writes text in an editor, or pastes it from a word processor or web page, and students
read it with its basic formatting.

**Why this priority**: It gives students something to read, without file handling.

**Independent Test**: Write and paste formatted text, save it, and read it as a student.

**Acceptance Scenarios**:

1. **Given** a teacher in a section, **When** they write text with headings, bold, italic, lists,
   links, and a table and save it, **Then** students see it with that formatting.
2. **Given** pasted content holding images, media, scripts, forms, or styling, **When** it is
   saved, **Then** only the basic formatting and the words remain.
3. **Given** unsafe content sent without the editor, **When** it is saved, **Then** the service
   removes or refuses it, and nothing in it ever runs for a reader.
4. **Given** two teachers editing the same text, **When** the second saves after the first,
   **Then** the second is told, nothing is overwritten, and their writing stays on screen.

---

### User Story 3 - Share documents (Priority: P3)

A teacher adds a PDF or Word document to a section. Students read PDFs in the page or download
them, and download Word documents.

**Why this priority**: Lesson plans and readings mostly exist as files already.

**Independent Test**: Add a PDF and a Word document, then read and download them as a student, and
fail to get either one without access.

**Acceptance Scenarios**:

1. **Given** a teacher in a section, **When** they add a PDF or .docx file of 10 MB or less,
   **Then** it appears as an item with a name they can change.
2. **Given** another file type, a file whose content does not match its type, or a file over
   10 MB, **When** they add it, **Then** it is refused with a clear message and nothing is kept.
3. **Given** a student of the course, **When** they open a PDF, **Then** they can read it in the
   page and download it; a Word document is offered for download only.
4. **Given** a link or address for a file, **When** someone without access uses it, **Then** they
   get nothing. A link given to a member stops working shortly afterwards.
5. **Given** a teacher, **When** they delete a document, **Then** it can no longer be reached.

---

### User Story 4 - Administer and support any course (Priority: P4)

Administrators open and edit every course. Support can look, under spec 004's view rules.

**Why this priority**: Oversight and help; the course works without it.

**Independent Test**: As an administrator, edit a course they are not placed in; as support, view
as a student of it and confirm nothing can be changed.

**Acceptance Scenarios**:

1. **Given** an administrator, **When** they open the courses, **Then** every class and year
   level pair is available to read and edit.
2. **Given** support viewing as a member, **When** they open that member's course, **Then** they
   see what the member would, and every change is refused.
3. **Given** support not in a view, **When** they open the courses, **Then** they can read every
   course and can never change anything.
4. **Given** support viewing as the student or teacher role, **When** they open the courses,
   **Then** there are none.

### Edge Cases

- A person's placement or role is removed, or they are suspended, while a course is open: the next
  request is refused. The course material stays.
- A class or year level is retired: its courses stay available to those who still hold that
  placement and to administrators.
- A student is moved to another class or year: they see the new course and no longer the old one.
- A section with items is deleted: the teacher is warned, and the items go with it.
- Two teachers reorder, rename, or delete at once: the later request is refused if it was made
  from an outdated view, and the teacher sees the current course.
- A file upload is interrupted: no half item appears.
- A section already holds 20 items: adding another is refused.
- Files with the same name: both are kept as separate items.
- A link in written text points somewhere unsafe, such as a script address: it is removed.
- A course has no sections, or a section has no items: the page says so.

## Requirements *(mandatory)*

### Functional Requirements

**Courses and sections**

- **FR-001**: There MUST be exactly one course for each class and year level pair, shared by all
  teachers placed there. No one has to create it first.
- **FR-002**: A course MUST be an ordered list of at most 25 named sections, which editors can
  add, rename, reorder, and delete.
- **FR-003**: A section MUST be an ordered list of at most 20 items, each a document or a text,
  each with a title, which editors can add, retitle, reorder, and delete.
- **FR-004**: Deleting a section or item MUST ask for confirmation and is permanent.
- **FR-005**: A change made from an outdated view MUST be refused without overwriting anything.

**Written text**

- **FR-006**: Editors MUST be able to write and paste text with headings, bold, italic, bulleted
  and numbered lists, links, and tables.
- **FR-007**: The service MUST remove everything else, including images, embedded media, scripts,
  styling, and unsafe link addresses, before saving. The screen MUST also show saved text safely.
- **FR-008**: One text item MUST be limited in size; the limit is stated on screen when reached.

**Documents**

- **FR-009**: Only PDF and .docx files up to 10 MB MUST be accepted, checked by the service by
  content as well as by name.
- **FR-010**: Members MUST be able to read PDFs in the page and download them. Word documents are
  download only.

**Access**

- **FR-011**: The service MUST apply this to every request, whatever the screen shows:

  | Who | Their course | Other courses |
  |-----|--------------|---------------|
  | Teacher placed there | Read and edit | None |
  | Student placed there | Read | None |
  | Administrator | Read and edit | Read and edit |
  | Support | Look only | Look only (FR-013) |
  | Guest, waiting, declined, suspended, signed out | None | None |

- **FR-012**: A person teaches or studies, not both at once for different courses: anyone with
  the teacher role may edit every course they are placed in. Placements stay as in spec 004.
- **FR-013**: Support, when not in a view, MUST be able to read every course and change none. A
  student or teacher role view has no placement, so it shows no course; to see what a member sees,
  support views as that person.
- **FR-014**: During a support view, support MUST see only what the viewed member or role may see,
  and every change MUST be refused.
- **FR-015**: Course material MUST never be publicly readable. It MUST be reached only through the
  website by signed-in members, and kept in the site's own private storage.
- **FR-016**: Logs and error messages MUST NOT contain course text, file contents, or file names.

**Pages**

- **FR-017**: Members who have courses MUST find them from the site's header.
- **FR-018**: New page wording MUST be approved by the owner, and pages MUST follow the site's
  brand style and work on a narrow screen.

### Delivery Constraints

Set by the owner. The plan and tasks MUST follow them.

- **DC-001**: The whole basic feature ships in **no more than 5 pull requests in total**,
  including these documents, verification records, and follow-ups. There are no record-only pull
  requests.
- **DC-002**: Each pull request is large: a deployable, demonstrable slice with its screens, API,
  data, infrastructure, and tests together.
- **DC-003**: Tasks are grouped coarsely, one block for each pull request, so that a block can be
  built in one pass, without many small tasks or checkpoints inside it.
- **DC-004**: Work stops only at a pull request boundary, or for a decision that is truly the
  owner's, or where the constitution requires a human.
- **DC-005**: If the feature cannot fit, planning MUST say so and propose what to cut. It MUST NOT
  add pull requests.

A release can only be recorded after it happens, so each record travels in the next pull request.
The plan therefore aims for at most 4 feature slices and keeps the fifth for fixes and the last
records.

### Access Patterns

Required by the constitution (IV.1) before any data design.

| ID | Who | Reads or writes what | How often | Filter | Sort order |
|----|-----|----------------------|-----------|--------|------------|
| AP-1 | Member | Reads which courses they have | About 500 a month | Their placements | Class, then year |
| AP-2 | Member | Reads a course's sections and item titles | About 2,000 a month | One class and year | Teacher's order |
| AP-3 | Member | Reads one text | About 2,000 a month | One item | None |
| AP-4 | Member | Opens or downloads one document | About 1,000 a month | One item | None |
| AP-5 | Editor | Adds, renames, reorders, deletes sections and items | About 300 a month | One course | None |
| AP-6 | Editor | Saves one text | About 200 a month | One item | None |
| AP-7 | Editor | Adds one document | About 100 a month | One section | None |
| AP-8 | Administrator | Reads all courses | About 50 a month | None | Class, then year |

### Key Entities

- **Course**: The material for one class and year level.
- **Section**: A named, ordered part of a course.
- **Item**: A titled, ordered part of a section: either a text or a document.
- **Text**: Safe formatted writing.
- **Document**: A stored PDF or Word file, with its name, type, and size.

### Out of Scope

Showing Word documents in the page; grades, assignments, submissions, quizzes; comments,
notifications, calendars; search; version history; draft and publish; copying a course to another
class; other file types, including .doc; images; and the prod environment.

## Cost Impact

Planning targets, **not a checked price estimate**; the plan confirms them (I.1).

**Billable dimensions touched**: requests and processing time; reads, writes, and storage of
course records; storage, requests, and download traffic for files; operating logs and alarms.

| Scenario | Target expected cost per month |
|----------|--------------------------------|
| Idle, with up to 1 GB of material | Under USD 0.10 before any credits |
| Light load: up to 50 people and the volumes above | Under USD 1 before any credits |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher can add a section with one text and one document in under 3 minutes.
- **SC-002**: A student can reach and open a reading in under 30 seconds from signing in.
- **SC-003**: In tests of every kind of person against every course action, 100% of results match
  the access table, including requests made without the screen.
- **SC-004**: In tests with hostile pasted and submitted content, nothing runs or loads for a
  reader.
- **SC-005**: No course file or text can be obtained without signing in.
- **SC-006**: Cost before credits stays at or below USD 1 for the month.
- **SC-007**: The feature is delivered in 5 pull requests or fewer.

## Assumptions

- Dev only. Material entered is test or practice material that the owner can afford to lose; it is
  removed by a teardown. Keeping real material safely is decided with prod.
- Teachers and administrators are trusted. Files are checked for type and size, not scanned for
  malicious content.
- Items can be reordered within a section, not moved between sections.
- To change a document, a teacher deletes it and adds the new one.
- A document's title starts as its file name.
- Reordering uses up and down controls rather than dragging.
- Readers see the saved state at once. There is no publishing step and no history of changes.

## Dependencies

- Spec 004: roles, class and year lists, placements, and support views.
- Spec 003: brand style. Reading PDFs and receiving files may need a change to the site's browser
  security rules, which spec 003 left unchanged; the plan states any change.
- A rich text editor and a way to make pasted content safe. Adding either needs the owner's
  approval as the constitution requires (III.5), decided in planning.
