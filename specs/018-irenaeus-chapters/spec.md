# Feature Specification: Chapter Navigation in the Irenaeus Fast Track

**Feature Branch**: `018-irenaeus-chapters`

**Created**: 2026-12-28

**Status**: Approved by the owner on 2026-12-28: "approved, have the senior-engineer plan it". They had been asked to
approve this spec and its new wording, the [subtitles](subtitles.md) included. Built and released to dev on 2026-12-28.
Approved for production by the owner the same day ([Before the next production
release](#before-the-next-production-release)).

**Input**: The owner's request of 2026-12-28: "the path of Book 1-5 is perfect with a subtitle of what they are
talking about. The book 1 example is chapter 8 as the focus, but i want to have some form of navigation for all the
other chapters at the same level. maybe some type of sub navigation below the Book Selectors ... when i click book 1 it
starts me at 8 but give me a sub navigation right below it that lets me access the other chapters in BOOK 1 with some
subtitle descriptions." Earlier: "still keep the main flows that are in place."

## In Short

*Against Heresies* has five books, with 168 chapters and 5 prefaces. The walk stops at nine of the chapters. Today the
others are reached only through **Read it all** or a search. This adds a **chapter bar** directly below the five book
buttons. It lists every chapter of the chosen book, each with a short subtitle, and one choice opens it.

This covers Irenaeus only. The chapter bar is also the convention for every fast track from now on, as the owner asked
on 2026-12-28: "this should become a convention for all fast tracks so add it to the styles". It is written in the
[fast track style](../../docs/fast-tracks/style/2026-fast-track-style.md#chapter-bar) and the
[new fast track form](../../docs/fast-tracks/style/new-fast-track-form.md), which change together with this spec. The
Didache is left for later.

## What Changes for a Reader

| | Today | With this spec |
|---|---|---|
| **Back** and **On** | Go from stop to stop: from I.8, On goes to I.10 | **Go chapter by chapter: from I.8, On goes to I.9** |
| The six topic notes with no stop | Shown nowhere | Each beside its own chapter |
| Going from stop to stop | The mountain picture, or Back and On | **The mountain picture only.** The chapter bar also marks each stop of the book |
| The picture, while reading a chapter that has no stop | Can be reached only by a search. The stop left behind stays marked | No stop is marked, because the reader is not at one |
| After opening a search result in a chapter with no stop | A "Back to stop 5" button | That button goes. **Back** now means the chapter before, and the chapter bar and the picture are the ways elsewhere |
| The button that leaves **Read it all** | "Go stop by stop", back to the last stop | "Go chapter by chapter", back to the chapter the reader left |

Everything else stays: **Start here**, the picture and its nine stops, the five book buttons and their subtitles, the
search, **Read it all**, the topic notes at the stops, the notes and Bible links, and the "About" wording
(with [one sentence added](#wording)).

## Clarifications

### Session 2026-12-28

The owner's answer to all three: "Show the unused topic notes, carry on between books, dev only".

- Q: Do the six topic notes that are written but never shown (spec 017) show beside their chapters? → A: Yes, each beside
  one chapter ([Topic notes without a stop](#topic-notes-without-a-stop)). They get no stop
- Q: What do Back and On do at the ends of a book? → A: They carry on into the next or previous book
- Q: Dev only, or production too? → A: Dev only. **Changed later that day**: production too ([Before the next production
  release](#before-the-next-production-release))

## User Scenarios & Testing *(mandatory)*

The **chapter bar** is the new part below the book buttons. An **entry** is one chapter or preface in it. A **stop** is
one of the nine numbered places in the picture. A chapter is cited by book and number: I.8 is Book I, chapter 8.

### User Story 1 - Open any chapter of a book from the bar (Priority: P1)

A reader chooses Book I, lands at chapter 8 as today, and sees right below the book buttons what else is in Book I. They
choose another chapter by its subtitle and read it.

**Why this priority**: It is what the owner asked for.

**Independent Test**: On a computer, choose each book in turn. From its chapter bar, open its preface, a chapter with no
stop, and its last chapter.

**Acceptance Scenarios**:

1. **Given** the page has just opened, **When** the reader looks below the book buttons, **Then** Book I is chosen, and
   the chapter bar shows its chapters around chapter 8, which is highlighted and marked "Stop 1".
2. **Given** any chapter, **When** they choose a book, **Then** it opens at its first stop, as today (I.8, II.1, III.1,
   IV.15, V.2), the chapter bar changes to that book, and the bar and the start of the chapter are both on the screen.
3. **Given** the chapter bar on a wide screen, **When** they look at it, **Then** six entries show, each with its number
   (or "Preface") and its short subtitle, and those with a stop also say "Stop" and its number.
4. **Given** the six entries, **When** they use the arrow for later or earlier chapters, **Then** the next six show, the
   chapter they are reading stays open, and at each end of the book the arrow that leads nowhere cannot be used.
5. **Given** the chapter bar, **When** they choose **All 31 chapters**, **Then** the whole of Book I shows as a grid, the
   preface included. Choosing an entry opens it and closes the grid. **Close the list** closes it and changes nothing.
6. **Given** an entry, **When** they choose it, **Then** the whole chapter opens with the edition's full heading, not
   reworded, and that entry becomes the highlighted one.
7. **Given** a chapter with no topic note, **When** it opens, **Then** no topic is shown beside it, and nothing suggests
   that one is missing.

---

### User Story 2 - Read on, chapter by chapter (Priority: P1)

A reader who finishes a chapter goes to the next one, or back one, without going up to the bar. A reader who wants only
the main path uses the picture.

**Why this priority**: Without it, a reader in a chapter between two stops has no way on, and Back and On would skip
what the chapter bar shows.

**Independent Test**: From I.8, use On until I.10 and Back until I.7. Then visit all nine stops with the picture.

**Acceptance Scenarios**:

1. **Given** I.8, **When** they choose **On to chapter 9**, **Then** I.9 opens at its start, and the chapter bar
   highlights it.
2. **Given** I.1, **When** they choose **Back to the preface**, **Then** the preface of Book I opens.
3. **Given** the last chapter of a book, or the preface of the next, **When** they look for On or Back, **Then**
   **On to Book II, preface** and **Back to Book I, chapter 31** (for Books I and II) take them across.
4. **Given** any chapter, **When** they choose a stop in the picture, **Then** its chapter and topic open as today, and
   the book buttons and chapter bar show where they are.
5. **Given** a chapter with a stop, reached in any way, **When** it opens, **Then** its topic is beside it, and the
   picture marks its stop. **Given** one without, **Then** the picture marks none.
6. **Given** one of the six chapters whose topic has no stop, such as III.11, **When** it opens, **Then** its topic,
   "Four Gospels", is beside it, and neither its entry nor the picture shows a stop for it.

---

### User Story 3 - Find a chapter on a phone (Priority: P1)

A reader on a phone sees one box with the present chapter and its subtitle. Tapping it opens the list.

**Why this priority**: Six entries side by side do not fit on a phone.

**Independent Test**: At 390 and at 320 pixels wide, open a chapter with no stop in each book, with touch only.

**Acceptance Scenarios**:

1. **Given** a phone, **When** they look below the book buttons, **Then** one box shows the present chapter ("Book I,
   chapter 8") and its short subtitle.
2. **Given** the box, **When** they tap it, **Then** the book's whole list opens directly below it, with the present
   chapter highlighted and in view, and the stops marked.
3. **Given** the open list, **When** they tap an entry, **Then** the list closes and the chapter opens. **When** they tap
   the box again instead, **Then** the list closes and nothing else changes.
4. **Given** a width of 320 pixels, **When** the box and the list are used, **Then** the page does not scroll sideways,
   and no subtitle is cut off.

### Edge Cases

- **The book is still loading, or could not be loaded**: the chapter bar works and shows all its subtitles. Choosing an
  entry shows that chapter's number and the loading or failure message of spec 017.
- **Looking through the bar or the list** loads no book. Only opening a chapter of another book does.
- **The reader chooses the chapter that is already open**: they are taken to its start.
- **A book is chosen while the list is open**: the list closes, and the book opens at its first stop.
- **A search result is opened**: the reader arrives at the passage as today. The book buttons and chapter bar show the
  book and chapter of the result, not of the place they left.
- **Read it all**: works as today. No book button is marked, and the chapter bar is not shown, because the whole book is
  on the page. Choosing a book button or a stop leaves it, as today.
- **A subtitle takes two lines**: it shows in full.
- **Large text, or a narrow window on a computer**: when six entries do not fit, the reader gets the phone's box.

## Requirements *(mandatory)*

### Functional Requirements

**The chapter bar**

- **FR-001**: Directly below the five book buttons, the page MUST show a chapter bar with every chapter of the chosen
  book and its preface: 32, 36, 26, 42, and 37 entries for Books I to V, 173 in all.
- **FR-002**: Each entry MUST show its number, or "Preface", and its short subtitle. The nine with a stop MUST also show
  "Stop" and its number. The present chapter MUST be highlighted, and not by color alone for a screen reader.
- **FR-003**: On a wide screen, the bar MUST show six entries at a time, with an arrow each way that moves by six. When
  a chapter opens, the six MUST include it. A button MUST open the whole book as a grid in place of the six.
- **FR-004**: Where six do not fit, the bar MUST be one box with the present chapter and its subtitle, which opens the
  whole list.
- **FR-005**: The five book buttons, their subtitles, and the chapter each one opens MUST stay as they are. After a
  choice of a book or an entry, the chapter bar and the chapter's heading MUST both be on the screen, at the two sizes
  of the design: 1240 by 860 and 390 by 800 pixels.
- **FR-006**: The chapter bar MUST always show the chapter being read, however the reader got there: a book button, an
  entry, a stop, Back, On, or a search result.

**Moving through the text**

- **FR-007**: Back and On MUST go to the previous and next chapter, and name it ([Wording](#wording)). From
  the last chapter of a book, On MUST go to the preface of the next, and Back from there MUST return. There MUST be no Back before the preface of Book I, and no On
  after V.36.
- **FR-008**: The picture MUST keep its nine stops, and stay the way to go from stop to stop. It MUST mark a stop only
  while that stop's chapter is being read.
- **FR-009**: Topic notes MUST show beside the nine stops' chapters as today, and each of the six topics without a stop
  MUST show beside its one chapter in [Topic notes without a stop](#topic-notes-without-a-stop), and nowhere else. No
  topic's wording changes, and no stop is added.

**The subtitles**

- **FR-010**: Each entry's short subtitle MUST be word for word the one that the owner approved in
  [subtitles.md](subtitles.md). An automatic check MUST prove that all 173 are there, one for each chapter and preface.
- **FR-011**: The edition's full heading MUST still stand above each chapter's text. Neither it nor any of the text,
  notes, or study wording may be reworded, and the checks of spec 017 (FR-006 and FR-007) MUST still pass.
- **FR-012**: The page MUST say, in "About this text", that the short subtitles are ours ([Wording](#wording)).

**What must not change**

- **FR-013**: **Start here**, the search, **Read it all**, the notes, the Bible links, and who may see the page MUST work
  as spec 017 has them, except for the changes in [What changes for a reader](#what-changes-for-a-reader).
- **FR-014**: The chapter bar MUST NOT cause any book to load. Opening a chapter MUST load only its own book, once.
- **FR-015**: The Didache MUST NOT change.

**Quality**

- **FR-016**: The chapter bar, its arrows, its list, and the box MUST be usable by mouse, touch, keyboard, and screen
  reader. Opening a chapter MUST take the keyboard's place to its heading, as today. The arrows MUST keep it where it is.
  Opening the list MUST move it to the present chapter's entry, and closing the list with its button or Escape MUST
  return it to that button.
- **FR-017**: At 320 pixels wide, the page MUST NOT scroll sideways, and no subtitle may be cut off or overlap.

### Topic Notes Without a Stop

Each stands beside a chapter that holds its key phrase. With the nine at the stops, 15 chapters have a note.

| Topic note | Chapter |
|---|---|
| Polycarp and the chain of witnesses | III.3 |
| Four Gospels | III.11 |
| Eve and Mary | III.22 |
| The Spirit and his gifts | III.24 |
| Adam: made to grow | IV.39 |
| Tree and cross | V.16 |

This settles what spec 017 left open under "Six topics are never shown". Their answers, "From class study" quotations,
and "Read with care" boxes have not been seen on the site before, and stay on that spec's list for the owner's review
before students use it.

### Access

Unchanged from [spec 017](../017-irenaeus/spec.md#access): approved people in all five roles.

### Out of Scope

The Didache; new stops, topics, or notes; any new wording except the subtitles and what is under [Wording](#wording); an
address of its own for each chapter; remembering or marking what a person has read; a chapter bar that follows the reader
down the page; a chapter bar in **Read it all**; searching the subtitles.

### Access Patterns

Nothing is stored by the school, and no table or index changes.

| # | Who | Operation | How often | Size |
|---|-----|-----------|-----------|------|
| AP-1 | Reader of Irenaeus | Gets the 173 subtitles, in the order of the books and chapters | With the page, once a visit | Fixed, about 5 KB |
| AP-2 | Reader of Irenaeus | Fetches one book, by its number (spec 017, AP-2) | On opening a chapter of a book not yet loaded | One of 5 fixed files |

### Key Entities

- **Entry**: one chapter or preface in the chapter bar: its book, its number, its short subtitle, and its stop if it has
  one.
- **Short subtitle**: a few plain words on what a chapter is about. Ours, not the edition's.
- **Chapter**, **stop**, and **topic**: as in [spec 017](../017-irenaeus/spec.md#key-entities).

## Wording

New wording, approved by the owner on 2026-12-28. The 173 subtitles are in [subtitles.md](subtitles.md). Book I stands for whichever
book it is.

| Where | Text |
|-------|------|
| Above the chapter bar | Chapters in Book I |
| An entry | Chapter 8, or Preface; the subtitle; and Stop 1 where there is one |
| Button that opens the grid, and closes it | All 31 chapters; Close the list |
| Arrows, for screen readers | Earlier chapters; Later chapters |
| Phone box | Book I, chapter 8, or Book I, preface; and the subtitle |
| Back and On | Back to chapter 7; Back to the preface; On to chapter 9 |
| Back and On between books | Back to Book I, chapter 31; On to Book II, preface |
| Leaving **Read it all** | Go chapter by chapter *(today: "Go stop by stop")* |
| One sentence added to "About this text" | The short chapter subtitles are ours; the edition's own heading stands above each chapter. |

Two small differences from the picture that the owner saw first:

- It said "All 32 chapters" for Book I, which has 31 chapters and a preface. The button now gives the number of
  chapters, and the list still includes the preface.
- On the phone, it showed the book buttons as numerals in one row, and "Back" and "Next". Since the book buttons are to
  stay as they are, the phone keeps today's, with their subtitles, and Back and On have the same words on every screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On dev, an approved person opens any of the 173 chapters and prefaces from the book buttons and chapter bar
  in at most 3 choices (book, list, entry), without **Read it all** or a search.
- **SC-002**: Each book button opens the same chapter as before, 5 of 5, and the picture still opens all nine stops.
- **SC-003**: 173 of 173 entries show their approved subtitle, and 173 of 173 chapters show the edition's own heading,
  unchanged.
- **SC-004**: After choosing any book, the chapter bar and the chapter's heading are both on the screen at 1240 by 860
  and at 390 by 800 pixels, 5 of 5 times.
- **SC-005**: Someone who opens the page and looks through all the lists without opening a chapter of another book
  downloads 1 book of 5, as before.
- **SC-006**: At 320 pixels wide, the page does not scroll sideways, and 0 subtitles are cut off.
- **SC-007**: Every action in Stories 1 to 3 can be done with only a keyboard, and the automatic accessibility check
  finds 0 problems.
- **SC-008**: The counts and word-for-word checks of spec 017 still pass, and the Didache's own tests pass unchanged.

## Cost Impact

No new service or resource. The only billable dimension touched is the delivery of web files. The subtitles add about
5 KB to a page that already brings about 90 KB (compressed) for its first book. Readers may open more books than before,
at about 80 to 130 KB each, once a visit. Expected added monthly cost: USD 0 at idle, and almost 0 at light load.

## Before the Next Production Release

This spec first covered dev only. Constitution IX.6 lets a feature deploy to production only if its spec includes
production, and a production release takes a whole version of the site.

- [x] **Settled by the owner on 2026-12-28**, together with the same item in
  [spec 017](../017-irenaeus/spec.md#before-the-next-production-release): "yes, approve all three specs for production".
  This spec now includes production.

## Assumptions

- The page still opens at stop 1, with Book I chosen.
- The six entries show two before the present chapter where the book has them, as in the picture.
- A chapter with no topic note uses the page's width as a chapter opened from a search does today.
- "Aeons" is spelled so in our subtitles, as in the picture, and "Æons" in the edition's headings.

## Dependencies

- **Spec 017**, on `main` since 2026-12-27: the Irenaeus page, its text, and its checks. Some of its tests state the old Back and
  On, "Back to stop 5", and "Go stop by stop", and will change with them.
- **The fast track style**: the changes to the two documents in `docs/fast-tracks/style/` that add the chapter bar
  belong on this spec's branch.

## Done When

An approved person can choose any book, see all its chapters with their approved subtitles right below, open any of them,
and read on chapter by chapter, on a computer and on a phone, while the picture still leads from stop to stop.
