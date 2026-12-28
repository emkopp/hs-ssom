# Data Model: Teacher Course Management

## Table `hs-ssom-<env>-courses` (keys `pk`, `sk`; time-to-live `expiresAt`)

| Item | pk | sk | Holds |
|------|----|----|-------|
| Outline | `COURSE#<classId>#<yearId>` | `OUTLINE` | version, sections in order |
| Text | `COURSE#<classId>#<yearId>` | `TEXT#<itemId>` | body, version |
| Upload | `COURSE#<classId>#<yearId>` | `UPLOAD#<uploadId>` | uploader, section, type, `expiresAt` (1 hour). No file name is kept |
| Idempotency | `IDEM#<actorId>` | `<key>` | fingerprint, `expiresAt` (24 hours) |

No indexes.

## Outline

| Field | Rule |
|-------|------|
| `version` | Raised by each change |
| `sections` | At most 25, in order: `id`, `title`, `items` |
| `items` | At most 20, in order: `id`, `kind` (`text` or `document`), `title`; a document also `fileType` (`pdf` or `docx`) and `size` |
| `title` | 1 to 100 characters after trimming, no control characters |

## Text body

The editor's document. Allowed nodes: paragraph, heading (levels 2 to 4), bulleted and numbered
list and list item, table, row, header cell, cell, hard break, text. Allowed marks: bold,
italic, link (`http`, `https`, `mailto` only). Table cells may span rows and columns (1 to 20).
At most 100 KB as stored, and at most 20 levels deep. Anything else is refused.

## Bucket `files`

| Key | Holds |
|-----|-------|
| `pending/<uploadId>` | An upload not yet accepted; removed after a day |
| `files/<classId>/<yearId>/<itemId>` | An accepted document, at most 10 MB |

Keys hold IDs only. A download is named by the document's title and its ending.

## Access patterns

| Spec | Operation |
|------|-----------|
| AP-1, AP-8 | The caller's record; query the class and year lists in `people` |
| AP-2 | Get the outline |
| AP-3 | Get the outline (is the item listed?), then the text |
| AP-4 | Get the outline, then make a signed link |
| AP-5 | Put the outline if its version is unchanged; delete removed texts and files |
| AP-6 | Put the text if its version is unchanged |
| AP-7 | Put an upload; later check the file, copy it, and add it to the outline |
