# Data Model: Teach and Weeks

Extends [spec 005](../005-course-management/data-model.md). In code and storage a week is still
called a **section**.

## Table `hs-ssom-<env>-courses` (keys `pk`, `sk`; time-to-live `expiresAt`)

| Item | pk | sk | Holds | Change |
|------|----|----|-------|--------|
| Outline | `COURSE#<classId>#<yearId>` | `OUTLINE` | version, sections, this week, syllabus open | New fields |
| Text | same | `TEXT#<itemId>` | body, version | Body allows more |
| Syllabus | same | `SYLLABUS` | body, version | **New** |
| Upload | same | `UPLOAD#<uploadId>` | uploader, section, type, `expiresAt` | Type may be `jpeg`, with no section, valid 24 hours |
| Idempotency | `IDEM#<actorId>` | `<key>` | fingerprint, `expiresAt` | None |

No indexes, no migration.

## Outline

| Field | Rule |
|-------|------|
| `version` | Raised by each change |
| `sections` | At most 40, in order |
| `thisWeek` | The ID of an open section, or absent |
| `syllabusOpen` | `true` or `false`; absent means `false` |

### Section

| Field | Rule | When absent (saved before this feature) |
|-------|------|-----------------------------------------|
| `id`, `title`, `items` | As in spec 005; `title` is the week's name | Never |
| `topic` | Up to 100 characters after trimming, no control characters; may be empty | Empty |
| `date` | A calendar date, `YYYY-MM-DD`, or none | None |
| `open` | `true` or `false` | **`true`** |

The stored outline is at most 350 KB.

### This week

- The stored choice, if that section is open; otherwise the last open section; otherwise none.
- Opening a section stores it as the choice. Closing or deleting the chosen one clears the choice.
- The rules live in `packages/shared` and are used by both the service and the pages. The service
  refuses a choice that is not an open section.

### States of a week

```text
added ──> not open ──open──> open, this week ──(another is opened or chosen)──> open
              ^                    │                                              │
              └───────close────────┴─────────────────close────────────────────────┘
```

Deleting is possible from any state and is permanent.

## Text and syllabus body

The same structured document as spec 005, at most 100 KB and 20 levels deep. Anything not listed in
either specification is refused.

| Addition | Form | Where | Rule |
|----------|------|-------|------|
| Underline, highlight | Marks `underline`, `highlight` | Words | No attributes |
| Center | `align: "center"` | Paragraph, heading | Absent means left |
| Box | Node `box`, `kind`: `quote`, `scripture`, `key`, `todo` | Top level | Holds paragraphs, headings, and lists |
| Dividing line | Node `rule` | Top level | Holds nothing |
| Picture | Node `picture`: `id`, `alt`, `width`, `height` | Top level | `alt` up to 250 characters, empty means decoration; sizes 1 to 1,600; at most 10 in a body, each once |
| Video | Node `video`: `id`, `title`, `start` | Top level | `id` is 11 letters, digits, `-`, or `_`; `title` as other titles; `start` in whole seconds, 0 to 86,400 |
| Table | Unchanged | Top level when new | The editor makes at most 20 rows and 8 columns, the first row as header cells |

A picture's address and a video's address are never stored.

### Between the stored body and the editor

| Stored | In the editor |
|--------|---------------|
| `align`, `box` | Class names on a line; neighboring lines with the same box make one box |
| `rule`, `picture`, `video` | One block each |
| Table of plain words | One block, with a field for each cell. Line breaks in a cell are kept |
| Any other table | One block that keeps the stored form and can only be deleted |

There is always a line after the last block, so the cursor can leave it.

## Bucket `files`

| Key | Holds |
|-----|-------|
| `pending/<uploadId>` | A picture or document not yet accepted; removed after a day |
| `files/<classId>/<yearId>/<itemId>` | An accepted document (unchanged) |
| `files/<classId>/<yearId>/<pictureId>` | An accepted picture: JPEG, at most 2 MB, with no optional parts. Its ID is its upload's |

A body may only mention pictures it already held, or ones its saver uploaded to this course in the
last 24 hours. Deleting a text, or its week, deletes its pictures.

## Access patterns

| Spec | Operation | Reads and writes |
|------|-----------|------------------|
| AP-1 | Class and year lists; outlines of up to 20 classes side by side ([R4](research.md)) | 2 queries, up to 20 gets |
| AP-2 | Get the outline | 1 get |
| AP-3 | Get the outline, then the week's texts side by side; make picture links | 1 get, up to 20 gets |
| AP-4 | Get the outline, then make a link | 1 get |
| AP-5 | Put the outline if its version is unchanged, with the request key; delete removed content | 1 transaction, then deletes |
| AP-6, AP-8 | Move new pictures; put the body if its version is unchanged, with the request key; delete dropped pictures | 1 transaction, up to 10 copies |
| AP-7 | Get the outline, then the syllabus | 2 gets |
| AP-9 | Signed links, from AP-3 or AP-7 | None more |
| AP-10 | Put an upload record; the browser sends the file | 1 put |

Each also reads the caller's record and the class and year names, as today. No `Scan`.

## Analytics

Copies hold whole items, so new fields arrive by themselves. The saved queries and their views gain:

| Query and view | Change |
|----------------|--------|
| `course-contents` | `open_sections`, `this_week`, `syllabus_open` |
| `courses-all-items` | `section_topic`, `section_date`, `section_open`; a `syllabus` row with its words; new fields no longer under `other_fields` |

In copies made before this feature, a section without `open` counts as open, as on the site.
