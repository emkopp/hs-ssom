# Feature Specification: Reading Progress in the Fast Tracks

**Feature Branch**: `020-reading-progress`

**Created**: 2026-12-28

**Status**: Approved by the owner on 2026-12-28: "yes, approve spec 020 with all four recommendations". They had been asked to
approve it with its [wording](#wording), and had seen the pictures. Dev and production. Planned in [plan.md](plan.md) and built; not yet accepted.

**Input**: The owner, 2026-12-28: "I like the UX suggestions, i want to add to it a state management tracked on the
browser for the site.  Also, i would like to collect nice green check circles when a person confirms reading a section to
show progress.  We can keep this all on the browser for now, but keep it in a structure that i will be able to save it to
backend in the future tracking progress and completion.  May consider sending a factrack foundations certificate in the
future (not now)."

"The UX suggestions" are [spec 019](../019-irenaeus-place/spec.md), which is approved and planned. This is a spec of its
own that builds on it, because it covers both fast tracks and 019 only Irenaeus.

## In Short

| Today | With this spec |
|---|---|
| Nothing shows what a reader has read | At the end of each chapter the reader can check **I have read chapter 8**. A green check circle then shows it there and wherever that chapter is listed |
| No sense of how far along they are | Counts: "4 of 9 stops read" for the whole, "4 of 26 read" on each book |
| Each visit starts from the beginning | The page offers **Continue at Book III, chapter 11** |

It is all kept in the reader's browser. The school neither receives nor sees it.

**What "for the site" covers in this first version**: the two fast tracks, the Didache and Irenaeus, and nothing else.
The home page, the list of fast tracks, courses, and administration do not change.

## Questions for the Owner

**Answered on 2026-12-28**: "yes, approve spec 020 with all four recommendations". So each recommendation below is the
decision, and the spec is written to match.

1. **What counts as completing a fast track?** Recommended: **every stop read**, so 9 of 9 in Irenaeus and 16 of 16 in the
   Didache. The nine stops are what the fast track promises. All of *Against Heresies* is about 214,000 words, many hours
   of reading. The whole work is counted too, but as an extra.
2. **Whose progress is it on a shared computer?** Recommended: **each account has its own**, kept after signing out. The
   next person to sign in there sees only theirs. The other choice, clearing it at sign-out, would lose the progress of
   everyone who signs out.
3. **Dev only, or production too?** Recommended: **include production, for this spec and for 019 together**. The owner
   still starts each production release. If either stays dev only, it holds back every later production release until that
   is settled (constitution IX.6).
4. **May the `architect` write one short decision record (ADR) first**, on how the progress is structured? Recommended:
   **yes**. Every later fast track, and the service one day, would rely on it, so it is costly to change. No new library is
   expected.

## User Scenarios & Testing *(mandatory)*

A **section** is one chapter or preface: 16 in the Didache, and 173 in Irenaeus (168 chapters and 5 prefaces). A **stop**
is a numbered place in the picture, and belongs to one section: all 16 in the Didache, and 9 in Irenaeus. A **part** is a
book of Irenaeus or one of the Didache's four parts. A section is **read** when the reader has said so, and not undone it.
The **plain address**, a **step**, and **Read it all** are as in [spec 019](../019-irenaeus-place/spec.md).

### User Story 1 - Check off what I have read (Priority: P1)

A reader comes to the end of a chapter and checks it off. A green check circle fills, and the counts go up.

**Why this priority**: It is what the owner asked for.

**Independent Test**: In each fast track, check off a stop's chapter, look at each place that shows it, and undo it. Do the
same in **Read it all**, on a phone, and with only a keyboard.

**Acceptance Scenarios**:

1. **Given** a section that is not read, **When** the reader comes to the end of its text, **Then** a check control above
   Back and On says "I have read chapter 8" (or "I have read the preface"), with an empty circle.
2. **Given** that control, **When** they choose it, **Then** its circle becomes a green check. The same check shows at the
   chapter's heading, on its entry in the chapter bar, and on its stop in the picture if it has one, and the counts go up.
   The reader stays where they are.
3. **Given** a read section, **When** they choose the control again, **Then** it is no longer read, everywhere.
4. **Given** a reader who scrolls to the end, stays for an hour, or chooses On, **When** they have not chosen the control,
   **Then** nothing is marked as read.
5. **Given** **Read it all**, **When** they come to the end of any chapter, **Then** it has its own control, which names
   that chapter.

---

### User Story 2 - See how far I am (Priority: P1)

A reader sees at a glance what they have read, what is left, and when they are done.

**Why this priority**: The checks show progress only if they are seen together.

**Independent Test**: Read all but one section of Book III and all but one of the nine stops. Check off the last ones.

**Acceptance Scenarios**:

1. **Given** Irenaeus with 4 stops and 38 sections read, **When** the reader looks below the picture, **Then** they see
   "4 of 9 stops read" first and, more quietly, "38 of 173 chapters and prefaces read". The Didache has one count, "6 of
   16 chapters read".
2. **Given** a part with some sections read, **When** they look at its button, **Then** it says "4 of 26 read". With none
   read, it looks as it does today. With all read, it has the check and "All read".
3. **Given** the last stop, **When** they check it off, **Then** the count becomes a check with "All 9 stops read" (or "All
   16 chapters read"). There is no celebration, message box, or mention of a certificate.
4. **Given** a phone, **When** the list of chapters is closed, **Then** the box shows the check if the present chapter is
   read. **When** it is open, **Then** each read entry has one.

---

### User Story 3 - Come back and go on (Priority: P1)

A reader returns days later in the same browser. Their checks are there, and one choice takes them to where they were.

**Why this priority**: Progress that is gone the next day is worth nothing, and Irenaeus takes many visits.

**Independent Test**: Read and check off a few chapters, sign out, close the browser, sign in again, and open both fast
tracks. Then sign in as someone else in the same browser.

**Acceptance Scenarios**:

1. **Given** checks from an earlier visit, **When** the same person signs in again in the same browser, **Then** all of
   them are there.
2. **Given** an earlier visit that ended at III.11, **When** they open Irenaeus at its plain address, **Then** the page
   opens as today, and **Start here** also offers "Continue at Book III, chapter 11" with its subtitle. Choosing it is like
   choosing that chapter.
3. **Given** the address of a chapter, **When** they open it, **Then** that chapter shows, whatever was remembered, and
   there is no offer.
4. **Given** a first visit, or one on which the reader never went to a chapter, **When** they open the page, **Then** there
   is no offer.
5. **Given** one person's progress in a browser, **When** another person signs in there, **Then** they see only their own:
   no check, count, or offer of the first person's.

---

### User Story 4 - Know where my progress is kept (Priority: P2)

A reader knows that the checks live in this browser only, and is told when even that does not work.

**Why this priority**: Someone who checks off 60 chapters on one device and finds none on another would feel misled.

**Independent Test**: Read the sentence under the count, the About part, and the privacy page. Block the browser from
keeping data, and use both fast tracks.

**Acceptance Scenarios**:

1. **Given** either fast track, **When** the reader looks at the count, **Then** a sentence says that the progress is kept
   only in this browser and that the school does not see it, also before the first check.
2. **Given** a browser that keeps nothing, **When** they use the page, **Then** everything else works, the checks work
   until the page is closed or loaded again, and the sentence says so.
3. **Given** a support person viewing the site as someone else, **When** they open a fast track, **Then** they see no
   progress, their own or the other person's. Checks can be tried and are not kept, and the sentence says so.

### Edge Cases

- **The text is loading or failed to load**: there is no check control until the text is there. The checks and counts show.
- **The browser's storage is full**: as if it keeps nothing. What was kept before stays.
- **What was kept is damaged**: what can be read is used and the rest ignored. No error, and nothing else on the page is
  affected.
- **It was kept by an older version of the site**: it is carried over, and nothing is lost.
- **It was kept by a newer version**, for example after a release was taken back: it is not used, changed, or removed. The
  page works as if the browser keeps nothing.
- **The same fast track is open in two tabs**: a check made in one never removes one made in the other. Each tab shows both
  at the latest when it is loaded again.
- **The reader's browser data is cleared, by them or by the browser**: the page starts empty, as on a first visit.
- **A kept section no longer exists in the fast track**: it is not shown or counted, and not removed.
- **The remembered chapter is already read**: the offer still leads there. On is one choice away.
- **A read section is checked off again after an undo**: it counts once, with the new time.
- **The sign-in ends while someone is reading**: what they check off is still kept as theirs.

## Requirements *(mandatory)*

### Functional Requirements

**Confirming**

- **FR-001**: Each section of both fast tracks MUST have one check control after its text, also in **Read it all**. It MUST
  name its section, and be the only way to mark a section as read. Scrolling, time, or moving on MUST NOT mark it.
- **FR-002**: Choosing the control again MUST undo it. Neither may move the reader, open another chapter, or add a step.
- **FR-003**: A stop MUST count as read exactly when its section is read.

**Showing it**

- **FR-004**: A read section MUST show the green check at its heading, on its entry in the chapter bar (the row, the grid,
  and the phone's box and list), and on its stop in the picture.
- **FR-005**: Each part's button MUST show how many of its sections are read, as in Story 2.
- **FR-006**: The page MUST show one overall count below the picture, always there: stops first in Irenaeus, then sections;
  chapters in the Didache. The count that a check changes MUST also stand beside the control, except in **Read it all**:
  the stops at a stop, and the sections of the book at any other chapter.
- **FR-007**: A fast track MUST count as completed when all its stops are read, and stop counting so if one is undone.

**Remembering**

- **FR-008**: For each account, the browser MUST keep which sections were read, and for each fast track the last chapter
  the reader went to. A chapter counts when the reader chose it in any way or opened its address. What shows under **Start
  here** on arrival, and **Read it all**, do not count.
- **FR-009**: At the plain address, the page MUST offer to continue at the last chapter, in **Start here** below its first
  sentence. It MUST NOT go there by itself. In Irenaeus, choosing the offer adds a step as spec 019 (FR-002) has it.
- **FR-010**: An address that names a chapter or book MUST always decide what opens.
- **FR-011**: Progress MUST be shown only to the account it belongs to, and stay after signing out. While signed out, none
  may show.
- **FR-012**: The choice of Bible site MUST stay as it is: one for each fast track, for everyone who uses that browser.
  Nothing else may be remembered: not searches, open notes, the exact line, **Read it all**, or how long someone read.

**Ready for later**

These say what MUST be possible later without losing what readers have by then. None of it is built now. The format belongs
to the plan.

- **FR-013**: What is kept MUST name the fast track and the section by lasting names that do not depend on a title,
  subtitle, or position in a list. A name MUST NOT be changed or used again for something else. It MUST also hold when each
  section was confirmed, and the version of the format.
- **FR-014**: It MUST hold no name, email address, role, class, or text that someone wrote. Whose it is MUST be told by the
  account's lasting ID alone, which says nothing about the person to someone else at the computer.
- **FR-015**: It MUST be possible later to:
  - send one person's progress to the service, and send it again with no doubling;
  - merge the progress of two devices, with the same result in either order. For each section, the latest act wins, so an
    undo is not brought back to life by an older check. This means that an undo and its time are kept too;
  - work out from it alone whether, and when, each fast track was completed, also for several fast tracks together.
- **FR-016**: Nothing kept may be sent to the school or anyone else. Readers are told so. If that ever changes, they MUST be
  told before anything already kept is sent.

**When keeping does not work**

- **FR-017**: Blocked, full, cleared, damaged, older, or newer storage MUST never stop the page, show an error, or hide any
  text. It MUST behave as under [Edge Cases](#edge-cases), and the sentence under the count MUST say when nothing is kept.
- **FR-018**: In a support view, no progress may be shown from or kept in the browser.

**Quality**

- **FR-019**: The check control MUST work by mouse, touch, keyboard, and screen reader, with a tap area at least 44 pixels
  high. The keyboard's place MUST stay on it. A screen reader MUST hear what it is for, whether it is checked, and the new
  count.
- **FR-020**: Read MUST never be shown by color alone: the check mark is its sign, and each place that shows it MUST also
  say it in words to a screen reader.
- **FR-021**: The green disc MUST stand out by at least 3 to 1 from what touches it, and the white check from the disc, on
  every background, the marked chapter's Deep flame included ([The Look](#the-look)).
- **FR-022**: At 320 pixels wide, this work MUST NOT make the page scroll sideways. The chapter bar and the heading MUST
  still both be on the screen at the sizes of spec 018 (FR-005).
- **FR-023**: The texts, notes, topics, subtitles, the stops, who may see the pages, and signing in MUST NOT change.

**Words and rules**

- **FR-024**: The privacy page MUST say what is kept, before or together with the release of this work to that site.
- **FR-025**: The fast track style MUST describe the check control, the counts, and the offer to continue, for every later
  fast track. The brand style MUST name the green and its use.

### The Look

Designed on 2026-12-28. The approved pictures are in
[docs/design/mockups/reading-progress](../../design/mockups/reading-progress/): real pages with the design drawn in.
Where a picture and the [wording](#wording) differ, as in the support line of `11-mark-sheet.png`, the wording is right.

- **The mark**: a green disc with a white check and a white ring, the same everywhere. It sits on the top right corner of a
  chapter's entry, so that it takes no room from the words. Unread entries stay as they are today.
- **The check control**: a large circle and its words in one outlined shape, quieter than On. The design uses one control
  that is chosen again to undo, not a button that turns into "Read" and "Undo", so nothing moves.
- **The green is new**: `#1E7B34`, for "read" only. The site has no green today.

| Behind the mark | The green against it, without a ring |
|---|---|
| White | 5.33 |
| Peach (the chapter bar) | 4.81 |
| Ink (the other parts, chapter 5 of the Didache) | 3.23 |
| The sky in the pictures, at its darkest | 3.01 |
| The far hills in the pictures | 2.56, too little |
| The dark ground in the pictures | 1.61, too little |
| Deep flame (the marked chapter, the chosen part) | 1.12, too little |

So the white ring is needed, and is part of the mark: the green then always touches white, at 5.33. The white check on the
green has the same.

### What This Replaces in Earlier Specs

| Where | What it says | Now |
|---|---|---|
| 016, Out of Scope | "recording what a person read or how far they got" | Kept in the reader's own browser. Still out of scope for the school |
| 017, Out of Scope | "recording what a person read" | The same |
| 018, Out of Scope | "remembering or marking what a person has read" | In scope |
| 019, Story 1, scenario 4 | "The site does not remember an earlier visit" | The page still opens at **Start here**, with an offer to continue (FR-009) |
| 019, FR-002 | Lists what adds a step | The offer to continue is one more way to choose a chapter. The check control adds none |
| 019, FR-003 | The plain address opens the page "as today" | With the offer, the counts, and the checks |
| 019, Out of Scope | "continuing an earlier visit from the home page; marking what was read" | Marking is in scope. Continuing is offered on the fast track's page, and still not on the home page |

019's rule that the school MUST NOT store or record what a person read (FR-004) stays in force. Everything else in the four
specs does too.

### Access

Unchanged: approved people in all five roles, guests included. Everyone who can open a fast track is signed in, so there is
always an account that the progress belongs to.

### Honest Limits

- **It is on one browser on one device.** Another device, or another browser on the same one, starts empty.
- **It can be lost** when someone clears the browser's data, or uses a private window. Some browsers, Safari among them,
  remove it by themselves when the site has not been visited for a week or so.
- **It is not secret from others who use the same browser.** The site shows each account only its own, but a person with
  technical skill could look up what is kept.
- **It is the reader's word, not proof.** They can check off what they did not read, and change what is kept. A later
  certificate has to decide whether that is enough.

### Out of Scope

- Saving progress in the service, moving it between devices, and anyone at the school seeing it.
- The certificate, or any mention of one.
- Checks or an offer to continue on the home page, its banner, the list of fast tracks, or in courses.
- A button that clears all progress; reminders, scores, or streaks; checking off a single passage or a whole book at once.
- An address for each Didache chapter, and arriving at a chapter after signing in. Both are planned as small works of their
  own ([spec 019](../019-irenaeus-place/spec.md#clarifications)).
- One choice of Bible site for all fast tracks.

### Access Patterns

Nothing is stored by the school, and no table or index changes. All of this is in the reader's browser.

| # | Who | Operation | How often | Size |
|---|-----|-----------|-----------|------|
| AP-1 | Reader | Reads their own progress in one fast track, by account and fast track | On opening it | At most 189 sections in both together |
| AP-2 | Reader | Marks one section as read, or undoes it | At most once for each chapter read | One section and a time |
| AP-3 | Reader | Replaces the last chapter they went to, by account and fast track | On each chapter | One section and a time |

If progress is saved in the service later, that spec lists its own patterns.

### Key Entities

- **Section**: a chapter or preface of one fast track, with a lasting name.
- **Confirmation**: an account, a fast track, a section, whether it is read or undone, and when that was last changed.
- **Last chapter**: an account, a fast track, a section, and when the reader went there.
- **Completion**: worked out, not kept: all stops of a fast track are read. The latest confirmation says when.

## Wording

**Approved by the owner on 2026-12-28**, with the spec. Numbers, books, and chapters stand for whichever apply. Nothing else on
the pages is reworded.

### In the Fast Tracks

| Where | Text |
|-------|------|
| Check control | I have read chapter 8 · I have read the preface |
| At the heading of a read chapter | Read |
| For screen readers, at the end of the name of a read entry or stop | , read |
| Part button, some read; all read | 4 of 26 read; All read |
| Main count, Irenaeus | 4 of 9 stops read; All 9 stops read |
| Second count, Irenaeus | 38 of 173 chapters and prefaces read; All 173 chapters and prefaces read |
| Count, Didache | 6 of 16 chapters read; All 16 chapters read |
| Beside the control, at a chapter of Irenaeus without a stop | 5 of 26 read in Book III |
| Beside the count, until the first check | Check off each chapter when you have read it. |
| Under the count | Your progress is kept only in this browser. The school does not see it. |
| The same place, when the browser keeps nothing | This browser is not keeping your progress. Your checks will be gone when you close this page or load it again. |
| The same place, in a support view | You are viewing the site as someone else. Checks you make here are not kept. |
| Offer to continue, Irenaeus | Continue at Book III, chapter 11 · Continue at the Book III preface |
| Offer to continue, Didache | Continue at chapter 9 |
| Beside the offer | The chapter's present subtitle or name, then the count: "John, and why four Gospels. 4 of 9 stops read." |

A third part beside "About this text" and "About the links":

> **Your progress**
>
> The green checks show the chapters you said you have read. They are kept in this browser, on this device only, so they do
> not show on your other devices. Each person who signs in here sees only their own. Clearing this browser's data removes
> them, and some browsers remove them if you do not visit for a while.

### Privacy Page

What the page says today stays true: the school collects nothing new. But it names the choice of Bible site as what is kept
on the device, and would leave this out. One new point goes at the end of "Who can see it", after that one:

> - When you read a fast track, this site keeps on your device the last chapter you opened, which chapters you marked as
>   read or unmarked, and when. It is kept with your account's ID, not your name, even after you sign out. It is not sent to
>   the school. Someone else who uses the same browser could find it with some technical skill. Clearing this site's data in
>   your browser removes it.

"Last updated" becomes the date it is published. The [page's source text](../006-amazon-sign-in/contracts/pages-and-text.md)
changes with it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All 189 sections (16 and 173) can be checked off and undone, each with 1 choice.
- **SC-002**: After a check, 100% of the places in FR-004 to FR-006 agree, without loading the page again.
- **SC-003**: After signing out, closing the browser, and signing in again, 100% of the checks are there, and 1 choice from
  the top of the page leads to the last chapter.
- **SC-004**: With two people using one browser in turn, 0 checks, counts, or offers of one are shown to the other.
- **SC-005**: Reading both fast tracks from start to end without choosing a check control marks 0 sections.
- **SC-006**: With storage blocked, full, damaged, older, and newer, 5 of 5, every chapter can still be read and there are
  0 errors.
- **SC-007**: Using both fast tracks sends 0 requests that hold progress.
- **SC-008**: Two sets of progress, merged in either order, give the same result, and the same set merged twice changes
  nothing. A test proves it on what is kept, without building the feature.
- **SC-009**: Everything in the four stories can be done with only a keyboard, neither page scrolls sideways at 320 pixels,
  and the automatic accessibility check finds 0 problems.
- **SC-010**: The word-for-word checks of the texts in specs 016 to 018, and spec 019's own tests of addresses and steps,
  still pass.

## Cost Impact

No new service or resource, and no request to the service. The only billable dimension touched is the delivery of web
files, by a few kilobytes. Expected added monthly cost: USD 0 at idle, and almost 0 at light load. Saving progress in the
service later would have a cost, which that spec states.

## Assumptions

- The reader is an adult who wants to keep their own place, so their word is enough.
- If a fast track gets another stop later, its count follows, and earlier checks stay. Someone who had completed it then has
  one stop left.
- Dev and production are separate sites, so a person's progress on one does not show on the other.
- The Didache has no address for each chapter yet. There, loading the page again leads to **Start here** with the offer to
  continue, and "an address always decides" (FR-010) applies once it has them.
- A chapter's lasting name can be the one its address already uses, which spec 019's plan says never changes.

## Dependencies

- **[Spec 019](../019-irenaeus-place/spec.md)**, which changes the same Irenaeus page and is built first. Nothing in it has
  to change before that.
- **[Spec 006](../006-amazon-sign-in/spec.md)**: the privacy page. **[Spec 004](../004-roles-and-admin/spec.md)**: support
  views.
- **[ADR 0030](../../adr/0030-reading-progress-in-the-browser.md)**, accepted on 2026-12-28: how the progress is structured.

## Done When

An approved guest can check off chapters in both fast tracks and see the green checks and counts everywhere they belong,
sign out, come back the next day in the same browser, find them all, and continue where they left off. Someone else who
signs in there sees none of it, and the page says plainly where the progress is kept.
