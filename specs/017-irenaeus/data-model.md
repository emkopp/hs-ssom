# Data Model: The Irenaeus Fast Track

Nothing is stored in AWS. These are the shapes of the content, and one setting in the browser.

## Book (`books/book-N.json`)

Exactly the mockup's object, keys in the same order, as one line of JSON.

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
| I | 32 | 153 | 36,611 | 210 | 121 | `6267750210e779c494e52efde4b4db29ea5981ddbe8980b06fb0979d446242fd` |
| II | 36 | 176 | 47,036 | 228 | 94 | `a58b03fd1496a69d958d3882e6d8d24e566c350b2498b5f64160f2cb9958d615` |
| III | 26 | 125 | 39,666 | 132 | 352 | `70a9125eaae075862d764b19cf103e5689970904d28bce64c79f1225ddad3393` |
| IV | 42 | 181 | 54,584 | 154 | 497 | `b9149d50f01ac84ac6293ae850fcd67a4d4cec155dc2303f99e3f89ad247639a` |
| V | 37 | 109 | 36,338 | 62 | 286 | `5b52b2a86b71fcce79afcbd5d5c31ea806220fed26d2b2276ea3649fbf3e0678` |
| **All** | **173** | **744** | **214,235** | **786** | **1,350** | |

Also: 787 markers for edition notes; 1,408 Bible links; 21 Bible notes without a link.

Study data, `{ intro, topics }` without `file`:
`11b79103fa33b1d8690478898ffd32780a63c400b11a7961c8487dae54445028`
