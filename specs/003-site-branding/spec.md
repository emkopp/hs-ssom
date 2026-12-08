# Feature Specification: School Branding

**Feature Branch**: `003-site-branding`

**Created**: 2026-12-05

**Status**: Closed by the owner on 2026-12-08. Some checks have no recorded result
([record](verification.md#close-2026-12-08))

**Input**: User description: "I want to setup branding for the website based on my branding
style. do it as a professional looking website with a clean design look at best in class
educational websites as instpiration make the first pass spartan in the sense there is no
stock images and such"

Choices made by the owner on 2026-12-05:

- This pass restyles every existing page **and** turns the welcome page into a simple school
  home page with a few text sections.
- The site calls itself by the school's name. Private notes become a part of it, called
  "Your notes".

## Starting Point

- The site has a welcome page, the sign-in pages of the identity service, a private notes
  page, and pages for errors and unknown addresses. All have the browser's default look.
- It calls itself "HS-SSOM Notes".
- A draft brand style exists (then in `docs/design/wip`, now
  [docs/design](../../docs/design/README.md)): colors,
  type, logo files, and pictures of the welcome, sign-in, and notes pages. It is the
  owner's brand style for this feature. It was drawn for a notes app, so it has no school
  home page.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A visitor recognizes the school and knows what to do (Priority: P1)

Someone opens `dev.hs-ssom.org` for the first time, on a computer or a phone. They see the
school's name and logo on a calm, uncluttered home page, read in a few short sections what
the school is and what they can do on the site, and find how to sign in or sign up.

**Why this priority**: This is the first impression and the reason for the feature.

**Independent Test**: Open the home page without signing in, on a desktop and a phone, and
check the name, logo, sections, and both actions. It can be released on its own.

**Acceptance Scenarios**:

1. **Given** a visitor who is not signed in, **When** they open the home page, **Then** they
   see the school's name, the logo, one line of purpose, **Sign in** as the main action,
   **Sign up** as the second, and that signing up needs an approved email address.
2. **Given** the home page, **When** the visitor reads further, **Then** they find short,
   headed text sections about the school and about what members can do, and a footer.
3. **Given** a signed-in member, **When** they open the home page, **Then** the main action
   leads to their notes.
4. **Given** a phone-width screen, **When** the home page is shown, **Then** everything is
   readable and usable without sideways scrolling, and the header shows "HS-SSOM".
5. **Given** any page, **When** the browser tab is looked at, **Then** it shows the school's
   mark and a title that names the page and the school.

---

### User Story 2 - A member uses their notes in the same style (Priority: P2)

A signed-in member works with their notes on a page that looks like part of the same site:
a clear title, one place to write, and notes listed neatly, newest first.

**Why this priority**: It is where members spend their time. Behavior already works.

**Independent Test**: Sign in, then add, list, and delete notes, and provoke the loading,
empty, and failure states.

**Acceptance Scenarios**:

1. **Given** a signed-in member, **When** they open their notes, **Then** they see the
   shared header with **Sign out**, the title "Your notes", a line saying other students cannot see them, the new-note box with **Add**, and their notes newest first, each with its date and
   **Delete**.
2. **Given** any waiting, empty, or failure state of the notes page, **When** it appears,
   **Then** it is written out in words in the brand style, with the way forward where there
   is one.
3. **Given** a keyboard user, **When** they move through the page, **Then** every control
   can be reached and used, and the one in focus is clearly marked.
4. **Given** notes saved before this change, **When** the member opens the page, **Then**
   they are all there and unchanged.

---

### User Story 3 - The rest of the site matches (Priority: P3)

Signing in, signing up, resetting a password, a wrong address, and the brief waiting and
error screens all look like the same school's site.

**Why this priority**: Completes the impression. These pages work today.

**Independent Test**: Go through sign-in and password reset, and open an address that does
not exist.

**Acceptance Scenarios**:

1. **Given** a visitor choosing **Sign in** or **Sign up**, **When** the identity service's
   page opens, **Then** it shows the school's logo, background, main-button color, and
   corner shapes, as far as that service allows.
2. **Given** an address that does not exist, **When** it is opened, **Then** a branded page
   says so and leads home.
3. **Given** a waiting or failure screen outside the notes page, **When** it appears,
   **Then** it keeps the shared header and style.

### Edge Cases

- The school's fonts do not load: text stays readable in a fallback font, without waiting.
- A visitor enlarges text to 200%, or uses a 320-pixel-wide screen: nothing is cut off or
  overlaps.
- A visitor's device prefers a dark appearance: the site keeps its light design, and stays
  readable.
- A very long note, or a long word or link in a note, wraps inside its card.
- The sign-in service is unavailable: the home page still shows its content, with a notice
  that sign-in is not available.
- The identity service cannot show part of the brand, such as the fonts or its wording: the
  difference is recorded, not worked around.
- Text for a home page section has not been supplied or approved: the section is left out,
  never filled with invented or filler text.

## Requirements *(mandatory)*

### Functional Requirements

**Brand**

- **FR-001**: Every page the project controls MUST use one shared set of colors, type,
  spacing, shapes, and control styles taken from the brand style.
- **FR-002**: Every page MUST share a header with the school's mark and name, and a footer.
  The name is "Holy Spirit Supernatural School of Ministry", shortened to "HS-SSOM" on
  narrow screens.
- **FR-003**: The logo MUST NOT be stretched or recolored, and the full logo MUST appear
  only where its lettering stays readable.
- **FR-004**: Orange in the logo's brightest shade MUST NOT be used for text.
- **FR-005**: Each screen MUST have at most one main action, shown more strongly than any
  other.

**Spartan first pass**

- **FR-006**: The site MUST NOT use stock photographs, illustrations, decorative graphics,
  videos, or animation. The only images are the school's logo and mark.
- **FR-007**: The site MUST load everything it displays, fonts included, from its own
  address. Visitors' browsers MUST NOT be asked to contact other companies to display a
  page. The identity service's own pages are outside this rule.

**Home page**

- **FR-008**: The home page MUST show the school's name and logo, one line of purpose, the
  sign-in and sign-up actions, the note about approved addresses, and up to four short text
  sections with headings.
- **FR-009**: Home page text about the school MUST come from the owner or be approved by the
  owner before release. It MUST NOT state facts, such as dates, people, programs, or fees,
  that the owner has not supplied.
- **FR-010**: The home page MUST remain public and MUST NOT need or collect any personal
  information.

**Other pages**

- **FR-011**: The notes page MUST follow the brand style's notes layout, including every
  loading, empty, saving, deleting, failure, and expired sign-in state.
- **FR-012**: Unknown-address, waiting, and failure screens MUST use the shared layout.
- **FR-013**: The identity service's sign-in, sign-up, and password pages MUST carry the
  school's logo and colors where the service allows.

**Unchanged behavior**

- **FR-014**: What visitors and members can do MUST NOT change. Sign-in, sign-up, adding,
  listing, and deleting notes, and signing out MUST work as before, and no stored data is
  touched.
- **FR-015**: Control names that members rely on ("Sign in", "Sign up", "Sign out",
  "New note", "Add", "Delete") MUST stay.

**Accessibility and quality**

- **FR-016**: Pages the project controls MUST meet WCAG 2.2 level AA, including text
  contrast, keyboard use, visible focus, labels on fields, a sensible heading order, and no
  meaning carried by color alone.
- **FR-017**: Pages MUST be usable from 320 pixels wide upward and with text enlarged to
  200%.
- **FR-018**: The existing security rules for what a page may load MUST NOT be loosened for
  the sake of the design.
- **FR-019**: Licenses of any font or artwork added MUST be kept with the files.
- **FR-020**: The settled brand style MUST be documented outside the draft folder, so later
  pages can follow it.

### Key Entities

None. This feature stores no new data.

## Access Patterns

None new. The existing reads and writes of notes and approved addresses are unchanged; only
their appearance changes.

## Cost impact

Required by the constitution (I.1). These are planning targets, **not a checked price
estimate**.

**Billable dimensions touched**: storing a few more small files (fonts, logo, styles) and
sending them to visitors; storing the logo used on the sign-in pages.

| Scenario | Target expected cost per month |
|----------|--------------------------------|
| Idle: deployed with no visitors | No fixed charge added; near USD 0 |
| Light load: as in the first feature | Near USD 0 added |

The total for the project stays at or below USD 1 a month before credits. No paid font,
image, or design service is used.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor can say the school's name and find how to sign in within
  5 seconds of seeing the home page (owner judges, with one other person if possible).
- **SC-002**: An automated accessibility check of every page the project controls reports
  no serious or critical problem, and a keyboard-only pass of the main journey succeeds.
- **SC-003**: No page scrolls sideways at 320 pixels wide.
- **SC-004**: A first visit to the home page transfers no more than 500 KB and shows its
  text within 2 seconds on a typical broadband connection.
- **SC-005**: Displaying the project's own pages causes no request to any other company.
- **SC-006**: The existing journey of sign in, add, refresh, delete, and sign out passes
  after release.
- **SC-007**: The owner approves the look of the home, notes, and sign-in pages on a desktop
  and a phone.
- **SC-008**: The project's cost before credits stays at or below USD 1 for the month.

## Assumptions

- The draft brand style is the owner's brand style. Its logo files are a
  reconstruction from a small original image; they are used until the designer's vector file
  is supplied.
- Publishing the logo in the public repository was approved by the owner on 2026-12-04.
- "Best in class educational websites" is taken to mean their common qualities: a clear
  header and page structure, generous white space, readable type, plain language, obvious
  actions, accessibility, and fast loading. Their content, layouts, and artwork are not
  copied.
- Home page sections are limited to what a first pass needs, such as "About the school" and
  "For students". The owner supplies the text or approves a draft.
- The draft's wording changes are accepted: the notes page gains "Other students cannot
  see your notes." (planning made the draft's "Only you can see these." more exact), and
  "A small cloud practice project." is dropped. The owner can reverse either when reviewing
  this specification.
- Out of scope: further public pages and navigation menus, a dark appearance, a
  confirmation or undo for **Delete**, branded emails, a production site at `hs-ssom.org`,
  and the school's private course materials.
- The environment and release process are unchanged: dev only, through pull requests and an
  approved release.

## Dependencies

- Home page text from the owner, or the owner's approval of a draft (FR-009).
- What the identity service lets the owner change on its pages (FR-013). Its wording cannot
  be changed, according to the draft's notes.
