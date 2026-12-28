# Research: Teacher Course Management

## R1: Editor

- **Decision**: TipTap (built on ProseMirror), with headings, bold, italic, lists, links, and
  tables only, loaded only when editing.
- **Why**: well documented, and pasted content is converted to the allowed shapes: anything the
  editor has no shape for is dropped.
- **Rejected**: a hand-built editor (pasting and tables are hard); Lexical (less ready-made
  table support).

## R2: How text is stored and made safe

- **Decision**: store the editor's structured document (JSON), not HTML. The service accepts only
  a strict schema from `packages/shared`: known node and mark types, `http`, `https`, or `mailto`
  links, limits on size and depth. The reader builds the page from that structure and never
  inserts HTML.
- **Why**: nothing unknown can be saved or run, with no sanitizer library to keep right (VI.4,
  FR-007).
- **Rejected**: storing HTML and cleaning it (one gap means script in a reader's page).

## R3: Getting files in and out

- **Decision**: short-lived signed links between the browser and S3. Upload with a signed form
  that fixes the key, type, and a 10 MB maximum, into `pending/`. The service then checks the
  content, copies it to `files/`, and lists it. Reading uses a link valid for 5 minutes.
- **Why**: Lambda stops at 6 MB. The copy means a still-valid upload form cannot change a file
  after it was checked.
- **Rejected**: files through the API (too large); CloudFront signed links (a signing key to
  keep as a secret, for no gain here).

## R4: Checking file type

- **Decision**: PDF must start with `%PDF-`. Word must be a ZIP file listing `word/document.xml`
  (read from the file's end). Nothing else is accepted. No malware scanning (spec assumption).

## R5: Reading PDFs in the page

- **Decision**: PDF.js draws the pages.
- **Why**: phone browsers do not show a PDF inside a page: iPhones show only the first page, and
  Android shows none.
- **Rejected**: a frame with the browser's own viewer (simplest, but not on phones).

## R6: Course records

- **Decision**: one item holds a course's whole outline (sections and item titles) with a version
  number. Each text body is its own item.
- **Why**: adding, renaming, reordering, and deleting become one checked write, and reading a
  course is one read.
- **Rejected**: an item per section and entry (reordering needs many writes together).

## R7: Which courses exist

- **Decision**: a course is any class and year level pair; it needs no record until something is
  added. A member's list comes from their placements; administrators and support get every pair.

## R8: Local development

- **Decision**: the local server stands in for file storage, keeping files in memory.
- **Why**: no new container. S3 behavior is checked on dev.
