# Feature Specification: Teach and Weeks

**Feature Branch**: `010-teach-and-weeks`

**Created**: 2026-12-19

**Status**: Built and on dev since 2026-12-20. The cost after a full month (T029) is still to be compared

**Input**: User description: "I want a full redesign of the teacher modification of the courses. It
needs to be separate from the student view. I want more rich text controls for the teacher to build
the UX for the class. The ability to add weeks. I give permission to use a bit of creativity and
research to design the teacher class management section. They should be able to have a syllabus,
section weeks navigation, and weekly view that shows current week. The teacher should be able to
open a week when the class opens for a week." Added on 2026-12-19, after seeing the mockup: "The
design works, add pictures and tables to the spec. I would like them to be able to add YouTube
links, maybe an iframe or whatever the common method of embedding YouTube."

**Design**: [clickable mockup](../../docs/design/mockups/teach-and-weeks.html) (open it in a
browser). It shows the proposed screens and wording; where it differs from this document, this
document is right.

| Teacher, before opening a week | Student |
|---|---|
| ![Teacher's week page: the list of weeks on the left, and on the right Week 4 with an "Open Week 4" button above its content](../../docs/design/mockups/teach-week.png) | ![Student's page: the same list of weeks, with Week 3 marked "This week" and its content shown on one page](../../docs/design/mockups/student-week.png) |

## Clarifications

### Session 2026-12-19

- Q: Does the design work? → A: Yes.
- Q: Should teachers be able to add pictures, video, or tables? → A: All three. Video means videos
  on YouTube, played in the page. The owner was told that pictures and video need a change to the
  site's browser security rules; FR-029 sets its limits.

## User Scenarios & Testing *(mandatory)*

Each class and year level has one **course** (spec 005). Its sections become **weeks**. A week has
a name, an optional topic and date, and a page of texts and documents. A week is **open** when
students can see its page. One open week is **this week**. "Placed" means given that class and year
level by an administrator (spec 004).

### User Story 1 - Prepare weeks and open them (Priority: P1)

A teacher goes to **Teach**, a part of the site students do not have. They add weeks, prepare
each one out of students' sight, and open a week when the class reaches it.

**Why this priority**: It is the heart of the request. It separates teaching from reading, and
gives the teacher control of when students see a week.

**Independent Test**: As a placed teacher, add three weeks and fill one. As a placed student,
confirm that its content cannot be reached by any route. Open it, and confirm the student sees it.

**Acceptance Scenarios**:

1. **Given** a teacher, **When** they open Teach, **Then** they see each class they teach, how many
   of its weeks are open, and which is this week.
2. **Given** a class, **When** the teacher adds several weeks at once with a first date, **Then**
   the weeks are named in order, dated seven days apart, and not open.
3. **Given** a week that is not open, **When** the teacher adds texts and documents to it, **Then**
   students see only its name, topic, and date, and any request for its content is refused.
4. **Given** that week, **When** the teacher opens it, **Then** students can read it when they next
   load the course, and it is this week.
5. **Given** an open week, **When** the teacher closes it, **Then** students can no longer reach
   its content, and nothing in it is lost.
6. **Given** a teacher, **When** they choose to see the class as a student, **Then** they see
   exactly what a student sees, with nothing to edit.

---

### User Story 2 - Follow the class week by week (Priority: P1)

A student opens their course and lands on this week: everything for it on one page. A list of weeks
beside it takes them to any other open week.

**Why this priority**: The weeks only help if students can find where the class is. It ships with
story 1, because opening a week means nothing without it.

**Independent Test**: As a student of a course with open and unopened weeks, sign in, open the
course, and confirm that this week appears first and that only open weeks can be opened.

**Acceptance Scenarios**:

1. **Given** a course with open weeks, **When** a student opens it, **Then** this week is shown
   first and is marked "This week" in words, both on the page and in the list.
2. **Given** a week's page, **When** the student reads it, **Then** its texts are shown in full,
   in the teacher's order, with its documents among them.
3. **Given** the list of weeks, **When** the student looks at an unopened week, **Then** it says
   "Not open yet", with its date if it has one, and cannot be opened.
4. **Given** a course with no open week, **When** a student opens it, **Then** the syllabus is shown
   if it is open, and otherwise a message that the class has not started yet.
5. **Given** a phone, **When** the student opens the course, **Then** the list of weeks folds away
   above the page and opens with one press.

---

### User Story 3 - Build a richer page (Priority: P2)

A teacher writes a week's texts with more than basic formatting, so that the page guides students:
what to read, what to do, what to remember.

**Why this priority**: It makes pages clearer, but weeks are useful with today's formatting.

**Independent Test**: Use every control in one text, save it, and confirm that a student sees the
same result and that hostile content is still removed.

**Acceptance Scenarios**:

1. **Given** a teacher writing a text, **When** they use any control in FR-016 and save, **Then**
   students see the text as it looked in the editor.
2. **Given** a teacher using only a keyboard, **When** they write a text, **Then** they can reach
   and use every control, and leave the editor.
3. **Given** writing that is not saved, **When** the teacher leaves the page, **Then** they are
   warned first.
4. **Given** content sent without the editor, **When** it holds anything outside FR-016, **Then**
   it is refused or removed, as today.

---

### User Story 4 - Publish a syllabus (Priority: P3)

A teacher writes a syllabus for the class. Below it, the site lists the weeks with their topics and
dates, so the schedule never has to be typed twice.

**Why this priority**: Valuable at the start of a class, and independent of the weekly work.

**Independent Test**: Write a syllabus, confirm students cannot see it, open it, and confirm that
they can, with a schedule that matches the weeks.

**Acceptance Scenarios**:

1. **Given** a course without a syllabus, **When** the teacher starts one, **Then** it begins with
   suggested headings that they can change or delete.
2. **Given** a syllabus that is not open, **When** a student looks for it, **Then** it is not
   listed, and asking for it is refused.
3. **Given** an open syllabus, **When** a student reads it, **Then** the schedule below it lists
   every week's name, topic, and date, with links to the open ones.

---

### User Story 5 - Add pictures, tables, and videos (Priority: P3)

A teacher puts pictures, tables, and YouTube videos among the words of a text or the syllabus, and
students see them there.

**Why this priority**: It makes pages richer, but it needs the editor of story 3 and a careful
change to the browser security rules, so it is best added on its own.

**Independent Test**: Add one of each to a text in a week that is not open. Open the week, and
confirm that a student sees the picture and table and can play the video. Close it, and confirm
that the picture can no longer be reached.

**Acceptance Scenarios**:

1. **Given** a teacher writing a text, **When** they add a picture from their device and describe
   it, **Then** it appears where they were writing, and students see it there, fitted to their
   screen.
2. **Given** a file that is not an accepted picture, or is too large, **When** they add it,
   **Then** it is refused with a clear message and nothing is kept.
3. **Given** a photo that holds the place where it was taken, **When** it is added, **Then** what
   students receive does not hold it.
4. **Given** a teacher writing a text, **When** they add a table, **Then** they can type in it, and
   add and delete rows and columns, with the keyboard alone if they wish.
5. **Given** a teacher, **When** they paste the address of a YouTube video, in any of the usual
   forms, and give it a title, **Then** it appears in the text as a video.
6. **Given** an address that is not a single YouTube video, **When** they add it, **Then** it is
   refused with a clear message.
7. **Given** a student reading a text with a video, **When** they have not pressed Play, **Then**
   nothing has been requested from YouTube. **When** they press it, **Then** it plays in the page.

### Edge Cases

- **Courses that exist today**: every section becomes an open week with its name, order, and
  content unchanged, so students lose nothing on release day. The last one is this week until the
  teacher chooses.
- This week is closed or deleted: the last open week in the list becomes this week.
- Weeks are opened out of order, or an earlier one is opened again: the one just opened is this
  week. The teacher can choose any other open week instead.
- Weeks are moved: dates and names stay with their week. The site does not renumber or redate them.
- A student has a week open on screen when it is closed: their next request is refused with a clear
  message. A document link they already hold stops working within five minutes, as today.
- Two teachers change a course at once: the later change is refused, nothing is overwritten, and
  any writing stays on screen.
- A saved text holds an old table: one of plain words can now be edited. One with joined cells, or with
  formatting inside its cells, is kept exactly as it is, but can only be deleted.
- A wide table on a phone: the table scrolls sideways by itself, not the page.
- A picture is pasted in with text from elsewhere: it is left out, and the teacher is told to add
  it with the picture control.
- A picture is removed from a text, or its text or week is deleted: the picture is deleted too. One
  that was added but never saved does not stay for long.
- A video is later removed, made private, or barred from other sites by its owner: YouTube's own
  message shows in its place. A link under the video opens it on YouTube.
- YouTube is blocked or cannot be reached: the rest of the page works.
- A link saved earlier to a single text or document still leads to it, if its week is open.
- An open week with nothing in it: the teacher may open it, and students are told it is empty.
- A teacher who has no placement sees in Teach that they have no classes yet.

## Requirements *(mandatory)*

### Functional Requirements

**Two separate places**

- **FR-001**: Teachers and administrators MUST manage classes in a part of the site called Teach,
  reached from the header and offered only to them. All editing MUST happen there.
- **FR-002**: Courses MUST become a reading view only, the same for everyone who opens it, with no
  editing controls.
- **FR-003**: Teach MUST list the person's classes, each with its number of open weeks and this
  week, and a way to the next unopened week.
- **FR-004**: In a class, Teach MUST let the person see it exactly as a student does, marked as a
  preview, and go back to where they were.

**Weeks**

- **FR-005**: A course MUST be an ordered list of at most 40 weeks, each with a name, an optional
  topic, and an optional date. Editors can add, change, reorder, and delete them.
- **FR-006**: Editors MUST be able to add several weeks in one step, with names in order and, if a
  first date is given, dates one step apart: every week, every 2 weeks, or every month, as the class
  meets ([spec 012](../012-week-cadence/spec.md), FR-003). New weeks MUST NOT be open.
- **FR-007**: A week's page MUST be an ordered list of at most 20 texts and documents, under the
  rules of specs 005 and 007.
- **FR-008**: Editors MUST be able to open and close a week in one step. Opening it MUST make it
  this week. Weeks MUST NOT open by themselves: a date is for information only.
- **FR-009**: At most one week is this week, and it MUST be open. Editors MUST be able to choose
  any open week. If none is chosen, it is the last open week in the list.
- **FR-010**: Each week's state MUST be shown in words, not by color or shape alone.

**What students see**

- **FR-011**: The service MUST withhold the content of an unopened week from everyone who may only
  read the course, whatever the screen shows. This covers its texts, its documents, and their
  titles. Its name, topic, and date are shown.
- **FR-012**: A course MUST open on this week, showing its texts in full and its documents on one
  page.
- **FR-013**: The syllabus and every week MUST be reachable from one list that stays with the page
  on wide screens and folds away on narrow ones.

**Syllabus**

- **FR-014**: Each course MUST have at most one syllabus: a text with the same controls as any
  other, which editors open and close like a week. While closed it MUST be withheld as in FR-011.
- **FR-015**: The syllabus page MUST end with a schedule made from the weeks.

**Writing**

- **FR-016**: The editor, for texts and the syllabus, MUST offer: undo and redo; three levels of
  heading; bold, italic, underline, and highlight; bulleted and numbered lists, moved in and out;
  left and center alignment; quotes; boxes labeled Scripture, Key point, and To do; a dividing line; links;
  clearing of formatting; and pictures, tables, and videos as set out below.
- **FR-017**: Anything else MUST be refused or removed by the service, and shown safely, as in spec
  005 (FR-007). Colors and sizes come from the brand style and cannot be chosen freely. The site's
  browser security rules MUST NOT be loosened beyond FR-029.
- **FR-018**: Every control MUST have a name and work by keyboard, and the editor MUST warn before
  unsaved writing is lost.

**Pictures, tables, and videos**

- **FR-025**: Editors MUST be able to add JPEG, PNG, and WebP pictures of up to 10 MB, at most 10 in
  a text. The service MUST check them by content as well as by name. Each MUST have a description
  for people who cannot see it, or be marked as decoration.
- **FR-026**: Pictures MUST be as private as documents: kept in the site's own storage, withheld as
  in FR-011, and never publicly readable. They MUST be made smaller for the screen where that helps,
  and details such as where a photo was taken MUST be removed before students receive them.
- **FR-027**: Editors MUST be able to add a table of up to 20 rows and 8 columns, whose first row is
  its headings, and add and delete its rows and columns. Cells hold words and line breaks, without other
  formatting.
- **FR-028**: Editors MUST be able to add a YouTube video by its address, with a title. The service
  MUST keep only which video it is and where it starts, never an address or code to run. Videos MUST
  play in the page through YouTube's own player in its privacy-enhanced mode, and nothing MUST be
  requested from YouTube until the reader presses Play. The title and a link to the video on YouTube
  MUST always show.
- **FR-029**: The browser security rules MUST be changed only to let pages show pictures from the
  site's own private storage, and to let YouTube's privacy-enhanced player, and no other site,
  appear inside a page. The player, and nothing else, MAY be told this site's address, which YouTube
  requires, but not which page the reader is on. YouTube's scripts MUST NOT run as part of the
  site's own pages. No other site may be embedded, and other sites still cannot embed this one.
- **FR-030**: The privacy page MUST say, in words the owner approves, that playing a video connects
  the reader to YouTube.

**Access**

- **FR-019**: Spec 005's access table stands, with unopened content added:

  | Who | Open weeks and syllabus | Unopened content | Change |
  |-----|-------------------------|------------------|--------|
  | Teacher placed there | Yes | Yes | Yes |
  | Administrator | Yes | Yes | Yes |
  | Student placed there | Yes | No | No |
  | Support, not in a view | Yes | No | No |
  | Support viewing as a member | As that member | As that member | No |
  | Everyone else | No | No | No |

- **FR-020**: A change made from an outdated view MUST be refused without overwriting anything, and
  repeating a request MUST NOT apply it twice.
- **FR-021**: Logs and error messages MUST NOT contain names, topics, text, or file names from a
  course.

**Pages and data**

- **FR-022**: Existing courses MUST keep all their content, and their sections MUST be open weeks.
- **FR-023**: New page wording MUST be approved by the owner. Pages MUST follow the brand style,
  meet WCAG 2.2 AA, and work on a narrow screen.
- **FR-024**: The saved analytics queries and views (spec 009) MUST include the new fields and keep
  working on copies made before this feature.

### Access Patterns

Required by the constitution (IV.1) before any data design. Volumes are planning guesses.

| ID | Who | Reads or writes what | How often | Filter | Sort order |
|----|-----|----------------------|-----------|--------|------------|
| AP-1 | Editor | Reads their classes, with open weeks and this week | About 200 a month | Their placements | Class, then year |
| AP-2 | Member | Reads a course's list of weeks | About 2,000 a month | One course | Teacher's order |
| AP-3 | Member | Reads one week: all its texts and its list of documents | About 3,000 a month | One week | Teacher's order |
| AP-4 | Member | Opens one document | About 1,000 a month | One item | None |
| AP-5 | Editor | Adds, changes, reorders, deletes, opens, or closes weeks and items | About 400 a month | One course | None |
| AP-6 | Editor | Saves one text | About 300 a month | One item | None |
| AP-7 | Member | Reads the syllabus | About 300 a month | One course | None |
| AP-8 | Editor | Saves the syllabus | About 20 a month | One course | None |
| AP-9 | Member | Sees the pictures of a week or syllabus | About 6,000 pictures a month | One text | None |
| AP-10 | Editor | Adds one picture | About 100 a month | One text | None |

An administrator's Teach page covers every class and year level pair, so AP-1 must stay within a
bounded number of reads for that case.

### Key Entities

- **Course**: The material for one class and year level: a syllabus and weeks. It knows which week
  is this week.
- **Week**: Named section of a course, with an optional topic and date, open or not, holding items.
- **Item**: A titled text or document in a week (unchanged).
- **Syllabus**: The course's introductory text, open or not.
- **Picture**: A private image that belongs to one text, with a description.
- **Video**: A reference to one YouTube video, with a title. The video itself stays on YouTube.

### Out of Scope

Weeks that open by themselves on a date; telling students that a week has opened; uploading video or
sound; video from sites other than YouTube; YouTube playlists and channels; embedding any other
site; cropping or editing pictures; joined table cells; free choice of colors, fonts, and sizes;
saving while typing; moving an item to another week; copying a week or a course; grades,
assignments, and submissions; comments; version history; and the prod environment.

## Cost Impact

Planning targets, **not a checked price estimate**; the plan confirms them (I.1). No new service is
expected.

**Billable dimensions touched**: requests and processing time; reads, writes, and storage of course
records; storage, requests, and download traffic for pictures. Reading a week takes one read for each
of its texts instead of one for the text opened. YouTube embedding has no charge, and videos use none
of the site's own traffic.

| Scenario | Target added cost per month |
|----------|-----------------------------|
| Idle | None |
| Light load: up to 50 people and the volumes above | Under USD 0.25 before any credits |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher can add a 12-week class with dates in under 1 minute.
- **SC-002**: A teacher can open the next week in 3 presses or fewer from Teach.
- **SC-003**: A student reaches this week's material in 2 presses or fewer from the home page after
  signing in, when they have one course.
- **SC-004**: In tests of every kind of person against every course action, 100% of results match
  FR-019, including requests made without the screen.
- **SC-005**: In tests with hostile pasted and submitted content, nothing runs or loads for a
  reader, and no site but YouTube's player can appear inside a page.
- **SC-006**: After release, 100% of the texts and documents that students could read before can
  still be read.
- **SC-007**: Automated accessibility checks find no serious or critical problem on the new pages.
- **SC-008**: A teacher can add a YouTube video to a text in under 30 seconds, starting from its
  address.
- **SC-009**: In tests, opening a page with videos makes no request to YouTube before Play is
  pressed.

## Assumptions

- The teacher opens each week by hand, as the request says. Dates do not open anything.
- Students see the names, topics, and dates of coming weeks, so that they can plan ahead.
- "Section weeks navigation" means one list of weeks. There is no second level, such as units.
- 40 weeks replaces today's limit of 25 sections, so that a full school year fits.
- Videos wait for a press on Play, with no preview picture, because YouTube would otherwise learn of
  every student who opens the page. YouTube may still show its own advertising.
- The site is for adult students. YouTube has extra rules for sites directed at children.
- Teachers add only pictures and videos they may share. The site does not check this.
- Changes to an open week show at once when saved. Preparing in private is done before opening.
- Delivery follows the owner's earlier preference: a few large pull requests, each one deployable
  with its screens, API, and tests together. Stories 1 and 2 ship together,
  and story 5 comes after story 3.
- Dev only, with material the owner can afford to lose, as in spec 005.

## Research

Web searches on 2026-12-19. They informed the design; nothing was copied from a product. The plugin
notes and the eCampusOntario page were read only as search summaries; the other pages were checked.

- Weekly units that hold everything for the week, laid out the same way each time, are the common
  recommendation
  ([University of Nevada, Reno](https://www.unr.edu/digital-learning/webcampus/course-site-design-strategies),
  [Stony Brook](https://www.stonybrook.edu/celt/design-and-teach/strategies-and-tools/course-navigation-and-organization.html)).
  Hence one page for each week.
- Weekly course formats mark the current week, and can show hidden sections as "not available"
  instead of hiding them ([UAL](https://support.myblog.arts.ac.uk/2023/06/15/moodle-weekly-format/)).
  Hence "Not open yet". Working out the current week from dates is reported to go wrong near the end
  of a course and with some start dates
  ([plugin notes](https://moodle.org/plugins/format_weeksrev)). Hence the teacher's own choice.
- Checking the course as a student is a common recommendation
  ([eCampusOntario](https://ecampusontario.pressbooks.pub/qualitycoursesv2a/chapter/chapter-1/)).
  Hence FR-004.
- A formatting toolbar is one Tab stop, with arrow keys inside it
  ([W3C](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/)). Hence FR-018.

- YouTube's own method is its player in an inline frame. Its privacy-enhanced address keeps views from
  shaping what the viewer sees on YouTube
  ([YouTube Help](https://support.google.com/youtube/answer/171780)). The page must tell YouTube which
  site it is on, or the player refuses to play
  ([YouTube requirements](https://developers.google.com/youtube/terms/required-minimum-functionality)).
  Hence FR-028 and FR-029.

## Dependencies

- Specs 004, 005, and 007: roles, placements, support views, courses, texts, and documents. This
  spec replaces spec 005's FR-002 (25 sections), its rule that readers see everything at once, and its
  bar on images and media (FR-007), as far as FR-025 to FR-029 allow.
- Spec 008: brand style.
- Spec 006: the privacy page and its approved wording.
- YouTube: videos play only while YouTube, and the video's owner, allow it.
- Spec 009: the analytics queries and views that read course records.
- The current text editor already supports, or can be extended to support, the controls in FR-016.
  Planning confirms this, above all for tables, which ADR 0022 gave up. Replacing the editor would
  need an approved ADR (III.5), and so does the change in FR-029, as a decision worth recording.
