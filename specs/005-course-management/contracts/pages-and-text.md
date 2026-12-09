# Contract: Pages and Text

**Status: approved by the owner on 2026-12-08** (FR-018). A change needs approval again.

| Address | Who | Shows |
|---------|-----|-------|
| `/courses` | `courses.view` | The caller's courses |
| `/courses/{classId}/{yearId}` | read | Sections and items; editing controls for editors |
| `/courses/{classId}/{yearId}/items/{itemId}` | read | One text or PDF; the editor for editors of a text |

## Wording

- Header and list: "Courses", "You have no courses yet.", "Loading courses…", "The courses could
  not be loaded."
- Course: "Add a section", "Section name", "Add", "Rename", "Move up", "Move down", "Delete",
  "Save", "Cancel", "This course has no sections yet.", "This section is empty.", "Loading the
  course…", "The course could not be loaded."
- Confirmations: "Delete this section and everything in it? This cannot be undone.", "Delete this
  item? This cannot be undone."
- Messages: "A course can have at most 25 sections.", "A section can hold at most 20 items.",
  "Someone else changed this course. It has been refreshed.", "The change was not saved. Try
  again.", "You do not have access to this page."
- Text: "Add text", "Title", "Edit", "Save text", "Heading", "Bold", "Italic", "Bulleted list",
  "Numbered list", "Link", "Table", "Add row", "Add column", "Delete table", "Link address",
  "This text is too long.", "Someone else changed this text. Your writing is still here: copy it
  before reloading.", "The text could not be loaded."
- Editor (approved 2026-12-09): the editor is named "Text" and its toolbar "Formatting". A link
  address that is not a web or mail address is not applied, with no message.
- Documents: "Add a document", "PDF or Word (.docx), up to 10 MB.", "Uploading…", "Download",
  "Word document", "PDF", "Only PDF and Word (.docx) files can be added.", "This file is larger
  than 10 MB.", "The file was not added. Try again.", "The document could not be opened."
