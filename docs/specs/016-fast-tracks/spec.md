# Feature Specification: Fast Tracks and an Architecture Page

**Feature Branch**: `016-fast-tracks`

**Created**: 2026-12-27

**Status**: Approved by the owner on 2026-12-27, with its [wording](#wording) and the answers in Clarifications.
Planned in [plan.md](plan.md). Built and released to dev. Approved for production by the owner on 2026-12-28
([Before the next production release](#before-the-next-production-release))

**Input**: The owner's written request of 2026-12-26, "Add Fast Tracks and an Architecture page to the site":
fast tracks are "a new section of short learning sites that are separate from courses. The first is the
Didache", and Architecture is "a page under Support that shows how this site is built, for learning". Both are
planned as one spec and released to dev together. What the request fixes for the plan is kept in [The owner's
instructions for the plan](#the-owners-instructions-for-the-plan).

Spec 015 is kept for opening the site to students ([spec 014](../014-production/spec.md)), so this is 016.

## Clarifications

### Session 2026-12-27

- Q: How do people reach the fast tracks? → A: By a banner on the home page, which the owner chose from the
  options shown, and in other ways too, "if i have more than 1 fast track". That gives three ways in:
  1. a **Fast Tracks** link, first among the member links in the header;
  2. the same link, first in the home page's quick links;
  3. a banner on the home page, above the quick links. It features only the newest fast track. Once there is
     more than one, it also has an **All fast tracks** link.

The owner then answered four questions about the draft of this spec:

- Q: Should approved guests arrive at Fast Tracks after signing in, instead of at their account page? → A: No.
  They keep arriving at their account page
- Q: Is the wording approved, with the two new points on the privacy page? → A: Yes, as proposed
- Q: Chapters 2 to 6 and 8 to 16 each have a note 1 on the chapter as a whole, which the mockup holds but has no
  button for. Should each get a button beside "Riddle's title", where the source marks it? → A: Yes
- Q: Should this spec include production? → A: No. It stays dev only. **Changed on 2026-12-28**: yes ([Before the next
  production release](#before-the-next-production-release))

## User Scenarios & Testing *(mandatory)*

A **fast track** is a short learning site inside this site, separate from courses. An **approved person** has
been approved by the school and has at least one of the five roles: guest, student, teacher, administrator, or
support. "Guest" is that role, not a visitor who has not signed in. The **Didache** is an early church manual in
16 short chapters. A **stop** is one chapter, shown as a numbered place on an illustrated road.

### User Story 1 - Walk and read the Didache (Priority: P1)

An approved person opens the Didache fast track, walks its road from stop to stop, reads the text with its
notes, and follows Bible links.

**Why this priority**: It is the first fast track, and the reason for the section.

**Independent Test**: Sign in as an approved guest with no class. Open the Didache's address. Visit all sixteen
stops, search, open notes, and follow a Bible link on a computer, on a phone, and with only a keyboard.

**Acceptance Scenarios**:

1. **Given** an approved person, **When** they open the Didache, **Then** they see a road with sixteen numbered
   stops, four part buttons, and the first stop's text. Chapter 5, the way of death, is a dark side road.
2. **Given** any stop, **When** they choose another by mouse, touch, or keyboard, or use a part button, Back, or
   On, **Then** that chapter opens, and the road and the part buttons show where they are.
3. **Given** the stop by stop view, **When** they choose **Read it all**, **Then** all 16 chapters are on one
   page. **Go stop by stop** returns to the road's view.
4. **Given** the search box, **When** they type words, **Then** every verse in the whole Didache that has all of
   them is listed, the matches are marked, and choosing a result leads to that verse.
5. **Given** a numbered note, in the text or beside "Riddle's title", **When** they open it, **Then** Riddle's
   note is shown. They can close it with a button or Escape, and return to the place they were reading.
6. **Given** a stop with topic notes, **When** they read it, **Then** its key phrases are bold, and its "From
   class study" quotations and "Read with care" boxes are beside the text.
7. **Given** a Bible reference, **When** they choose it, **Then** the passage opens in a new tab at Bible
   Gateway or YouVersion, whichever they chose. The choice is still set when they come back on the same device.
8. **Given** a phone, **When** they use the page, **Then** the road may scroll sideways inside its picture, and
   the page itself does not.

---

### User Story 2 - Find the fast tracks (Priority: P1)

An approved person sees that the school has fast tracks and reaches them from wherever they are.

**Why this priority**: Without a way in, no one reads the first story. For guests, it is the first thing on the
site made for them.

**Independent Test**: Sign in with each role and follow each way in. Then try as a visitor and as a waiting
person.

**Acceptance Scenarios**:

1. **Given** an approved person with any role, **When** they look at the header of a member page or the quick
   links on the home page, **Then** **Fast Tracks** is the first link, and it leads to the list of fast tracks.
2. **Given** an approved person on the home page, **When** there is one fast track, **Then** a banner above the
   quick links features it, with a link straight to it and no **All fast tracks** link.
3. **Given** two or more fast tracks, **When** they look at the banner, **Then** it features only the newest,
   and **All fast tracks** leads to the list.
4. **Given** the list, **When** they open it, **Then** each fast track has a title, a one-line description, and
   a link, newest first.
5. **Given** a visitor who has not signed in, **When** they look at the home page, **Then** there is no banner
   and no Fast Tracks link.
6. **Given** a person who is new, waiting, declined, or suspended, **When** they are signed in, **Then** they
   see no banner and no Fast Tracks link. Opening either address directly tells them that they do not have
   access.
7. **Given** an approved guest, **When** they sign in, **Then** they arrive at their account page, as today,
   where **Fast Tracks** is the first link in the header. Everyone else also arrives where they do today.
8. **Given** a support person viewing the site as a guest, **When** they look around, **Then** they see the
   banner, links, and pages that a guest sees.

---

### User Story 3 - See how the site is built (Priority: P2)

An administrator or a support person opens Support, chooses Architecture, and explores the diagrams.

**Why this priority**: It is for learning, and for few people. The diagrams can already be read in the
repository.

**Independent Test**: Open Support as an administrator and as a support person, then as each other role. Trace a
connection, open the design patterns, and switch views.

**Acceptance Scenarios**:

1. **Given** an administrator, **When** they look at the member links, **Then** **Support** is there. It shows
   the Architecture link, and neither "View as a role" nor "View as a person".
2. **Given** a support person, **When** they open Support, **Then** they see both tools, as today, and the
   Architecture link.
3. **Given** the Architecture page, **When** someone chooses a part of a diagram, **Then** its connections are
   traced, by mouse or keyboard.
4. **Given** the Architecture page, **When** they open the design patterns panel, **Then** it lists the patterns
   and shows where the site uses each.
5. **Given** the whole-site view, **When** they choose **ETL and analytics**, **Then** that diagram is shown
   with its own patterns, and **Whole site** returns to the first.
6. **Given** the Architecture page, **When** they read below the diagram, **Then** the numbered steps are there
   as text.
7. **Given** a guest, a student, or a teacher, **When** they look for Support or Architecture, **Then** there is
   no link, and either address tells them that they do not have access.
8. **Given** an administrator, **When** they try in any way to view the site as someone else, **Then** it is
   refused, as today.

---

### User Story 4 - Add another fast track (Priority: P3)

Whoever maintains the site adds a second fast track by following a short guide.

**Why this priority**: The owner expects more than one, but the first is useful alone.

**Independent Test**: Follow the guide with a small trial fast track, without releasing it. The list, the
banner, and its own page all follow from it.

**Acceptance Scenarios**:

1. **Given** the guide, **When** someone adds a fast track, **Then** they add its own folder and one entry in
   the list, and change no role, navigation, or infrastructure.
2. **Given** that new entry, **When** an approved person opens the site, **Then** the list shows both, the
   banner features the new one, and **All fast tracks** has appeared.

### Edge Cases

- **The account cannot be read**: the home page shows no banner and only the Account link, as today.
- **A person has several roles**: they see everything that any of the roles allows, as today.
- **Someone opens an address without signing in**: they are asked to sign in first, as on every member page.
- **An address names a fast track that does not exist**: the site's present "not found" page.
- **A search finds nothing**: the page says so. The text and the present stop stay as they are.
- **A stop has no topic note**: only chapter 6. The page says so, as the mockup does.
- **The device does not let the site keep the Bible choice**: the choice works until the page is closed.
- **Tobit and Sirach**: always open at Bible Gateway, because the chosen YouVersion Bible lacks them.
- **Support views the administrator role**: Support and Architecture are shown, and the view tools are not.
- **The page was open while a new version was released**: a page from before the release may not know the new
  abilities, and say that the account could not be loaded. Loading the page again MUST be enough to put it
  right.
- **A narrow screen and many links**: an administrator now has up to seven items in the header. They wrap, and
  the page does not scroll sideways.

## Requirements *(mandatory)*

### Functional Requirements

**Who may see what**

- **FR-001**: Fast Tracks MUST be open to every approved person in all five roles, with no class or year
  placement. It MUST have an ability of its own, and not depend on the one for courses, which guests do not
  have.
- **FR-002**: Visitors, and people who are new, waiting, declined, or suspended, MUST NOT be offered Fast
  Tracks.
- **FR-003**: Architecture MUST be open to administrators and support only, through an ability of its own.
- **FR-004**: The Support link and page MUST be offered to anyone who can use at least one thing there. Each
  part of the page MUST show only to those who may use it. Administrators MUST NOT get the right to view the
  site as someone else.
- **FR-005**: During a support view, all of this MUST follow the role or person being viewed.

**Ways in**

- **FR-006**: Where people arrive after signing in MUST NOT change. Approved guests MUST still arrive at their
  account page.
- **FR-007**: **Fast Tracks** MUST be the first member link, in the header and in the home page's quick links.
- **FR-008**: The home page MUST show the banner of Clarifications, above the quick links, to those who may see
  Fast Tracks and to no one else.
- **FR-009**: The list page and the banner MUST come from one list, which also says which fast track is newest.

**The Didache**

- **FR-010**: The fast track MUST do everything in Story 1, as the owner's chosen mockup, "Two roads", does.
- **FR-011**: The Didache, Riddle's notes, the topic answers, the quotations, and the "Read with care" boxes
  MUST NOT be reworded. Anything that looks wrong is reported to the owner.
- **FR-012**: The text MUST be complete: 16 chapters, 99 verses, 2,902 words, and 123 Bible references, with
  every key phrase in the verse it names. An automatic check MUST prove this for each change.
- **FR-013**: Every one of Riddle's 151 numbered notes MUST be possible to open. The 14 on a chapter as a whole,
  which the mockup cannot open, MUST each have a button beside "Riddle's title".
- **FR-014**: The page MUST carry the mockup's "About this text" and "About the links" wording, the choice of
  Bible site, the credit to M. B. Riddle, and the statement that the Didache is not Scripture.
- **FR-015**: The Didache's text MUST be fetched only when someone opens its page.

**Architecture**

- **FR-016**: The page MUST show both existing diagrams, with connection tracing, the design patterns panel, and
  the switch between them.
- **FR-017**: The numbered steps in the [architecture guide](../../architecture/README.md) MUST be on the
  page as readable text. The analytics view, which has no numbered steps, MUST have its present description as
  text.
- **FR-018**: The site's page and the repository's documents MUST come from the same source for each diagram, so
  that they cannot differ.
- **FR-019**: Before release, the diagrams and steps MUST be checked against what is really set up, and
  corrected. The page MUST say which environment and date they describe.

**Safety and quality**

- **FR-020**: Nothing in either part may be private. No account number, resource identifier, email address,
  secret, private file name, or local folder path MUST appear on the pages or be added to the repository.
- **FR-021**: The site's present rules about what a page may load, run, or be framed by MUST NOT be loosened.
  Both parts MUST work with no violation of them.
- **FR-022**: Both parts MUST be usable by keyboard and screen reader and on a narrow screen, as the rest of the
  site.
- **FR-023**: The privacy page MUST say what Bible links do and that the choice of Bible site stays on the
  device.
- **FR-024**: A short guide MUST say how to add a fast track, and that one with private content needs a server
  check first ([Access, stated honestly](#access-stated-honestly)).
- **FR-025**: The [table of roles and abilities](../004-roles-and-admin/contracts/access.md) and the tests that
  repeat it MUST be updated.

### Access

| | Visitor | New, waiting, declined, suspended | Guest | Student | Teacher | Administrator | Support |
|---|---|---|---|---|---|---|---|
| Fast Tracks: links, banner, list, Didache | No | No | Yes | Yes | Yes | Yes | Yes |
| Support link and page | No | No | No | No | No | **Yes, new** | Yes |
| Architecture | No | No | No | No | No | Yes | Yes |
| View as a role or person | No | No | No | No | No | No | Yes |

### Access, stated honestly

Both parts are fixed content that is delivered with the site itself. No request to the service stands behind
them. **The role check decides what the site shows. It does not keep the content secret**: someone with
technical skill could read it without an account. The owner accepts this, because the repository is public and
already holds the architecture pages, and the Didache content is meant to be shared.

**Constitution VI.5** says "Authorization MUST be checked server-side on every protected route". The conclusion
here is that it does not require a new server check:

- A protected route is one that gives or changes something that not everyone may have. Neither part adds a route
  to the service, and neither shows anything that is not already public or meant to be.
- The service still decides each person's abilities, and still checks every request for people, courses, and
  support views itself. None of those checks changes.

This holds only while the content is fit for the public, which FR-020 requires. A later fast track with private
content would be protected, and would need a server check.

### Out of Scope

Changing where people
arrive after signing in; an editor for fast tracks, or keeping them in the database; recording what a person
read or how far they got; a fast track for only some roles or classes; the mockup's lessons and its other four
designs; searching the notes; downloading the diagrams; any new wording in the Didache or its notes; closing the
banner for good.

### Access Patterns

Nothing new is stored by the school, and no table or index changes.

| # | Who | Operation | How often | Size |
|---|-----|-----------|-----------|------|
| AP-1 | Any signed-in person | Reads their own account, to learn their abilities | On each visit, as today | One record |
| AP-2 | Reader of the Didache | Keeps and reads their choice of Bible site, on their own device | Rarely | One word |

### Key Entities

- **Fast track**: a title, a one-line description, an address, and its place in the order of newest first.
- **Chapter, verse, note, Bible reference**: the Didache's parts, as M. B. Riddle published them in 1886.
- **Topic**: a short answer about a theme, with its key phrases, verses, class study quotations, and perhaps a
  "Read with care" box. There are nine.
- **Diagram**: the parts of the site, their connections, and the design patterns they show. There are two.

## Wording

**Status: approved by the owner on 2026-12-27, as proposed.** Words inside the Didache fast track are the
mockup's, which the owner chose, and are not repeated here, except where they need a place outside the mockup's
page.

### Links

| Place | Text |
|-------|------|
| Header and quick links, first | Fast Tracks |
| Footer | No change |

### Fast Tracks page

Title and heading: **Fast Tracks**

> Short learning sites to explore at your own pace. They are separate from courses, and there is nothing to hand in.
>
> **The Didache** *(the link)*
> Walk through an early church manual in sixteen stops, with notes and Bible links.

### The Didache page

The browser tab says "The Didache". The heading and first line are the mockup's: "There are two ways" and "Walk
the Didache in sixteen stops. Choose a number on the road."

### Home page banner

| Part | Text |
|------|------|
| Small line above the heading | Fast Track |
| Heading | The Didache |
| Text | Walk through an early church manual in sixteen stops, with notes and Bible links. |
| Link | Open this fast track |
| Second link, only once there is more than one | All fast tracks |

The heading and the text come from the list. No other words on the home page change.

### Support page

Below the view tools, or alone for an administrator:

> **Architecture** *(the link)*
> See how this site is built, in diagrams you can explore.

### Architecture page

Title and heading: **Architecture**

> This is how the site is built on Amazon Web Services. It is here for learning. The diagrams show the dev site,
> where new versions are tried first, as it was on *(the date they were checked)*. Production is a separate copy
> without the analytics.
>
> Choose any part of a diagram to trace its connections. The design patterns panel shows which cloud design
> patterns the site uses, and where.

| Part | Text |
|------|------|
| Switch between the views | Whole site · ETL and analytics |
| Heading above the steps | Steps |
| The steps | Those of the architecture guide, once corrected (FR-019) |

### Without access

As on the other pages: the page's heading, then "You do not have access to this page."

### Privacy page

Two new points at the end of "Who can see it", after the one about YouTube:

> - Some pages link to Bible passages on Bible Gateway or YouVersion, which belong to other companies. Nothing is sent
>   to them until you open a link. Then their site opens in a new tab, receives your network address and the passage you
>   chose, and may store information on your device. Their own privacy policies apply.
> - If you choose which Bible site to use, the choice is kept only on your device, even after you sign out. It is not
>   sent to the school. Clearing this site's data in your browser removes it.

"Last updated" becomes the date it is published. Nothing else on the page changes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On dev, an approved guest and a student each open the Didache, read all 16 chapters, search, and
  walk all sixteen stops.
- **SC-002**: From the home page, an approved person reaches the newest fast track with 1 choice, and any other
  with 2.
- **SC-003**: The automatic check counts 16 chapters, 99 verses, 2,902 words, and 123 Bible references, and
  finds 100% of the key phrases.
- **SC-004**: For every role, a waiting person, and a visitor, 100% of the links and addresses behave as the
  Access table says, also in a support view of a guest.
- **SC-005**: On dev, an administrator and a support person each open Architecture from Support, and 0
  administrators can view the site as someone else.
- **SC-006**: A full visit to the Didache and to Architecture causes 0 violations of the site's loading rules.
- **SC-007**: At a width of 320 pixels, neither part makes the page scroll sideways.
- **SC-008**: Someone who does not open the Didache downloads none of its text.
- **SC-009**: A trial second fast track needs 1 new folder and 1 new list entry, and no other change.

## Cost Impact

No new service or resource. The only billable dimension touched is the delivery of web files: well under 1 MB
more for each person who opens one of the new pages. Expected added monthly cost: USD 0 at idle, and almost 0 at
light load. If the plan finds otherwise, the owner is told before it is built.

## The Owner's Instructions for the Plan

From the owner's request. They limit how this is built, so they are for the plan and not requirements of their
own.

- **Source**: the mockup is in a separate project on the owner's computer, which is read-only. What is needed is
  copied here, and the build never depends on that project.
- **Left out**: the mockup's bar, links to other mockups, lessons data, header, footer, fonts, and logo; the
  `file` fields of the study data; and every other mention of a private file or folder, including in the
  comments of the copied files.
- **Didache**: rebuilt in the site's own framework and strict types, with the site's page frame, design tokens,
  fonts, and dove. The mockup is neither framed nor inserted as text. The present Content Security Policy and
  the refusal of inline styles in `apps/web/tests/build.test.ts` stay.
- **Architecture**: the present pages use inline scripts and styles, and a frame, so they cannot be published as
  they are. How they are built or shown changes, not the rules. The two `.model.json` files stay the single
  source.
- **Addresses**: `/fast-tracks`, `/fast-tracks/didache`, and one such as `/support/architecture`. **Abilities**:
  for example `fasttracks.view` and `architecture.view`.
- **Tests**: each role's links and pages; a waiting person; a direct visit to each address without access; a
  support view of a guest; a browser test that opens the Didache, moves between stops, searches, and opens a
  note; and one that opens Architecture. Neither may cause a Content Security Policy error.
- **Review**: this changes roles, so its pull request needs the high-risk review of constitution VII.8.

## Before the Next Production Release

This spec first covered dev only, by the owner's decision of 2026-12-27. Constitution IX.6 lets a feature deploy to
production only if its spec includes production, and a production release takes a whole version of the site.

- [x] **Settled by the owner on 2026-12-28**: "yes, approve all three specs for production", meaning this spec,
  [spec 017](../017-irenaeus/spec.md), and [spec 018](../018-irenaeus-chapters/spec.md). This spec now includes
  production.

For this spec, that covers the fast tracks list, the Didache, and the Architecture page. It also covers two later
additions to the Didache that have no spec of their own: its "Start here" introduction and its chapter bar. The owner
still starts and approves the production release.

## Open Items Before Students Use It

For the owner. They do not block dev.

- [ ] Check four places against the printed 1886 volume: "took" in 3.4; the Greek in chapter 10, note 6; "Cor.
  xvi. 22" in chapter 10, note 8; and "1 Tim. iii. 4" in chapter 15, note 2.
- [ ] Add a recent scholarly source to the "Read with care" boxes, which now rest mostly on Riddle.
- [x] Review the topic answers and the "Read with care" wording. The owner, 2026-12-29: "yes, accept all the
  recommendations and release to dev". One sentence of chapter 16's box changed
  ([spec 015](../015-open-sign-up/spec.md#accepted-before-the-opening)).

## Assumptions

- The banner stays for as long as there is a fast track, and cannot be dismissed. It does not say "new", because
  it may feature the same one for months.
- The header of the home page shows no member links today. That stays: the quick links do that work there.
  *Changed by [spec 022](../022-header-and-footer/spec.md): it shows them too.*
- The mockup's "About" wording and its choice of Bible site sit in its header and footer, which are left out.
  They move into the page.
- The mockup's "From class study" labels, such as "Week 2, Old Testament survey", are kept. They name no file.
- The downloads on the present diagram pages are not needed on the site.
- The diagrams' numbered markers are only in the picture in the architecture guide, not in the interactive
  diagrams. The steps on the page are therefore a list to read, and do not claim to match numbers in the
  diagram.

## Dependencies

- **Spec 004**: roles, abilities, and support views. This spec adds two abilities and opens the Support page to
  administrators.
- **Spec 006**: the privacy page's wording. **Spec 008**: the home page and header.
- **Spec 014**: how production is released, and the number 015.

## Done When

On dev, an approved guest and a student can each open Fast Tracks and read, search, and walk the whole Didache.
An administrator and a support person can each open Architecture from Support. A guest, student, or teacher
cannot see Support or Architecture, and an administrator still cannot view the site as someone else.
