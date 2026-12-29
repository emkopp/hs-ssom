# Feature Specification: Header, Menu and Footer

**Feature Branch**: `022-header-and-footer`

**Created**: 2026-12-28

**Status**: Approved in advance by the owner on 2026-12-28, for dev: this spec, [its
design](../../design/header-and-footer.md), and its few [words](#wording). Built and released to dev (pull request 117,
[verification.md](verification.md)).
**Approved for production** by the owner on 2026-12-29: "yes, approve specs 021 and 022 for production".

**Input**: The owner, 2026-12-28: "all of the devices worked . i would like to create another change. the footer is too
chunky and has too much in it. make it only have a copywrite and the privacy link. also make the headder alwasy stay on
top. with a good hamburger menu on mobile. do all of this accepting your best recommendations, i do not need to give any
more feedback. i would like this to run and go to dev. i will check there."

## In Short

| Today | With this spec |
|---|---|
| The footer is tall: the school's name and two columns of links | One low row: the copyright and **Privacy** |
| The header scrolls away | It stays at the top of the window |
| On a phone, a member's links fill several lines of the header | One button, **Menu**, opens them |
| The home page, Privacy, and Page not found do not show a member's links in the header, and only the home page offers a visitor **Sign in** there | The header depends on who is looking, not on the page |

How it looks, its sizes, and the reasons are in the [design](../../design/header-and-footer.md). This spec says what has to
be true.

## Clarifications

### Session 2026-12-28

The owner asked for the best recommendations and no more questions. These were **decided on that instruction**, not
answered by them one by one. They may change any of them after seeing dev.

- Q: What does the design decide? → A: All of its recommendations are taken: among them the word "Menu" beside the three
  lines, no menu for visitors, the menu below 1024 pixels, and a support banner that scrolls away
- Q: On a wide screen, a member's home page has two groups of links that a screen reader calls "Your pages": the header's
  and the dark bar's. What are they called? → A: The header's stays **Your pages**, because it is on every page. The bar's
  becomes **Quick links**, the name these specs already use for it. The groups differ, because only the header's has Sign out,
  so one name for both would mislead. Nobody sees either name; only screen readers speak them
- Q: Is Your account, which leaves the footer, still easy to reach? → A: Yes. It is **Account** in the header or menu of
  every page for someone signed in. For someone signed out, it is behind **Sign in**

## User Scenarios & Testing *(mandatory)*

**The menu** is what **Menu** opens, in a window less than 1024 pixels wide or with larger text. In a wider window the same
links stand in a row, and there is no **Menu**. **Member** here means anyone signed in, whatever their role or status.

### User Story 1 - Get anywhere from where I am (Priority: P1)

A student far down a long course page goes to another page without scrolling up first.

**Why this priority**: The owner asked for it, and long pages are where people spend their time.

**Independent Test**: As a visitor, as each role, and in a support view, scroll down a long page and use the header. Jump
to a heading, a week, and a fast track's chapter, and see where each one stops.

**Acceptance Scenarios**:

1. **Given** any page, scrolled to any place, **When** the person looks at the top of the window, **Then** the header is
   there, with the dove and the school's name, which lead home.
2. **Given** a jump to a heading, a week, or a chapter, or a move by keyboard, **When** the page stops, **Then** what they
   went to is whole below the header.
3. **Given** a visitor on the home page, Privacy, or Page not found, **When** they look at the header, **Then** it offers
   **Sign in**, and **Sign up** if sign-up is open and the window is at least 360 pixels wide.
4. **Given** a member on any of those three pages, **When** they look at the header, **Then** it has the same links as
   their other pages, or **Menu**, and nothing asks them to sign in.

---

### User Story 2 - Use the menu on my phone (Priority: P1)

A member presses **Menu**, sees their pages and **Sign out**, and goes to one.

**Why this priority**: On a phone it is the only way to the member's pages from most pages.

**Independent Test**: On a phone, upright and on its side, and with a keyboard in a narrow window, open the menu halfway
down a page, close it in each way, and choose a link.

**Acceptance Scenarios**:

1. **Given** a page scrolled halfway, **When** the member presses **Menu**, **Then** the list opens below the header and
   the page behind it does not move. **When** they press it again, **Then** the list closes.
2. **Given** the open menu, **When** they press outside it, press Escape, choose a link, use Back or Forward, or move by
   keyboard past its last or first item, **Then** it closes.
3. **Given** the open menu, **When** they look at it, **Then** Home is first, the page they are on is marked, and **Sign
   out** can be seen without scrolling the list.
4. **Given** a support person viewing the site as someone else, **When** they open the menu, **Then** it has what that
   person or role would have.

---

### User Story 3 - Reach the end of a page without a wall of links (Priority: P2)

A person at the end of a page sees one quiet line, and knows that the page is over.

**Why this priority**: It is what bothers the owner, but nobody is blocked by it.

**Independent Test**: Look at the end of a page as a visitor and as a member, on a phone and a computer.

**Acceptance Scenarios**:

1. **Given** any page, **When** the person reaches its end, **Then** the footer is one row, with the copyright and
   **Privacy** and nothing else.

### Edge Cases

- **A very small window**, less than 256 pixels high or wide, as at 400% zoom: the header scrolls away as today, because it
  would cover too much.
- **A phone on its side**: the header stays, and every link of the menu can be reached.
- **Text at 200%**: **Menu** takes the place of the row sooner. Nothing is cut off.
- **A new, waiting, declined, or suspended person**, or an account that is loading or cannot be read: Home, Account, and
  Sign out.
- **A kept sign-in is being checked, or cannot be; a person is signing out; a sign-in is not finished yet; or the sign-in on
  a member page has ended**: the dove and name only. The page says what is happening, as today.
- **The sign-in service is not available**: the home page, Privacy, and Page not found can still be read, with **Sign in**
  off, as on the home page today.
- **The menu is open when a fast track's note is open too**: the menu lies above it. Escape closes the menu first.
- **The window is made wider while the menu is open**: the row takes its place.
- **The year changes**: the footer shows the new one, by the reader's device.
- **Printing**: the header is printed once, at the start.

## Requirements *(mandatory)*

### Functional Requirements

**The footer**

- **FR-001**: On every page the footer MUST have only the copyright, in the words of [Wording](#wording), and a link to
  **Privacy**. The year MUST be the present one without anyone changing it.
- **FR-002**: At the usual text size it MUST be one row, from 320 pixels wide.

**What the header holds**

- **FR-003**: The header MUST be the same on every page for the same person. It MUST always have the dove and the school's
  name, leading home, and then what the [design's table](../../design/header-and-footer.md#what-the-header-holds) gives for:
  a visitor, with sign-up open or not; a guest, student, teacher, administrator, and support person; a person who is not
  approved; a support view; and the moments when it is not known who is looking.
- **FR-004**: The home page, Privacy, and Page not found MUST offer visitors **Sign in** and **Sign up**, and members their
  links. Both buttons MUST do what they do on the home page today. Under 360 pixels wide, **Sign up** leaves the header only.
- **FR-005**: These three pages MUST show their content without waiting to know who is looking, and whatever the answer.
  Until it is known, a member MUST NOT be shown a visitor's buttons ([spec 021](../021-installable-app/spec.md), FR-016).
- **FR-006**: The home page MUST keep its dark bar of links for members.

**The header that stays**

- **FR-007**: The header MUST stay at the top of the window on every page, except in a window less than 256 pixels high or
  wide, and on paper.
- **FR-008**: Nothing that a person goes to may stop behind the header: a heading, a week, a chapter or note
  in the fast tracks, a part of a course page, a message, or whatever the keyboard is on. This MUST hold however they get
  there.
- **FR-009**: What stays in sight by itself, such as the list of weeks and the text editor's tools, MUST stay below the
  header. A box that asks a question MUST cover it.
- **FR-010**: The support banner MUST stand at the top of every page of a view and may scroll away.

**The menu**

- **FR-011**: In a window less than 1024 pixels wide, or sooner with larger text, a member's links and **Sign out** MUST be
  behind one button with three lines and the word **Menu**. In a wider window they MUST stand in a row.
- **FR-012**: The menu MUST have Home first, then the links that the person has today in their present order, then **Sign
  out**. The page they are on MUST be marked, and not by color alone.
- **FR-013**: Opening or closing the menu MUST NOT move the page. It MUST close in each of the ways in [story
  2](#user-story-2---use-the-menu-on-my-phone-priority-p1), and a press outside it MUST also do what was pressed.
- **FR-014**: In every window, all the menu's links MUST be reachable, and **Sign out** MUST be seen when it opens.

**Every way stays**

- **FR-015**: From every page, in the browser and in the installed app, a person MUST find on the page itself the way to
  Home and to Privacy, and, when signed in, to Your account and to **Sign out**. The moments in [Edge Cases](#edge-cases)
  when only the dove and name show are the exception for the last two.
- **FR-016**: What each person may see and do MUST NOT change. The header only shows links; the service decides, as today.

**Quality**

- **FR-017**: The header, menu, and footer MUST meet WCAG 2.2 level AA and work by touch, keyboard, and screen reader, with
  tap areas at least 44 pixels high. No page may scroll sideways because of them at 320 pixels wide or with text at 200%.
- **FR-018**: A screen reader MUST be told that **Menu** opens something, whether it is open, and which page is the present
  one. After Escape, the keyboard's place MUST be on **Menu**. Two groups of links on one page MUST NOT have the same name.
- **FR-019**: The [brand style](../../design/README.md) MUST describe the header, menu, and footer.

### What This Changes in Earlier Specs

Their texts are changed with this spec, which holds where an older record still differs.

| Where | What changes |
|---|---|
| [008](../008-bright-flame-branding/contracts/pages-and-text.md) | The header and footer: FR-005 and FR-006 of [its spec](../008-bright-flame-branding/spec.md), and the text |
| [006](../006-amazon-sign-in/contracts/pages-and-text.md) | The footer's text. The privacy page's words do not change |
| [014](../014-production/contracts/sign-up.md) | **Sign up** is in the header of three pages, not one |
| [016](../016-fast-tracks/spec.md) | The home page's header has the member links too. Fast Tracks is still the first of them; Home, above it in the menu, is not one |
| [021](../021-installable-app/spec.md) | FR-031: under 360 pixels, **Sign up** is only in the page |
| [Design of the installable app](../../design/installable-app.md#ways-back) | **Home** is in the menu, not the footer |

### Access Patterns

None new. The header uses the read of a member's own account, by their ID, that every page for members, the home page, and
Privacy make today. Page not found now uses it too. Visitors cause no reads.
Nothing is stored.

### Out of Scope

- New pages, or other names or another order for the present links.
- A menu for visitors, a search, a bar of buttons at the lower edge of the phone, or a "back to the top" button.
- The sign-in service's own pages, whose header and footer cannot be set.

## Wording

**Approved by the owner in advance, for dev** (2026-12-28). These are all the new words.

| Where | Text |
|-------|------|
| Button that opens the menu | Menu |
| Footer, from 600 pixels wide | © 2026 Holy Spirit Supernatural School of Ministry |
| Footer, under 600 pixels wide | © 2026 HS-SSOM |
| Name of the home page's dark bar, only spoken by screen readers. It was "Your pages" | Quick links |

2026 stands for the present year. The footer's link stays **Privacy**.

- **Moved**: **Home**, from the footer to the menu.
- **No longer used**: "School", "Members", and "Your account" in the footer.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On 100% of the site's pages the footer has 1 link and 1 row, at 320, 390, and 1280 pixels wide.
- **SC-002**: On 100% of the pages, after scrolling to the end, the header is at the top of the window.
- **SC-003**: Of all jumps and keyboard moves tried on a course page, in the text editor, and in both fast tracks, 0 end with
  their goal behind the header.
- **SC-004**: From any place on any page, a member reaches each of their pages, Home, and **Sign out** in at most 2 presses,
  without scrolling the page.
- **SC-005**: Opening the menu on a page that is scrolled down moves the page by 0 pixels, and 100% of the ways to close it
  in story 2 work.
- **SC-006**: For 5 of 5 roles, a person who is not approved, a support view, and a visitor, the header has exactly the
  links in the design's table.
- **SC-007**: The automatic accessibility check finds 0 serious problems, with the menu open and closed, and 0 pages scroll
  sideways at 320 pixels.

### The Owner's Check on Dev

About five minutes. The first four on a phone, in the browser or the app.

| # | Try | Expected |
|---|---|---|
| 1 | Sign in, open a course week, and scroll down | The header stays. Nothing jumps when the browser's address bar shrinks |
| 2 | Press **Menu** there, then press beside it | The list opens and closes, and the page stays where it was |
| 3 | Open a fast track and choose another chapter. Turn the phone on its side and open **Menu** | The chapter's heading is below the header. All links can be reached |
| 4 | Look at the end of the page | One low row: © 2026 HS-SSOM and Privacy |
| 5 | On a computer, open the home page signed in, then signed out | Your links in one row, then **Sign in** and **Sign up** |

## Cost Impact

**USD 0**, at idle and at light load. No new service, resource, library, or stored data. Billable dimensions touched: the
delivery of web files, which stay about the same size, and the account read above, which an unknown address may now cause
for a member.

## Assumptions

- "Copywrite" means the copyright line, and "mobile" means every window too narrow for the row of links, tablets included.
- The school's name in the copyright line is the one the site shows today. The owner gave no other.
- Real phones behave as the design expects. Its [list of what was not checked](../../design/header-and-footer.md#not-checked-without-a-real-phone)
  is what the owner's check is for.

## Dependencies

- **[The design](../../design/header-and-footer.md)**, finished on 2026-12-28. The architect is not needed: there is no new
  service, library, or element.
- **[Spec 021](../021-installable-app/spec.md)**: the installed app, the header while a kept sign-in is checked, and what was
  settled [before production](../021-installable-app/spec.md#before-production), which holds for this spec too.

## Done When

It is released to dev, SC-001 to SC-007 have a test or a recorded result, and the owner has been given the check above.
