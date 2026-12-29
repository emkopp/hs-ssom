# Feature Specification: The Irenaeus Fast Track

**Feature Branch**: `017-irenaeus`

**Created**: 2026-12-27

**Status**: Approved for dev by the owner's written instruction of 2026-12-27, given with the request and before
this spec was written: "push and approve this all the way to dev. i want to come back in 30 minutes and look at
it". The owner has not yet read this spec. What it proposes is marked **proposed, used for dev, owner may change**.
Built and released to dev. Approved for production by the owner on 2026-12-28
([Before the next production release](#before-the-next-production-release))

**Input**: The owner's written request of 2026-12-27, "Add the Irenaeus fast track to the site": "add a second fast
track, Irenaeus of Lyons's *Against Heresies*, planned as its own spec and released to dev". What the request fixes
for the plan is kept in [The owner's instructions for the plan](#the-owners-instructions-for-the-plan).

Spec 015 is kept for opening the site to students, and [016](../016-fast-tracks/spec.md) is Fast Tracks, so this is
017.

## Clarifications

### Session 2026-12-27

The request asked to be shown two things before building. The owner's instruction in **Status** came with it, so
they are settled here for dev, and wait for the owner's review:

- Q: What are the title, the one-line description, the loading and failure messages, and the change to the privacy
  page? → **Proposed, used for dev, owner may change**: see [Wording](#wording). The privacy page needs no change
- Q: "Start here" stands above the page's main heading. Does that read badly to a screen reader? → Yes.
  **Proposed, used for dev, owner may change**: option D in [Heading order](#heading-order)

Asked after the build, about leftover web markup in the text and edition notes (web links, footnote fragments, and
stray backslashes):

- Q: Carry it over as it is, or remove it? → **The owner, 2026-12-27**: "remove the web markup and keep the words". This
  is the one exception to FR-005. Only markup is removed ([clean-markup.mjs](clean-markup.mjs)). No word is reworded,
  added, or dropped, the counts of FR-006 are unchanged, and nothing under
  [What looks wrong](#what-looks-wrong) is changed

A third question came up while the mockup was checked:

- Q: Book II's note 4 is on the heading of chapter 2, so the mockup holds it but has no button for it. Should it
  get one beside the heading? → **Proposed, used for dev, owner may change**: yes, as the owner answered for the
  same case in the Didache (spec 016, Clarifications)

## User Scenarios & Testing *(mandatory)*

**Irenaeus** led the church at Lyons in the late 2nd century. ***Against Heresies*** is his work in five books. A
**stop** is one numbered place in an illustrated scene of five mountains. It shows one chapter and one topic. A
**passage** is a numbered section, cited by book, chapter, and section, such as III.18.7. An **approved person** has
been approved by the school and has at least one of the five roles, as in spec 016.

### User Story 1 - Meet Irenaeus and walk the five peaks (Priority: P1)

An approved person opens Irenaeus, learns who he was and how near he stood to the apostles, then walks nine stops
through his five books.

**Why this priority**: It is the fast track itself. Without the walk, five long books have no way in.

**Independent Test**: Sign in as an approved guest with no class. Open the address, read "Start here", and visit
all nine stops on a computer, on a phone, and with only a keyboard.

**Acceptance Scenarios**:

1. **Given** an approved person, **When** they open Irenaeus, **Then** **Start here** is first on the page: who he
   was, the chain from Jesus to him, the time line, his writings, the two quotations, the note on estimated dates,
   the sources line, and **Begin the walk**, which leads to the scene.
2. **Given** the scene, **When** they look at it, **Then** they see the mountains with nine numbered stops, five book
   buttons, and the first stop's chapter and topic.
3. **Given** any stop, **When** they choose another by mouse, touch, or keyboard, or use a book button, Back, or On,
   **Then** its chapter and topic open, and the scene and the book buttons show where they are.
4. **Given** a stop, **When** they read it, **Then** the whole chapter is there with its edition's heading and
   passage numbers, its key phrases are bold, and beside it are the topic's answer and any "From class study"
   quotations, "Read with care" box, and "Compare" links.
5. **Given** a numbered note or a Bible reference button (✝), **When** they open it, **Then** the edition's note or
   reference is shown. They can close it with a button or Escape, and return to the place they were reading.
6. **Given** a Bible link, **When** they choose it, **Then** the passage opens in the King James Version in a new tab
   at Bible Gateway or YouVersion, whichever they chose. The choice is still set when they come back on the same
   device.
7. **Given** a phone, **When** they use the page, **Then** the picture may scroll sideways inside itself, the page
   itself does not, and no labels overlap.

---

### User Story 2 - Read and search all five books (Priority: P1)

A reader goes past the nine stops: reads any book from its preface to its end, and finds a word anywhere in the work.

**Why this priority**: The nine stops show 9 of 168 chapters. The rest is reached only this way.

**Independent Test**: Choose **Read it all**, open each of the five books, search for a word that is in several
books, and follow a result into a chapter that has no stop.

**Acceptance Scenarios**:

1. **Given** the stop by stop view, **When** they choose **Read it all**, **Then** one whole book is shown, with
   buttons for all five. **Go stop by stop** returns to the walk.
2. **Given** a reader who has not searched yet, **When** they first search, **Then** the page says that it is loading
   the books, and shows the results once all five are there.
3. **Given** a search, **When** it has results, **Then** every passage in the five books that has all of the words is
   counted, text in quotation marks matches exactly, the matches are marked, 30 show at a time, and **Show more**
   adds up to 30 more.
4. **Given** a result, **When** they choose it, **Then** they arrive at that passage: at its stop if its chapter has
   one, and otherwise in the chapter by itself, with a button back to the stop they left.
5. **Given** a book that cannot be loaded, **When** the reader opens it or searches, **Then** the page says so and
   offers **Try again**. Everything already loaded still works.

---

### User Story 3 - Find Irenaeus from the home page (Priority: P1)

An approved person sees the new fast track on the home page, and can still find the first one.

**Why this priority**: It is how anyone learns that Irenaeus is there.

**Independent Test**: Sign in as a guest and as a student. Follow the banner to Irenaeus, and **All fast tracks** to
the Didache.

**Acceptance Scenarios**:

1. **Given** an approved person with any role, **When** they look at the home page, **Then** the banner features
   Irenaeus, with a link straight to it and an **All fast tracks** link.
2. **Given** the list of fast tracks, **When** they open it, **Then** it shows Irenaeus first and the Didache second.
3. **Given** a person who is new, waiting, declined, or suspended, **When** they open the address of Irenaeus,
   **Then** they are told that they do not have access. A visitor is asked to sign in first.
4. **Given** the Didache, **When** an approved person opens it, **Then** it works as it did before.

### Edge Cases

- **A search shorter than three characters**: nothing is searched, no book is loaded, and no message is shown.
- **A search finds nothing**: the page says so. The text and the present stop stay as they are.
- **Some books fail during a search**: no partial results are shown, because a count that misses a book would
  mislead. The page says so, and **Try again** asks only for the books that are missing.
- **The reader moves on while a book is loading**: what they chose last is what is shown.
- **The search is changed while the books are loading**: the results are for what the box says now.
- **"Start here", the scene, the topic, and the "About" wording** do not wait for a book, and stay when one fails.
- **The page was open while a new version was released**: a book may no longer be found. The failure message says that
  loading the page again helps, and it MUST.
- **A reference that has no link** (21 of them): its words are shown, without a link.
- **A chapter with no Bible references**: "Scripture in this chapter" is left out.
- **The device does not let the site keep the Bible choice**: the choice works until the page is closed.
- **A reader who chose YouVersion in the Didache** chooses it once more here, because each fast track keeps its own
  choice.

## Requirements *(mandatory)*

### Functional Requirements

**The fast track**

- **FR-001**: The fast track MUST do everything in Stories 1 and 2, as the owner's chosen mockup, "Five peaks", does,
  except where this spec says otherwise.
- **FR-002**: There MUST be nine stops, in the mockup's order: The mosaic (I.8), One faith (I.10), One God (II.1),
  The apostles (III.1), Summing up (III.18), The law (IV.15), God's glory (IV.20), Resurrection (V.2), and New
  creation (V.36). The study data has 15 topics. The key phrases of all 15 MUST be bold wherever they appear, and
  the other six MUST NOT get a stop.
- **FR-003**: Search MUST cover the passages of all five books, and work as Story 2 says.
- **FR-004**: The page MUST carry the mockup's "About this text" and "About the links" wording, the choice of Bible
  site, the credit to Alexander Roberts and William Rambaut, *Ante-Nicene Fathers*, volume 1 (1885), and the
  statement that the work is not Scripture.
- **FR-005**: *Against Heresies*, its notes, "Start here", the topic answers, the quotations, and the boxes MUST NOT be
  reworded. Anything that looks wrong is reported to the owner ([What looks wrong](#what-looks-wrong)). Leftover web
  markup is removed, and its words kept (Clarifications).

**The text arrives whole**

- **FR-006**: An automatic check MUST prove these counts for each change:

  | What | Count |
  |------|-------|
  | Books | 5 |
  | Chapters, and prefaces | 168, and 5 |
  | Numbered sections | 745 |
  | Words | 214,233 |
  | Edition notes, and markers for them in the text | 786, and 787 |
  | Bible notes | 1,350 (21 of them have no link) |
  | Bible links | 1,408 |

- **FR-007**: The same check MUST find every key phrase in the passage it names, and a note for every marker. It MUST
  also fail if any word of the text, the notes, or the study data differs from the mockup's, or if web markup is left.
- **FR-008**: Every edition note and every Bible note MUST be possible to open. The one note that marks a chapter's
  heading, Book II's note 4, MUST have a button beside that heading. (Proposed: see Clarifications.)

**Loading**

- **FR-009**: Nothing of Irenaeus, except its title and description in the list, MUST be fetched until someone who may
  see it opens its page.
- **FR-010**: Then only the book being read MUST be fetched. At first that is Book I. The others MUST be fetched when
  they are read, or all of them when someone first searches. A book MUST NOT be fetched twice in one visit to the
  page.
- **FR-011**: The page MUST say when a book is loading and when one has failed, in a way that a screen reader
  announces. **Try again** MUST really ask for the book again. A browser test MUST prove it, because some browsers
  remember a failed file.

**Ways in and access**

- **FR-012**: Irenaeus MUST be first in the list of fast tracks, so that the banner features it. Its address MUST be
  `/fast-tracks/irenaeus`.
- **FR-013**: The same people MUST see it as see the Didache: approved people in all five roles, also in a support
  view. No role, ability, route, navigation link, or infrastructure MUST change. If one seems needed, the work stops
  and the owner is asked.
- **FR-014**: The Didache MUST work as before. None of its files MUST change.

**Safety and quality**

- **FR-015**: Nothing in it may be private. No private file name, folder path, email address, or identifier MUST
  appear on the page or be added to the repository, comments included.
- **FR-016**: The site's present rules about what a page may load or run MUST NOT be loosened. The page MUST work with
  no violation of them.
- **FR-017**: The page MUST be usable by keyboard and screen reader, with one main heading and no skipped heading level
  ([Heading order](#heading-order)). A move to a stop, a book, or a search result MUST take the keyboard's place with
  it.
- **FR-018**: At 320 pixels wide, the page MUST NOT scroll sideways, and labels MUST NOT overlap.

### Access

Unchanged from [spec 016](../016-fast-tracks/spec.md#access).

| | Visitor | New, waiting, declined, suspended | Guest, student, teacher, administrator, support |
|---|---|---|---|
| Irenaeus: banner, list, and page | No | No | Yes |

As with the Didache, the role check decides what the site shows and **does not keep the content secret**: someone
with technical skill could read it without an account. The text is in the public domain, and the study wording is
meant to be shared. No protected route is added to the service, so constitution VI.5 needs no new server check, for
the reasons in [spec 016](../016-fast-tracks/spec.md#access-stated-honestly).

### Out of Scope

Stops for the other six topics; the mockup's other four pictures, their stops, and the pair view; the
*Demonstration of the Apostolic Preaching*; searching the notes, headings, or topics; one Bible choice shared by all
fast tracks; an address for each stop or passage; recording what a person read; any change to the Didache, the home
page's layout, or the list page's own words; new wording in the text or the study layer.

### Access Patterns

Nothing is stored by the school, and no table or index changes.

| # | Who | Operation | How often | Size |
|---|-----|-----------|-----------|------|
| AP-1 | Any signed-in person | Reads their own account, to learn their abilities | On each visit, as today | One record |
| AP-2 | Reader of Irenaeus | Fetches one book, by its number | On opening a stop or book not yet loaded | One of 5 fixed files |
| AP-3 | Reader who searches | Fetches the books not yet loaded | Once a visit | Up to 5 fixed files |
| AP-4 | Reader of Irenaeus | Keeps and reads their choice of Bible site, on their own device | Rarely | One word |

### Key Entities

- **Book**: one of five, with its chapters, edition notes, and Bible notes. It is the unit that is loaded.
- **Chapter**: a number, or "Preface", the edition's heading, and its passages.
- **Passage**: a numbered section with its text and the places of its note markers.
- **Edition note** and **Bible note**: numbered within a book. A Bible note has words and perhaps links.
- **Topic**: a short answer with key phrases, and perhaps quotations, a "Read with care" box, and "Compare" links.
  There are 15.
- **Stop**: one topic, one chapter, and a place in the scene. There are nine.

## Wording

**Proposed, used for dev, owner may change.** Words inside the page are the mockup's, which the owner chose, and are
not repeated here. These are the only new ones.

### List and banner

| Part | Text |
|------|------|
| Title: list, banner, browser tab, and main heading | Irenaeus: Against Heresies |
| Description: list and banner | Walk through an early defense of the faith, five books in nine stops, with notes and Bible links. |

**Fast Track**, **Open this fast track**, and **All fast tracks** are the approved words of spec 016.

### Loading and failure

Book III stands for whichever book it is.

| When | Text | Button |
|------|------|--------|
| The page itself is loading, or fails | No change: "Loading…" and "The page could not be loaded. Load it again." | None |
| A book is loading | Loading Book III… | None |
| A book fails | Book III could not be loaded. If trying again does not help, load the page again. | Try again |
| The first search is loading the books | Loading all five books to search them… | None |
| A search cannot get all the books | The search needs all five books, and not all of them could be loaded. If trying again does not help, load the page again. | Try again |
| A search finds one passage | 1 passage found *(the mockup says "1 passages found")* | None |

### Privacy page

**No change.** The two points added by spec 016 already cover this fast track: Bible links go to the same two sites,
and "the choice is kept only on your device" is true of each fast track's choice. The date does not change either.

### Heading order

In the mockup, "Who was Irenaeus, and when?" is a second-level heading, and stands above the main heading, "Five
books, five peaks". That reads badly: a person who jumps to the main heading, as many screen reader users do on
arriving, lands below **Start here** and can miss it. The options:

| | Option | Effect |
|---|--------|--------|
| A | Keep the mockup's order | The main heading skips the part that is meant to come first |
| B | Make "Who was Irenaeus, and when?" the main heading | Right order, but it names the introduction and not the page |
| C | Add a visible page title above "Start here" | Right order, but changes the look that the owner chose |
| **D** | **Add a main heading above "Start here" that only screen readers get** | **Right order, and looks exactly like the mockup** |

**Option D is used for dev.** The main heading is the title, "Irenaeus: Against Heresies", the same words as the link
that led there and the browser tab. "Who was Irenaeus, and when?" and "Five books, five peaks" are both second-level
headings and keep the mockup's look.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On dev, an approved guest and a student each open Irenaeus from the home page banner, walk all nine
  stops, read all five books, and search them.
- **SC-002**: From the home page, an approved person reaches Irenaeus with 1 choice and the Didache with 2.
- **SC-003**: The automatic check finds every count in FR-006, 100% of the key phrases, and a note for 100% of the
  markers.
- **SC-004**: Someone who does not open Irenaeus downloads none of its text. Someone who opens it and stays at the
  first stop downloads 1 book of 5.
- **SC-005**: When a book fails once and then can be had, 1 use of **Try again** shows it, without loading the page
  again.
- **SC-006**: A full visit causes 0 violations of the site's loading rules: opening the page, moving between stops,
  searching across books, opening a note and a Bible reference, and reading another book.
- **SC-007**: At a width of 320 pixels, the page does not scroll sideways, and 0 labels in the scene overlap.
- **SC-008**: 100% of people without access who open the address are refused, and download none of it.
- **SC-009**: The Didache's own tests pass, unchanged.

## Cost Impact

No new service or resource. The only billable dimension touched is the delivery of web files. The five books are
about 1.5 MB, or 504 KB compressed, measured from the mockup's files:

| Book | I | II | III | IV | V |
|------|---|----|-----|----|---|
| Compressed, about | 91 KB | 108 KB | 95 KB | 128 KB | 81 KB |

So opening the page takes about 91 KB of text, and a search takes the rest once. A hundred people who each read or
search everything add about 50 MB. Expected added monthly cost: USD 0 at idle, and almost 0 at light load. The plan
states the sizes as built, and the owner is told if the cost is more than almost nothing.

## The Owner's Instructions for the Plan

From the owner's request. They limit how this is built, so they are for the plan and not requirements of their own.

- **Pattern**: follow the [guide to adding a fast track](../../../apps/web/src/features/fast-tracks/README.md): one new
  folder, `irenaeus/`, and one entry at the **start** of the list.
- **Source**: the mockup is in a separate project on the owner's computer, which is read-only. What is needed is
  copied here, and the build never depends on that project.
- **Left out**: the mockup's bar, links to other mockups, other four pictures with their stop lists, pair view, header,
  footer, fonts, and logo; the `file` fields of the study data; and every other mention of a private file or folder,
  including in comments. The choice of Bible site and the "About" wording move into the page, as for the Didache.
- **Build**: React and strict TypeScript, with the site's page frame, design tokens, fonts, and dove. The mockup is
  neither framed nor inserted as text. The present Content Security Policy stays, with no inline styles.
- **Separate from the Didache**: its code stays in its own folder, with its own browser storage key, and imports
  nothing from `didache/`. If sharing code would clearly be better, the plan proposes it and **the owner decides**.
- **Sizes**: the plan states the download sizes.
- **Tests**: the counts and checks of FR-006 and FR-007; a browser test of the visit in SC-006; the list with both fast
  tracks, the banner with Irenaeus, and **All fast tracks**; and someone without access refused at the address.

## What Looks Wrong

Found on 2026-12-27 by checking the mockup's data. Every count in FR-006 matches it. For dev, the text is carried over
as it is, faults included (only web markup is removed: Clarifications), and nothing here blocks dev. **The owner decides** what to correct.

**Decided.** The owner, 2026-12-29: "yes, accept all the recommendations and release to dev"
([spec 015](../015-open-sign-up/spec.md#accepted-before-the-opening)). Those changes are the other exceptions to FR-005 and
to the mockup's words in FR-007.

- [x] **III.22.2 is not numbered.** Corrected ([correct-faults.mjs](correct-faults.mjs)). It runs on inside III.22.1, so the chapter goes from 1 to 3, and a search result from
  it is cited as III.22.1. In III.18.1, the number is shown twice. Both have one cause: a note marker directly after
  the number in the source. *Recommended*: correct both. The counts would then be 745 sections and 214,233 words.
- [x] **One Bible link has no book number.** Corrected. Book V's Bible note 43, "1 Cor. ii. 14, 1 Cor. iii. 1", was cut in the wrong
  place. It links to "1 Corinthians 2:14,1" and "Corinthians 3:1". *Recommended*: correct the two links. The note's words
  and the count of links stay the same.
- [x] **Six topics are never shown** (spec 018 has since shown them beside one chapter each): Polycarp, Four Gospels, Adam, Eve and Mary, The cross, and The Spirit. Their key
  phrases are bold, as the owner asked, but their answers, three "From class study" quotations, and four "Read with
  care" boxes appear nowhere, as in the mockup. *Recommended*: leave it so for now.
- [x] **The key phrase of the last stop is one word**, "creation" (V.36.3), where the others are whole phrases. It is now
  "the creation shall be free from the bondage of corruption".
  *Recommended*: choose a longer phrase in the review of the bold phrases, below.

## Before the Next Production Release

This spec first covered dev only. Constitution IX.6 lets a feature deploy to production only if its spec includes
production, and a production release takes a whole version of the site.

- [x] **Settled by the owner on 2026-12-28**, together with the same item in
  [spec 016](../016-fast-tracks/spec.md#before-the-next-production-release): "yes, approve all three specs for production".
  This spec now includes production.

## Open Items Before Students Use It

For the owner. They do not block dev.

- [ ] Compare quoted passages with a printed or scanned copy of the 1885 volume, since the text was converted from
  Wikisource.
- [ ] Add a recent scholarly source for the topic answers and "Read with care" boxes. None was consulted.
- [x] Review "Start here", the topic answers, the bold phrases, and the "Read with care" wording. The date of Jesus'
  death (about 30–33) was not checked against a source. Accepted by the owner on 2026-12-29 with the date still
  unchecked.
- [x] Review what Books III and IV say about Jews and heretics before guests read them. Accepted on 2026-12-29: a box
  at III.21, IV.4, IV.18, IV.28, and IV.36, and no new box for the heretics. Those passages were found by searching,
  not by reading Books III and IV whole.
- [ ] Note that Irenaeus's other surviving work, the *Demonstration of the Apostolic Preaching*, is not included.
- [x] Review what is marked "proposed, used for dev, owner may change", and decide [What looks wrong](#what-looks-wrong).
  Accepted and decided on 2026-12-29.

## Assumptions

- A word is matched from its beginning, as in the mockup: "church" also finds "churches", and "arch" does not find
  "church".
- "Read it all" opens at Book I the first time, as in the mockup.
- The "From class study" labels, such as "Week 7, Galatians", are kept. They name no file.
- The mockup's class study quotations were checked word for word against their sources where the mockup was made. Those
  sources are private, so here the check is that the words equal the mockup's.

## Dependencies

- **Spec 016**, pull request 1, on `main` since 2026-12-27: the list, the banner, the route, the ability, and the two
  points on the privacy page.

## Done When

On dev, an approved guest and a student can each open Irenaeus from the home page banner, walk all nine stops, read all
five books, and search them. The Didache still works as before.
