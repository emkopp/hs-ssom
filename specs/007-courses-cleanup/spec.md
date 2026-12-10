# Feature Specification: Courses Cleanup (Editor and PDF Reader)

**Feature Branch**: `007-courses-cleanup`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Clean up the courses section. Use the Quill editor (quilljs.com) in place of the big chunky buttons. Replace the PDF display that makes the page really long with a contained section that scrolls internally and has more PDF controls. Make this a very tight spec, ideally one task for both."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Read a PDF without a very long page (Priority: P1)

A course member opens a PDF and reads it inside a fixed-height reader that scrolls on its own,
with controls for moving around and zooming.

**Why this priority**: Every student reads documents, and long PDFs make the page hard to use.

**Independent Test**: Open a 20-page PDF on a laptop and a phone and read it to the end.

**Acceptance Scenarios**:

1. **Given** a multi-page PDF, **When** a member opens it, **Then** the title, the controls, and
   the reader fit on the screen, and the pages scroll inside the reader.
2. **Given** the reader, **When** the member scrolls, **Then** the controls stay visible and show
   the current page and the page count.
3. **Given** the reader, **When** the member uses previous, next, or enters a page number,
   **Then** the reader moves to that page.
4. **Given** the reader, **When** the member zooms in, zooms out, or chooses fit to width,
   **Then** the pages resize and stay readable, scrolling inside the reader.

---

### User Story 2 - Write course text in a cleaner editor (Priority: P2)

A teacher writes course text in an editor with one slim, compact toolbar in place of the row of
large text buttons.

**Why this priority**: It improves the look and ease of writing, but writing already works.

**Independent Test**: Write a new text with each kind of formatting, save it, and read it as a
student; then edit a text saved before this change.

**Acceptance Scenarios**:

1. **Given** a teacher writing text, **When** the editor opens, **Then** it shows a single compact
   toolbar with heading, bold, italic, bulleted list, numbered list, and link.
2. **Given** a text saved before this change, **When** a teacher edits and saves it, **Then** its
   words and formatting are unchanged apart from their edits.
3. **Given** an older text with a table, **When** a teacher starts to edit it, **Then** they are
   warned that saving will remove the table, keeping its words, and can cancel with nothing
   changed.

### Edge Cases

- A one-page PDF: previous and next are unavailable.
- A page number outside the document: the reader stays on a valid page.
- A PDF that cannot be opened: the current error message appears, and Download still works.
- Pasted content with unsupported formatting, including tables: only the words and supported
  formatting remain.

## Requirements *(mandatory)*

### Functional Requirements

**PDF reader**

- **FR-001**: PDFs MUST be shown in a reader no taller than the screen, which scrolls internally.
- **FR-002**: The reader MUST keep these controls visible: previous page, next page, current page
  (editable to jump) of total, zoom out, zoom in, fit to width, and Download.
- **FR-003**: The reader MUST open at page 1, fitted to width.

**Text editor**

- **FR-004**: The text editor MUST be Quill (the owner's choice), with one compact toolbar
  offering heading, bold, italic, bulleted list, numbered list, and link.
- **FR-005**: The editor MUST no longer create or edit tables.
- **FR-006**: Texts saved before this change MUST display as they do now, tables included, without
  any teacher action.
- **FR-007**: Before editing a text that contains a table, the teacher MUST be warned as in User
  Story 2, scenario 3.

**Both**

- **FR-008**: All controls MUST work by keyboard, have accessible names, and work on a phone-width
  screen.
- **FR-009**: Existing rules for who can read and edit, what content is safe to save and show, and
  the site's browser security rules MUST NOT be loosened.

### Out of Scope

Any other change to course pages; search, print, rotate, thumbnails, or full screen in the PDF
reader; Word document previews; new formatting options.

### Access Patterns

None new. Reading and saving a text and opening a document work as in spec 005 (AP-6 and the
related reads), at the same volumes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A PDF's page is the same height for a 1-page and a 100-page document.
- **SC-002**: A reader can get from page 1 to any page of a document in one action.
- **SC-003**: The editor toolbar takes one row on a laptop screen.
- **SC-004**: No existing text loses content unless a teacher saves it after the table warning.

## Cost Impact

No new services or stored data, and the same requests as today. Expected added monthly cost: $0
at idle and at light load.

## Assumptions

- "Clicking inside of a PDF on the week page" means the page that opens for a PDF item. PDFs stay
  on their own page.
- This changes spec 005 FR-006: tables can no longer be written.
- Adding Quill needs an owner-approved decision record (constitution III.5), replacing the editor
  choice in ADR 0020.
- Deploys to dev only, like the rest of the courses section.

## Delivery

The owner wants this broken into **one task** covering both changes, tests and required checks
included, to be revisited after seeing the task list.
