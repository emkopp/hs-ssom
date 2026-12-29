# Feature Specification: Bright Flame Branding

**Feature Branch**: `008-bright-flame-branding`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "go with C and create a spec 008 to bring this design into the site."

"C" is **Bright Flame**, one of three directions on a private
[design canvas](https://claude.ai/artifact/YBjsLjxk1zNc7ywyTMqhWZ). This spec, not the canvas, says
what is built.

Choices made by the owner on 2026-12-09:

- Link only to what the site has today. The design's "Apply now" becomes "Sign up". Programs,
  Events, Give, and Visit are left out until they exist.
- Launch without photos. The three cards use brand-color panels with the dove.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A visitor gets a bold, warm welcome (Priority: P1)

Someone opens the home page and meets a confident school: a deep flame panel with a large headline,
one clear way to join, three cards about the school and the site, and a closing invitation.

**Why this priority**: It is the first impression and the reason for the feature.

**Independent Test**: Open the home page signed out, then signed in, on a desktop and a phone.

**Acceptance Scenarios**:

1. **Given** a visitor who is not signed in, **When** they open the home page, **Then** they see the
   dove and school name in the header, the headline on a deep flame panel, **Sign up** as the main
   action, and **Sign in** as the second.
2. **Given** that visitor, **When** they scroll, **Then** they find three cards, each with a
   brand-color dove panel, a heading, and text, then a "Ready to start?" band with **Sign up**, then
   the footer.
3. **Given** a signed-in member, **When** they open the home page, **Then** a dark quick-links bar
   leads to the pages they may use, and nothing asks them to sign up or sign in.
4. **Given** any link or button on the page, **When** it is used, **Then** it leads somewhere that
   works.

---

### User Story 2 - Members work in the same style (Priority: P2)

Notes, courses, account, admin, support, and privacy pages take on the new colors, buttons, and
headings, but stay calm enough to work in.

**Why this priority**: Members spend their time here, but the pages already work.

**Independent Test**: Use each page as a student, a teacher, an administrator, and support.

**Acceptance Scenarios**:

1. **Given** any signed-in page, **When** it opens, **Then** it has the new header, footer, colors,
   headings, and rounded buttons, on a light background with no large flame panel.
2. **Given** any task that worked before, **When** a member does it, **Then** it works the same way,
   with the same control names.

---

### User Story 3 - Signing in matches (Priority: P3)

The sign-in, sign-up, and password pages use the new colors and shapes.

**Why this priority**: It completes the impression; those pages can only be partly restyled.

**Independent Test**: Sign up, sign in, and reset a password.

**Acceptance Scenarios**:

1. **Given** a visitor choosing **Sign in** or **Sign up**, **When** the page opens, **Then** its
   logo, colors, and button shape match the site as far as the sign-in service allows.

### Edge Cases

- A 320-pixel-wide screen or text at 200%: the headline shrinks or wraps, cards stack, and nothing
  is cut off.
- A member with few permissions, or an account awaiting approval: the quick-links bar shows only
  what they may open.
- The member's permissions cannot be read: the home page still shows, with a link to Account only.
- The sign-in service is unavailable: the home page shows its content and the current notice.
- Support is viewing as someone else: the support banner stays clearly visible against the new
  colors.
- A long course or note title: shown as typed, never in forced capitals, and wraps.

## Requirements *(mandatory)*

### Functional Requirements

**Style**

- **FR-001**: Every page the project controls MUST use this one set of colors:

  | Name | Value | Use |
  |------|-------|-----|
  | Deep flame | `#B33A06` | Home panel, main buttons, links |
  | Deep flame dark | `#8A2C04` | Hover |
  | Flame | `#FF7F00` | Logo and thin lines; never text |
  | Ink | `#1F1A17` | Text, quick-links bar, footer |
  | Peach | `#FFF1E3` | Card panels, closing band |
  | Light flame | `#FF9A3C` | Footer headings, on Ink only |
  | White | `#FFFFFF` | Page background, text on Deep flame and Ink |

  Existing grays for borders and quiet text, and the error color, stay.
- **FR-002**: The current fonts MUST stay. Headings use the heading font at its heaviest weights.
  Only the home page's main headings are shown in capitals.
- **FR-003**: Buttons MUST have fully rounded ends; cards and panels MUST have large rounded
  corners. Each screen keeps one main action, which may be repeated on the home page.
- **FR-004**: The logo files MUST NOT be stretched or recolored. On Deep flame or Ink, the existing
  white dove is used.

**Every page**

- **FR-005**: The header MUST be white with a Flame line below it, and show the dove, "HS-SSOM", and
  the school's full name; on narrow screens, the dove and "HS-SSOM". Members keep the links they
  have today. Visitors get **Sign in** and **Sign up** on the home page.
  *Changed by [spec 022](../022-header-and-footer/spec.md): the header stays at the top, members have
  their links on every page, behind **Menu** on narrow screens, and visitors get the two buttons on
  Privacy and Page not found too.*
- **FR-006**: The footer MUST be Ink, with the school's name and its links grouped in headed
  columns that stack on narrow screens. It links only to pages that exist, always including Privacy.
  *Replaced by [spec 022](../022-header-and-footer/spec.md): one Ink row with the copyright and
  Privacy, and no columns or headings.*

**Home page**

- **FR-007**: The home page MUST contain, in order: the headline panel, the quick-links bar (members
  only), three cards, the "Ready to start?" band (visitors only), and the footer.
- **FR-008**: The three cards MUST carry the approved "About the school", "For students", and
  "Getting access" text.
- **FR-009**: New wording MUST be approved by the owner before release, and MUST NOT state facts the
  owner has not supplied. Approved by the owner on 2026-12-09, with the footer headings and links in
  [contracts/pages-and-text.md](contracts/pages-and-text.md):

  | Place | Text |
  |-------|------|
  | Headline | Come hungry. Leave on fire. |
  | Line under it | The online home for students of HS-SSOM. *(as now)* |
  | Note under the actions | The school reviews each new account before it can be used. *(as now)* |
  | Closing band | Ready to start? |

- **FR-010**: The site MUST NOT use photographs in this release. A card's panel MUST be replaceable
  by a photo later without changing the layout.

**Sign-in pages**

- **FR-011**: The sign-in service's pages MUST use the new colors and button shape where it allows.
  Anything it cannot show is recorded, not worked around.

**Unchanged**

- **FR-012**: What people can do, who can see what, control names, and stored data MUST NOT change.
- **FR-013**: Pages MUST meet WCAG 2.2 level AA and work from 320 pixels wide and at 200% text size.
- **FR-014**: Everything shown MUST still load from the site's own address, and the site's browser
  security rules MUST NOT be loosened.
- **FR-015**: The [brand style](../../design/README.md) MUST be updated to describe this style,
  so later pages follow it.

### Changes to Spec 003

This replaces spec 003's color set, button and card shapes, header and footer look, and home page
layout, and makes **Sign up**, not **Sign in**, the visitor's main action. The dove panels are the
one exception to its rule against decorative graphics. Its other rules stand.

### Out of Scope

New public pages (Programs, Events, Give, Visit), an application form, intake dates, photos, student
stories, a dark appearance, branded emails, and the course editor and PDF reader (spec 007).

## Access Patterns

None new. The home page uses the existing read of a signed-in member's own account to choose their
links: one read per visit, by that member, of one account. Visitors cause no reads.

## Cost Impact

Billable dimensions touched: file delivery, and the account read above. No new services, fonts, or
stored data. Planning target, not a checked price: USD 0 added at idle and near USD 0 at light load.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor can say the school's name and find how to join within 5 seconds
  (owner judges).
- **SC-002**: Every link and button on the home page and in the footer leads to a working page.
- **SC-003**: An automated accessibility check of the pages it covers reports no serious or critical
  problem, and a keyboard-only pass of the home page and one course succeeds.
- **SC-004**: No page scrolls sideways at 320 pixels wide.
- **SC-005**: A first visit to the home page still transfers no more than 500 KB.
- **SC-006**: The existing sign-in and notes journey passes after release.
- **SC-007**: The owner approves the home, notes, course, and sign-in pages on a desktop and a phone.

## Assumptions

- The design's card titles (worship, learning, outreach) described photos and linked to pages that
  do not exist, so the cards carry the approved home page text instead.
- The design's "Next intake" box is left out because no dates were supplied.
- The quick-links bar is for members only: without Programs, Events, and Give, it would hold nothing
  for visitors that the header does not.
- The current reconstructed logo is used until an original vector file exists.
- Deploys to dev only.

## Dependencies

- Spec 006 (Sign in with Amazon) is in review and changes the home page's words. This is built after
  it merges.
- Spec 007 restyles the course editor and PDF reader. Either can go first; the second follows the
  colors and shapes here.
