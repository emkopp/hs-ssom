# Feature Specification: Hide Notes

**Feature Branch**: `011-hide-notes`

**Created**: 2026-12-20

**Status**: Built on 2026-12-20. The release and the dev checks (T011) are still to come

**Input**: User description: "remove the notes functionality from the site. you can hide it but dont
remove it since in the future I may link some of its functionality with other features and re-show
it."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Use the site without notes (Priority: P1)

A member signs in and goes straight to their courses. Nothing on the site offers, opens, or mentions
keeping notes.

**Why this priority**: This is the request.

**Independent Test**: Sign in as each role and look at every page and menu. Notes appear nowhere but
in the privacy page's statement about saved notes.

**Acceptance Scenarios**:

1. **Given** an approved student, teacher, administrator, or support member, **When** they sign in,
   **Then** they arrive at Courses.
2. **Given** an approved guest, who has no courses, **When** they sign in, **Then** they arrive at
   their account page, which says that they are approved.
3. **Given** any signed-in member, **When** they look at the menu, the home page's quick links, and
   their account page, **Then** none has a link to notes.
4. **Given** a visitor, **When** they read the home page, **Then** it describes courses, not notes.
5. **Given** a member with an old link or bookmark to the notes page, **When** they open it, **Then**
   they are taken to where signing in takes them, with no error.

---

### User Story 2 - Bring notes back later (Priority: P2)

The owner decides to show notes again, or to use part of them in another feature. Everyone's earlier
notes are still there.

**Why this priority**: It is the reason to hide notes instead of removing them.

**Independent Test**: On a computer, save a note, hide notes, show them again by the documented step,
and find the note unchanged.

**Acceptance Scenarios**:

1. **Given** notes are hidden, **When** the owner follows the documented step and releases it,
   **Then** members can use notes as before, and each finds their earlier notes unchanged.
2. **Given** notes are hidden, **When** the rest of the site changes, **Then** the automated checks
   still show that notes would work if shown.

### Edge Cases

- A page left open from before the release: adding, listing, or deleting a note is refused, and the
  page says so with its present messages. Nothing already saved is changed.
- A request for notes made without using the pages: refused, whoever asks.
- A support member who looks at the site as someone else: sees no notes link, as that person would.
- Someone who wants a saved note corrected or deleted while notes are hidden: they ask the school, as
  the privacy page says.
- The account cannot be read just after signing in: the member arrives at the account page, which says
  what went wrong.

## Requirements *(mandatory)*

### Functional Requirements

**Hiding**

- **FR-001**: No page, menu, or link on the site MUST offer notes to anyone, in any role.
- **FR-002**: After signing in, members who may see courses MUST arrive at Courses. Other approved
  members MUST arrive at their account page. People who are not yet approved MUST arrive at their
  account page.
- **FR-003**: The old address of the notes page MUST lead to the same place as FR-002. A visitor who is
  not signed in is asked to sign in first, as now.
- **FR-004**: The service MUST refuse every request to list, add, or delete notes while they are hidden.
  Hiding them on screen is not enough (spec 004, FR-011).
- **FR-005**: The home page and the privacy page MUST use the words under "Wording" below.

**Keeping**

- **FR-006**: All saved notes MUST be kept, unchanged.
- **FR-007**: Everything that makes notes work MUST be kept, so that other features can use it.
- **FR-008**: Showing notes again MUST take one small change and a release, MUST restore the screens and
  the service together, and MUST be documented. Only the wording of FR-005 and the arrival page of
  FR-002 need a separate decision.
- **FR-009**: The automated tests of notes MUST be kept and MUST keep running, against notes as they
  would work when shown. One exception: the test that uses notes on the released site is kept, but
  cannot run until notes are shown, because the service refuses them.

**Everything else**

- **FR-010**: What each role may do, apart from notes, MUST NOT change.
- **FR-011**: The checks that watch the site, and the sign-in test after each release, MUST keep working
  without notes being shown.

### Wording

The owner approved these words on 2026-12-20:

| Where | Now | Becomes |
|-------|-----|---------|
| Home page, "For students" | Once you have signed in, you can keep short notes of your own. Add a note, come back to it later, and delete it when you no longer need it. Other students cannot see your notes. | Once you have signed in, you can open your courses. Each week has its own page with what to read, see, and do, and you can go back to earlier weeks at any time. |
| Privacy, "What we collect" | What you do here: your notes, and, if you teach, the course material you add. | If you teach, the course material you add. |
| Privacy, "What we collect", a new line | | Notes you saved here before 2027, when the site still had notes. We keep them, but the site no longer shows them. |
| Privacy, "What we use it for" | … to show you your courses and notes, … | … to show you your courses, … |
| Privacy, "Who can see it", support staff | They cannot see your notes, and each visit is recorded. | Each visit is recorded. |
| Privacy, "Who can see it", members | Other members cannot see your details or your notes. | Other members cannot see your details. No one can see saved notes on the site. |

The privacy page's "Last updated" date changes with it.

### Out of Scope

Deleting notes or any part of what makes them work; a switch on the site to show or hide notes;
exporting notes; linking notes with courses or any other feature; a new page for guests.

### Access Patterns

None new. Listing, adding, and deleting one's own notes (spec 001) are refused before any note is read
or written. Arriving after sign-in reads the member's courses, as opening Courses does today.

### Key Entities

- **Note**: A short text that belongs to one member. Kept as it is, and neither shown nor changed while
  notes are hidden.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For all five roles, and for a visitor who is not signed in, no page or menu links to notes.
- **SC-002**: 100% of requests for notes are refused, for every role and status.
- **SC-003**: A student reaches this week's material in 1 press after signing in. Today it takes 2.
- **SC-004**: After hiding notes and showing them again in a test, 100% of the saved notes are unchanged.
- **SC-005**: The owner can show notes again from the written step alone.

## Cost Impact

No new service or stored data, and slightly fewer requests than today. The saved notes stay stored, at
well under USD 0.01 a month. Expected added monthly cost: USD 0 at idle and at light load.

## Assumptions

- "Hide" means for everyone, administrators and support included.
- The service refuses notes too, not only the pages. Otherwise a hidden feature would still take in new
  data that no one can see.
- Courses is the natural first page now. Members who teach or administer reach those sections from the
  menu, as today.
- Guests lose the only thing their role offered beyond the public pages. They keep their account and
  their approval, and nothing replaces notes for them yet. The owner accepted this on 2026-12-20.
- The privacy page goes on mentioning saved notes, because the site still stores them.
- Members are not told in advance. The site has a small group of testers, on dev only.

## Dependencies

- Spec 001: notes. Its pages are hidden, and its requirements apply again when notes are shown.
- Spec 004: roles and what each may do. This spec replaces "Own notes" in its FR-012 table with "No" for
  every role, for as long as notes are hidden.
- Spec 006: the approved wording of the privacy page.
- Spec 008: the approved wording of the home page.

## Delivery

One pull request, deployable by itself, with as few tasks as possible.
