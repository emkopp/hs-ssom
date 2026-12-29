# Data Model: Fast Tracks and an Architecture Page

Nothing is stored in AWS. These are the shapes of the content in the code, and one setting in the browser.

## Access patterns

| # | Operation | How |
|---|-----------|-----|
| AP-1 | Read one's own account | `GET /api/me`, unchanged |
| AP-2 | Keep and read the choice of Bible site | `localStorage`, key `fast-tracks.bible-site`, value `gateway` or `youversion`. Anything else, or no storage, means `gateway` |

## Fast track (one entry of the list)

| Field | Rule |
|-------|------|
| `id` | Lowercase letters, digits, and hyphens; unique. The last part of the address |
| `title`, `description` | Shown in the list and the banner |
| `load` | Imports the page from the fast track's own folder |

The order of the list is newest first. The first entry is the one that the banner features. A test checks the rules.

## The Didache

**`text.ts`**: chapters with `n`, `title` (Riddle's), `verses`, and `notes`.

- A verse has `n`, `text`, and `marks`: pairs of a position in the text and a note number.
- A note is a list of plain strings and Bible references. A reference has the words shown (`t`), book (`b`), chapter
  (`c`), verses (`v`), sometimes a last chapter (`e`), and a kind (`k`): `named` when the note opens with it, else
  `compare`.
- A note that no verse marks is a note on the chapter as a whole. It is always note 1.

**`study.ts`**: the 16 chapter names, the 4 parts, and the 9 topics. A topic has `id`, `name`, `answer`, key phrases
(`say`), verses (`where`), class study quotations (`research`: `from`, `text`, sometimes `about`), and sometimes
`differ` ("Read with care") and `bible`.

| Check | Expected |
|-------|----------|
| Chapters; verses in each | 16; 6, 7, 10, 14, 2, 3, 4, 3, 5, 7, 11, 5, 7, 3, 4, 8 (99) |
| Words | 2,902 |
| Bible references | 123 |
| Notes; on a chapter as a whole | 151; 14, in every chapter but 1 and 7 |
| Key phrases, each in the verse it names | 21 |
| Class study quotations; "Read with care" boxes | 10; 6 |
| SHA-256 of `JSON.stringify` of the chapters | `ec73a29985c7e5ca97fd8bd24acc1b61a02bb2019c0675151bd0aa20e5a081cf` |
| SHA-256 of `JSON.stringify` of the study data | `853afd6960196370f2681223dcd1b47b4ff433ae9f0b7dec719fad3af1d2d3e9` |

For the second checksum the object is `{ chapters, parts, topics }`. All keys keep the mockup's order, with `file`,
`ask`, and `words` removed.

**Stops on the road**, in the drawing's 1200 by 600 units, chapters 1 to 16:

(96, 540), (191, 503), (288, 475), (389, 465), **(585, 532)**, (489, 449), (588, 425), (676, 382), (605, 324),
(526, 283), (623, 255), (724, 262), (825, 274), (919, 247), (955, 186), (1053, 163). Chapter 5 is on the side road.

## Diagrams

The two `.model.json` files keep their present form (`zones`, `nodes`, `edges`, `controls`, `legend`, `lens`,
`assessments`).

**`patterns.json`** (new, beside them): for each of the two lists its `id`, `name`, `shortName`, `publisher`, and `url`,
and its patterns with `id`, `name`, `summary`, `url`, and `equivalents`.

**Grade of a pattern**: the model's own, if there is one. Otherwise the best grade among its equivalents, with their
places and a note that says which it came from. The order is implemented, implied, opportunity, not applicable.
