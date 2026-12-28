# Fast track style, 2026

The form every fast track follows, taken from the Didache "Two roads" page that is used on the school website. The [Irenaeus fast track](../../../apps/web/src/features/fast-tracks/irenaeus/) is built to it. For how to add one to the site, see the [fast tracks README](../../../apps/web/src/features/fast-tracks/README.md). To start a new one, fill in the [new fast track form](new-fast-track-form.md).

## The idea

A fast track is **a picture you can walk**. The picture shows the shape of the work, numbered stops carry the reader along it, and the whole text is always one step away.

## Page, top to bottom

| Part | What it holds | Rule |
|---|---|---|
| Header | Dove, "HS-SSOM, Fast tracks", choice of Bible site | The same on every fast track. On the website, the site's own frame replaces it |
| Start here | Who wrote it, when, how close to the events of the New Testament, and what else they wrote: a short chain of people, a time line, and the works | Comes first. Every date is sourced, and estimates say "about". Ends with a button to the walk |
| Scene | Title, one sentence, and the picture with stops | The title sits top left |
| Part bar | Two to five named parts, each saying which stops it covers | Ink background, the current part in Deep flame |
| Chapter bar | Every chapter or section of the chosen part, each with its number and a short subtitle | Directly below the part bar. See [the chapter bar](#chapter-bar) |
| Search row | One search box and "Read it all" | Search covers the whole work |
| Stop view | Text on the left (about 3/5), topic on the right (2/5), Back and On buttons | One column on a phone, where the topic note comes directly under the heading, before the text. On wide screens, choosing a part or chapter keeps the part buttons in view. Back and On go chapter by chapter |
| Footer | "About this text" and "About the links" | Author, work, century, translator, edition, and that it is not Scripture |

## The scene

- **One picture, one metaphor**, taken from the work itself: two roads, five books, a mosaic. If you cannot say why the picture fits in one sentence, choose another.
- Flat shapes drawn as SVG on a **1200 by 600** canvas. No photographs, no outside images.
- Keep the **top left, 520 by 220, quiet** for the title.
- Two settings: **day** (flame to peach sky) and **night** (ink), for one that is about light, watching, or the end.
- Only the palette below.

## Stops

- **5 to 16 stops**, numbered in reading order. More than that, and the work needs parts read separately.
- White circle, Deep flame ring. The current stop is filled. A **dark** stop marks what goes wrong: error, death, loss. A picture that fills in as you go may use dark for what is not yet visited.
- A label of **three words or fewer** above or below the circle. Labels never overlap; in a tight picture, leave some off (the name still shows on hover and in the stop view).
- Stops work by mouse, touch, and keyboard, and each has a spoken name.

## Chapter bar

Every fast track lets the reader open any chapter or section without "Read it all". The stops show a path; the chapter bar shows everything along it.

- It sits directly below the part bar and lists the chapters of the chosen part, the preface included.
- Each entry has its number and a **short subtitle** in plain words. Entries with a stop say "Stop 1", "Stop 2", and so on, unless every chapter is a stop with the same number. The current chapter is highlighted.
- Choosing a part opens its first stop, and the bar shows where that sits among the other chapters.
- On a wide screen, show a row of six with earlier and later arrows, and an "All chapters" button that opens them as a grid. A part with six chapters or fewer needs neither.
- On a phone, show one box with the current chapter and subtitle. Tapping it opens the list.
- **Back** and **On** go chapter by chapter. The picture is the way to jump from stop to stop.
- The short subtitle is our wording, not the edition's: the owner reviews it, and the edition's own heading still shows above the text, unchanged.

## Stop view

Each stop shows one passage and one topic:

| Block | Required | Rule |
|---|---|---|
| Passage | Yes | The whole chapter, numbered as the work is cited. Edition headings are small, never display size |
| Topic name and answer | Yes | Plain words, two or three sentences |
| Key phrase in bold | Yes | Word for word from the passage. Say in the footer that the bold is ours |
| From class study | When it exists | Peach box. Word for word, with its source. Never a personal testimony or a name |
| Read with care | When readers disagree or a line is easily misused | Outlined box. State the other reading fairly |
| Compare | When Scripture bears on it | Links to the passages |

A work built on contrasts may use the **pair view** instead: two passages side by side, Ink for one and Peach for the other.

## Reading progress

Every fast track lets a reader check off what they have read. It is kept in their browser only
([ADR 0030](../../adr/0030-reading-progress-in-the-browser.md)), and drawn by the shared pieces in
[progress/](../../../apps/web/src/features/fast-tracks/progress/), so that it looks the same everywhere.

- **The mark** is a green circle with a white check and a white ring. It shows that a chapter is read: at its heading
  (with the word "Read"), on the top right corner of its chapter bar entry, in the phone's box, and on its stop in the
  picture. Unread, everything looks as it would without progress. Read is also said in words to a screen reader.
- **The check control** comes after each chapter's text, above Back and On: a large circle and "I have read chapter 8"
  in one outlined shape, quieter than On, and at least 44px high. Choosing it again undoes it. It is the only way to mark
  a chapter: scrolling, time, or moving on marks nothing.
- **The counts**: one line below the picture, always there, with where the progress is kept under it; "4 of 26 read" on a
  part's button once one of it is read, and the mark with "All read" when all are; and beside the control, except in
  "Read it all", the count that it changes. A new count is spoken once. There is no celebration.
- **The offer to continue** stands in Start here, below its first sentence: "Continue at chapter 9", with the chapter's
  name and the main count beside it. The page never goes there by itself, and an address of a chapter always wins.
- **"Your progress"** stands beside "About this text" and "About the links".
- A section's name and a fast track's `id` **never change** once released: readers' progress is kept under them. A name
  depends on no title or place in a list, and a test holds all of them written out.

## Colors and type

| Name | Value | Use |
|---|---|---|
| Deep flame | `#B33A06` | Links, buttons, stop rings |
| Green | `#1E7B34` | "Read" only, always with its white ring and check |
| Flame | `#FF7F00` | Art and rules only, never text |
| Flame light | `#FF9A3C` | Small text on Ink |
| Ink | `#1F1A17` | Text, part bar, footer, night |
| Peach | `#FFF1E3` | Study boxes, roads, sky |

Montserrat for headings (900 for the title), Source Sans 3 for text, 17px or larger. Light appearance only. These match the site's [tokens.css](../../../apps/web/src/styles/tokens.css); use its variables.

## Words

- Title: what the reader will do or see, six words or fewer ("Down, and back up").
- Lead: one sentence.
- Plain English. Explain a technical word where it first appears ("recapitulation: summing up").

## Sources and claims

- The text is public domain or licensed, and says which edition.
- The century of every early Christian work is stated.
- Anything written for the page is reviewed by the owner before publishing.
- Fast tracks may be seen by guests: no names, private notes, or testimony.

## Technical rules

- No inline scripts or styles, and nothing loaded from other sites.
- The text is kept in the repository, with tests that fail if a quotation or key phrase does not match.
- A long work loads its parts only when needed on the website.
- No sideways scrolling of the page at 320px. The picture may scroll inside itself.
- **The page address names the chapter being read**, after the `#`, so that loading the page again, the browser's Back
  and Forward, and a copied link all lead to it. It holds nothing else: no search words, and nothing about the reader.
- Folder: `apps/web/src/features/fast-tracks/<name>/`, with its own style file, and one entry in [list.ts](../../../apps/web/src/features/fast-tracks/list.ts).

## Before it is called done

- [ ] Every stop shows its passage and topic
- [ ] Every chapter can be opened from the chapter bar, and has a short subtitle
- [ ] The whole text can be read, and search reaches it
- [ ] Notes and Bible links work, and both Bible sites open
- [ ] Every chapter can be checked off and undone, and the marks and counts agree everywhere
- [ ] The offer to continue leads to the last chapter, and each account sees only its own progress
- [ ] The names of the sections are written out in a test, and neither they nor the fast track's `id` will change
- [ ] Desktop and phone screenshots looked at: no overlapping labels, title readable
- [ ] No errors under the website's content policy
- [ ] Sources listed, open checks written under "Before publishing"
