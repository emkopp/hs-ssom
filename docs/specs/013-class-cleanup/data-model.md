# Data Model: Class Cleanup

No table or index is added. Keys are those of [spec 004](../004-roles-and-admin/data-model.md) and
[spec 005](../005-course-management/data-model.md).

## Entry (people table, `LIST#CLASS` or `LIST#YEAR`, `<id>`): one new field

| Field | Type | Rules |
|-------|------|-------|
| `deleting` | map, optional | Only on a retired entry. Set when a delete starts, removed only if it is refused before anything is lost |
| `deleting.requestKey` | text | The key of the request that set it |
| `deleting.by` | text | Account ID of the administrator who started it |
| `deleting.at` | time | When it was set. Nothing is lost before 10 seconds after it |
| `deleting.state` | text | The state the administrator confirmed |
| `deleting.checked` | true, optional | People and material were checked again. Material may be lost from here on |

`saveEntry` is refused with `409 conflict` while `deleting` is there. The lists show `deleting: true` on such
an entry and leave the field out on every other.

## Delete record (people table, new item)

| Field | Type | Rules |
|-------|------|-------|
| `pk` | text | `DELETED#CLASS` or `DELETED#YEAR` |
| `sk` | text | The entry's ID |
| `startedBy`, `startedAt` | text, time | From the mark |
| `finishedBy`, `finishedAt` | text, time | Who sent the request that finished it, and when |
| `requestKey` | text | The key of that request ([R6](research.md)) |

It holds no name (FR-013) and is kept. There is no page for it: it can be read in the daily copies (spec
009).

## Access patterns

| # | Pattern | How |
|---|---------|-----|
| AP-1 | People placed in an entry | Query `byStatus` for each status, then a strongly consistent read of each person before anything is lost |
| AP-2 | Material of an entry's courses | Query `COURSE#<classId>#<yearId>` for each listed counterpart, without the words of texts; list files by prefix |
| AP-3 | Delete courses | Delete each file, then each item, by key |
| AP-3 | Delete the entry | One transaction: delete the entry, only if its mark says checked, and write the record |
| AP-4 | Read the record | Get by kind and ID, only when the entry is not there |

There is no `Scan`.

## What a delete removes

| Removed | Key |
|---------|-----|
| Documents and pictures, also those no outline mentions | `files/<classId>/<yearId>/*` |
| Files of unfinished uploads | `pending/<uploadId>`, from the course's `UPLOAD#` items |
| Outline, syllabus, texts, upload records | every item under `COURSE#<classId>#<yearId>` |
| The entry, last | `LIST#CLASS` or `LIST#YEAR`, `<id>` |

**What stays**: people and their records of changes, which hold the class's ID but no name; remembered
request keys, which hold no material and expire within a day; the daily copies, for up to 30 days.

## What is counted

| Count | Is |
|-------|----|
| People | People of any status with the entry in one of their placements |
| Weeks | Sections in the outlines |
| Texts | `TEXT#` items, and each syllabus as one |
| Files | Files under the entry's prefixes |

A class's numbers cover all its year levels, and a year level's cover all classes.

## An entry's life

```text
active ⇄ retired ──delete──> marked ──10 s, check again──> checked ──material gone──> gone, with a record
            ↑                  │
            └── people or a change found: mark removed, nothing lost
```

A delete that stops leaves the entry `marked` or `checked`. The page offers to finish it.
