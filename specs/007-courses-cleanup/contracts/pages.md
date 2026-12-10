# Contract: Pages

**Status: approved by the owner on 2026-12-09.** Changes
[spec 005's pages contract](../../005-course-management/contracts/pages-and-text.md). Addresses,
access, and the API are unchanged.

## Text editor

- One toolbar named "Formatting", icon buttons named: "Heading", "Bold", "Italic",
  "Bulleted list", "Numbered list", "Link".
- The editing area is named "Text".
- Link box as today: "Link address", "Save", "Cancel".
- Removed: "Table", "Add row", "Add column", "Delete table".
- New confirmation on "Edit" for a text with a table: "This text has a table, which the editor
  cannot keep. If you save, the table is removed and its words stay. Edit anyway?"

## PDF reader

Under the title and the "Download" button: a toolbar named "PDF controls", then a scrolling box
named "Document pages" that the keyboard can focus.

| Control | Name | Notes |
|---------|------|-------|
| Button | "Previous page" | Off on page 1 |
| Number box | "Page" | Followed by "of N". Enter jumps; out of range goes to the nearest page |
| Button | "Next page" | Off on the last page |
| Button | "Zoom out" | Off at 50% |
| Button | "Zoom in" | Off at 200% |
| Button | "Fit to width" | Returns to 100% |

The box's height follows the screen's height, not the document's length.
