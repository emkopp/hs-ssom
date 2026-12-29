# Data Model: The Irenaeus Fast Track

Nothing is stored in AWS. These are the shapes of the content, and one setting in the browser.

## Book (`books/book-N.json`)

The mockup's object, keys in the same order, as one line of JSON, with leftover web markup removed by
[clean-markup.mjs](clean-markup.mjs) (approved by the owner on 2026-12-27): a markdown link becomes its words, a
`(#cite_note-...)` fragment and a backslash that ends a line are deleted, and note markers move with the text. No word
is reworded, added, or dropped, and every count is as before.

Then [correct-faults.mjs](correct-faults.mjs) corrects the two faults of [What Looks Wrong](spec.md#what-looks-wrong)
that the owner accepted on 2026-12-29: III.22.2 is its own passage, III.18.1 shows its number once, and the two links
of Book V's Bible note 43 are cut correctly. No word of Irenaeus changes. The counts below are those after it.

| Field | Rule |
|-------|------|
| `n` | 1 to 5 |
| `chapters` | Each has `n` (0 is the Preface), `title` (the edition's heading), and `s`, its passages |
| Passage | `n`, `text` (17 have line breaks, which are shown), and `marks`: `[position, 'n' or 'b', number]`, in order |
| `notes` | Number to text: the edition's notes |
| `refs` | Number to a list of plain strings and references: `t` (words shown), `b` (Bible book), `c` (chapter), `v` (verses, may be empty) |

Notes and references are numbered within a book, so each needs the book to name it. Passages are cited as `III.18.7`,
and in a preface as `III.pref.1`.

**Book II's note 4** is the only note without a marker. It is on the heading of chapter 2 (FR-008).

## Study data (`study.ts`)

| Field | Rule |
|-------|------|
| `intro` | `title`, `lead`, `chain`, `times`, `quotes` (`text`, `from`), `works`, `care`, `sources` |
| `topics` | 15, each `id`, `name`, `short`, `answer`, `say` (`at`: book, chapter, passage; `t`), `where`, `research` (`from`, `text`), `differ` (may be empty), `bible` |

Every `file` field is removed. Nothing else is, and the keys keep the mockup's order.

Beside the study data, `CARE` holds one "Read with care" text and the chapters without a topic that show it alone
(III.21, IV.4, IV.18, IV.28, IV.36; owner, 2026-12-29).

**Stops**, in the drawing's 1200 by 600 units. "Above" puts the label over the stop; the others are under it.

| Stop | Topic `id` | Passage | x, y | Label |
|---|---|---|---|---|
| 1 | `mosaic` | I.8.1 | 118, 452 | Under |
| 2 | `one-faith` | I.10.1 | 150, 385 | Above |
| 3 | `one-god` | II.1.1 | 420, 325 | Above |
| 4 | `apostles` | III.1.1 | 590, 500 | Under |
| 5 | `christ` | III.18.7 | 700, 265 | Above |
| 6 | `law` | IV.15.1 | 775, 430 | Under |
| 7 | `glory` | IV.20.7 | 860, 505 | Under |
| 8 | `resurrection` | V.2.3 | 925, 320 | Under |
| 9 | `new-creation` | V.36.3 | 960, 225 | Above |

**Parts**: Book I from stop 1, II from 3, III from 4, IV from 6, V from 8, with the mockup's second lines.

## Browser setting

| Key | Values |
|-----|--------|
| `fast-tracks.irenaeus.bible-site` | `gateway` or `youversion`. Anything else, or no storage, means `gateway` |

## Checks

Words are counted by splitting each passage's `text` at white space. The checksum is SHA-256 of `JSON.stringify` of the
parsed file, as UTF-8.

| Book | Chapters, with the preface | Passages | Words | Notes | Bible notes | SHA-256 |
|---|---|---|---|---|---|---|
| I | 32 | 153 | 36,611 | 210 | 121 | `65128fa04cb06508dcfe81fd90a7579aa3e4a8d889100556417f602069e0e68a` |
| II | 36 | 176 | 47,036 | 228 | 94 | `20fc9e321060d429e7105288df99c037bb435feac617549c151625284c58689e` |
| III | 26 | 126 | 39,664 | 132 | 352 | `ec4ea1eb85e9c5c2e51e2b0349034c595fae2437f8544dc3468db7bf0c909894` |
| IV | 42 | 181 | 54,584 | 154 | 497 | `0d630c3d5e92580a4ee4425b656be139f46f285e211192b14a7094d33461c75b` |
| V | 37 | 109 | 36,338 | 62 | 286 | `3b86b98efcc96277e8f053eefdebe05b36416534e2579a5ad1e3d171f9705d1c` |
| **All** | **173** | **745** | **214,233** | **786** | **1,350** | |

Also: 787 markers for edition notes; 1,408 Bible links; 21 Bible notes without a link.

Study data, `{ intro, topics }` without `file`:
`9dfd26b7b8a66a3c9141ea0ac1022d3736cdf89feacc99041aaa0ff6ace0dc52`
