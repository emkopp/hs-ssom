# Feature Specification: Keep the Reader's Place in the Irenaeus Fast Track

**Feature Branch**: `019-irenaeus-place`

**Created**: 2026-12-28

**Status**: Approved by the owner on 2026-12-28: "approved, yes to both, have the senior-engineer plan it". They had been
asked to approve this spec, its two questions, and its new wording. Dev only at first; approved for production the same day
([Before the next production release](#before-the-next-production-release)). Built, released to dev, and accepted on
2026-12-28 ([verification.md](verification.md#acceptance-t011-2026-12-28)). The owner's try on a real phone (T012) is open.

**Input**: The owner, 2026-12-28, after a UX review of the Irenaeus page: "yes, start the fixes and have the PM write
the spec". The spec covers four of the review's findings. The others are being fixed separately
([Dependencies](#dependencies)).

## In Short

Readers of *Against Heresies* lose their place in four ways. Each gets a small fix:

| Today | With this spec |
|---|---|
| Loading the page again returns to I.8. The browser's Back leaves the page | **The page address names what is being read**, so loading again, Back, Forward, and a copied link all lead there |
| At the end of a stop, nothing says how to reach the next one | **A quiet link below Back and On** leads up to the picture |
| **Read it all** opens Book I whatever is being read, and shows two rows of book buttons that do different things | It opens **the book being read**, and **one row**, the dark one, chooses the book |
| After opening a search result, there is no way back to the results | A **"Back to the results"** link |

Back and On still go chapter by chapter, and the picture is still the way from stop to stop, as the owner decided in
[spec 018](../018-irenaeus-chapters/spec.md).

## Clarifications

### Session 2026-12-28

The owner's answer to both: "approved, yes to both, have the senior-engineer plan it".

- Q: After signing in, should a person go on to the chapter whose link they opened? Today everyone lands on Courses or
  their account page, and each new browser tab asks for sign-in, so most people who open a shared link have to open it
  again in the same tab. → A: Yes, as its own small spec, next. It changes signing in for every page, and replaces a
  rule of spec 016 (FR-006, where people arrive after signing in). It is not part of this spec
- Q: Should "the address names the chapter" become a rule for every fast track? → A: Yes. One line is added to the
  [fast track style](../../fast-tracks/style/2026-fast-track-style.md) with this work (FR-012). The Didache follows
  later, as its own small change

## User Scenarios & Testing *(mandatory)*

A **stop**, a **chapter**, and the **chapter bar** are as in [spec 018](../018-irenaeus-chapters/spec.md). The **plain
address** is the one the home page and the list of fast tracks lead to. It names no chapter. A **step** is one entry in
the browser's history: what one press of the browser's Back undoes.

### User Story 1 - Come back to the chapter I was reading (Priority: P1)

A reader at III.11 loads the page again, or returns to a phone that has closed the page in the background, and is still
at III.11. The browser's Back takes them to the chapter before that, not off the page.

**Why this priority**: Losing the place in a work of 168 chapters is the worst of the four findings.

**Independent Test**: Signed in, open five chapters in five ways: a book button, the chapter bar, the picture, On, and a
search result. Load the page again. Go Back five times and Forward five times. Copy the address and open it again in
the same tab.

**Acceptance Scenarios**:

1. **Given** any chapter or preface, **When** the reader loads the page again, **Then** the same one opens, with its
   heading and the chapter bar on the screen, its topic if it has one, and its stop marked if it has one.
2. **Given** a reader who opened I.8, I.9, and III.1 in that order, **When** they use the browser's Back twice and
   Forward once, **Then** they see I.9, I.8, and I.9, each at its start.
3. **Given** the address of a chapter, **When** a person who may see the page and is signed in in that tab opens it,
   **Then** they land at that chapter. **Start here** is above it, as always.
4. **Given** the plain address, **When** it is opened, **Then** the page starts at **Start here**, with I.8 below, as
   today. The site does not remember an earlier visit.
5. **Given** a phone, **When** the reader returns in any of these ways, **Then** the box shows that chapter and its
   subtitle, the list is closed, and the chapter's heading is on the screen.

---

### User Story 2 - Find the next stop (Priority: P2)

A reader who finishes a stop's chapter sees how to go on along the main path.

**Why this priority**: The path of nine stops is the heart of the fast track, and the reader is far below the picture
when they need it.

**Independent Test**: Visit all nine stops, using the link at the end of each to reach the picture. Open I.9 and III.11
and see no such link.

**Acceptance Scenarios**:

1. **Given** stops 1 to 8, **When** the reader comes to the end of the chapter, **Then** a quiet link below Back and On
   says "Choose the next stop in the picture". It leads up to the picture, where their stop is still marked.
2. **Given** stop 9 (V.36), which is also the end of the work, **When** the reader comes to its end, **Then** the link is
   there with the words "Back to the picture". There is no On, as today.
3. **Given** a chapter without a stop, also one of the six that have a topic, **When** the reader comes to its end,
   **Then** there is no such link.

---

### User Story 3 - Read the whole of the book I am in (Priority: P2)

A reader at IV.20 chooses **Read it all** and gets Book IV. One row of book buttons, the dark one, moves between books.

**Why this priority**: Two rows with the same names that do different things cannot be guessed.

**Independent Test**: From a chapter of each book, choose **Read it all**. Change books with the dark buttons, load the
page again, and choose **Go chapter by chapter**.

**Acceptance Scenarios**:

1. **Given** any chapter, **When** the reader chooses **Read it all**, **Then** the whole of that chapter's book shows,
   its dark book button is marked, and the round row of book buttons is gone.
2. **Given** **Read it all**, **When** they choose a dark book button, **Then** that whole book opens at its preface, and
   **Read it all** stays on.
3. **Given** **Read it all**, **When** they choose **Go chapter by chapter**, **Then** they are back at the chapter they
   left, if the book is still the same. If they changed books, the book they changed to opens at its first stop, as
   its button does outside **Read it all**.
4. **Given** **Read it all**, **When** they choose a stop in the picture or a search result, **Then** it opens chapter by
   chapter, as today.
5. **Given** **Read it all** in Book IV, **When** the page is loaded again, **Then** Book IV shows whole, at its start.
   The browser's Back leads to what was shown before.

---

### User Story 4 - Go back to the search results (Priority: P2)

A reader who opened one of 40 results goes back to the list and tries the next one.

**Why this priority**: Without it, comparing results means scrolling up past a long chapter each time.

**Independent Test**: Search for a word with more than 30 results, use **Show more**, open a late result, and go back to
the results from the heading, and again from the end of the chapter.

**Acceptance Scenarios**:

1. **Given** a search with results, **When** the reader is in any chapter, **Then** a "Back to the results" link stands
   at the chapter's heading and beside Back and On.
2. **Given** a result that the reader opened, **When** they choose the link, **Then** they are at that result in the
   list, and the list is as they left it, including what **Show more** added.
3. **Given** an empty search box, a search that found nothing, or **Read it all**, **When** they look, **Then** the link
   is not there.

### Edge Cases

- **An address with a book or chapter that does not exist**, such as II.99: the page opens as from the plain address,
  and the address becomes the plain one. No message, and no added step.
- **The chapter or book already open is chosen again**: the reader goes to its start, as today. No step is added.
- **Back to where the visit began**: the first press of Back past the first chapter chosen shows I.8, if they came by the
  plain address. The next one leaves the page.
- **The list of chapters is open when Back or Forward is used**: it closes, and the bar shows the chapter opened.
- **Back after opening a search result** leads to the chapter read before it. The search and its results stay, and the
  link leads to them.
- **Loading again during a search**: the chapter stays. The search box is empty.
- **"Back to the results" after moving on to other chapters** leads to the result opened last. If none was opened from
  this search, it leads to the start of the results.
- **The book of the address is loading, or cannot be loaded**: the chapter's number shows with the messages and **Try
  again** of spec 017, and the reader stays at that chapter when the text arrives.
- **A visitor who is signed out** is asked to sign in, as on every page, and then arrives where everyone does
  ([Clarifications](#clarifications)). **A person without access** is told so, as today. Neither gets any of the text.

## Requirements *(mandatory)*

### Functional Requirements

**The place in the address**

- **FR-001**: The page address MUST name what is being read: one of the 173 chapters and prefaces, or one of the five
  books in **Read it all**. Opening that address, loading the page again, Back, and Forward MUST show it, from its
  start. The keyboard's place MUST go with it, as when a chapter is chosen.
- **FR-002**: Each change of what is being read MUST add one step, however it was made: a book button, the chapter bar,
  a stop, Back or On, a search result, or **Read it all** and leaving it. Nothing else may add one: not the arrows, the
  lists, notes, typing a search, or the two new links.
- **FR-003**: The plain address MUST open the page as today. The home page and the list of fast tracks MUST keep leading
  to it.
- **FR-004**: The address MUST hold only the book and the chapter. It MUST NOT hold a passage, the words of a search, the
  choice of Bible site, or anything about the person. The school MUST NOT store or record what a person read.
- **FR-005**: An address that names nothing in the work MUST open the page as the plain address does.
- **FR-006**: Opening the address of a chapter MUST load only that chapter's book.

**The way to the next stop**

- **FR-007**: At the nine stops' chapters, and no others, a link below Back and On MUST lead to the picture, and take the
  keyboard's place there. It MUST look quieter than Back and On.

**Read it all**

- **FR-008**: **Read it all** MUST open the book being read. While it is on, the five dark book buttons MUST choose the
  book shown, and mark it. The round row MUST go. Leaving it MUST work as Story 3, scenario 3 says.

**Back to the results**

- **FR-009**: While a search has results and a chapter is shown, a link at the chapter's heading and one beside Back and
  On MUST lead to the results, and take the keyboard's place to the result opened last.

**Quality**

- **FR-010**: Both links MUST be usable by mouse, touch, keyboard, and screen reader. At 320 pixels wide, the page MUST
  NOT scroll sideways. The chapter bar and the chapter's heading MUST still both be on the screen at the sizes in spec
  018 (FR-005).
- **FR-011**: The text, notes, topics, and subtitles, the Didache, who may see the page, and signing in MUST NOT change.

**The rule for every fast track**

- **FR-012**: The fast track style MUST say that the page address names the chapter being read.

### What This Replaces in Specs 017 and 018

| Where | What it says | Now |
|---|---|---|
| 017, Story 2, scenario 1 | **Read it all** has "buttons for all five" of its own | The dark book buttons choose the book (FR-008) |
| 017, FR-010 | "At first that is Book I" | At first it is the book that the address names, and Book I from the plain address (FR-006) |
| 017, Assumptions | "Read it all" opens at Book I the first time | It opens the book being read (FR-008) |
| 017, Out of Scope | "an address for each stop or passage" | Each stop has the address of its chapter. A passage still has none |
| 018, What Changes for a Reader, last row | Leaving **Read it all** leads "back to the chapter the reader left" | Only if the book is still the same (Story 3) |
| 018, Edge Cases, "Read it all" | "No book button is marked", and choosing a book button leaves it | The shown book is marked, and a book button stays in it. The chapter bar is still not shown, and a stop still leaves it |
| 018, FR-005 | The book buttons, and the chapter each one opens, stay as they are | True outside **Read it all** only |
| 018, FR-013 | **Read it all** works as spec 017 has it | Except for FR-008 here |
| 018, Out of Scope | "an address of its own for each chapter" | In scope (FR-001) |
| 018, Assumptions | The page opens at stop 1, with Book I chosen | From the plain address only (FR-003) |

Everything else in both stays in force.

### Privacy

**The privacy page needs no change.** Checked on 2026-12-28:

- The site keeps no record of the page addresses people open. Its technical records are of requests to its service, and
  leave out the address.
- Other sites are not told the address of the page that a Bible link was on.
- The address names a chapter of a public book, and nothing about the reader. The browser keeps it in its own history on
  the device, as it does for any page.

If the site ever starts to record page addresses, the privacy page MUST be looked at again, because such a record could
show what someone read.

### Access

Unchanged from [spec 017](../017-irenaeus/spec.md#access): approved people in all five roles.

### Out of Scope

- Arriving at the chapter after signing in, which gets its own spec next ([Clarifications](#clarifications)).
- The Didache, which follows later ([Clarifications](#clarifications)).
- An address for a passage or a search; the exact line where the reader was; continuing an earlier visit from the home
  page; marking what was read; a button that copies the link; the chapter's name in the browser tab.
- The five fixes on `irenaeus-ux-fixes` ([Dependencies](#dependencies)).

### Access Patterns

Nothing is stored by the school, and no table or index changes.

| # | Who | Operation | How often | Size |
|---|-----|-----------|-----------|------|
| AP-1 | Reader of Irenaeus | Fetches one book, by the number in the address (spec 017, AP-2) | On opening or loading the page again, and on a chapter of a book not yet loaded | One of 5 fixed files |

## Wording

Approved by the owner on 2026-12-28. Nothing else on the page is reworded.

| Where | Text |
|-------|------|
| Below Back and On, at stops 1 to 8 | Choose the next stop in the picture |
| Below Back and On, at stop 9, which has no next stop | Back to the picture |
| At the chapter's heading and beside Back and On, during a search | Back to the results |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For 173 of 173 chapters and prefaces, and 5 of 5 whole books, opening the address shows the right one.
- **SC-002**: After five chapters opened in the five ways of Story 1, loading again keeps the place 5 of 5 times, and Back
  and Forward show the right chapter every time.
- **SC-003**: From the end of stops 1 to 8, the next stop is 2 choices away: the link, and the stop.
- **SC-004**: **Read it all** opens the book being read from 5 of 5 books, and the page never shows two rows of book
  buttons.
- **SC-005**: From an opened result, 1 choice leads back to that result in the list.
- **SC-006**: Opening the address of a chapter downloads 1 book of 5.
- **SC-007**: Every action in the four stories can be done with only a keyboard, the page does not scroll sideways at 320
  pixels, and the automatic accessibility check finds 0 problems.
- **SC-008**: The Didache's own tests, and the counts and word-for-word checks of spec 017, pass unchanged.

## Cost Impact

No new service or resource. The only billable dimension touched is the delivery of web files. Loading the page again may
fetch one book, at about 80 to 130 KB, as today. Expected added monthly cost: USD 0 at idle, and almost 0 at light load.

## Before the Next Production Release

This spec first covered dev only. Constitution IX.6 lets a feature deploy to production only if its spec includes
production, and a production release takes a whole version of the site.

- [x] **Settled by the owner on 2026-12-28**, when they approved
  [spec 020](../020-reading-progress/spec.md#questions-for-the-owner), whose third recommendation is production for both:
  "yes, approve spec 020 with all four recommendations". This spec now includes production.

## Assumptions

- A long read makes many steps, one for each chapter, as in most online books. The site's own links leave the page
  in one choice.
- Returning to the start of the chapter, and not to the exact line, is enough.
- Addresses are meant to be shared, so a later change to the page keeps them working.

## Dependencies

- **Specs 017 and 018**, on `main`. Some of their tests state the old **Read it all**, and will change with it.
- **The branch `irenaeus-ux-fixes`** changes the same page: the topic note under the heading on phones, the picture
  sliding to the present stop, the book buttons staying in view on wide screens, tap areas, and even list boxes. It
  should be merged before this is built. The link to the picture is most useful on a phone once the picture slides.

## Done When

On dev, an approved person can load the page again, go Back and Forward, and open a chapter's address in a tab where they
are signed in, and be at the right chapter each time; go from the end of a stop to the next one; read the whole of the
book they are in; and return from a search result to the list.
