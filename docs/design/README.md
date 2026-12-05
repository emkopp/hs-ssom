# Brand style

The school's brand style for this site. Follow it for new pages. The build's rules are in
[spec 003's brand contract](../../specs/003-site-branding/contracts/brand.md), and the
colors, fonts, and sizes the site uses are set in one place:
[tokens.css](../../apps/web/src/styles/tokens.css). The values below explain them; if the
two ever differ, that file is right.

## Contents

| Path | What it is |
|------|------------|
| [mockups/brand-style.html](mockups/brand-style.html) | Brand sheet |
| [mockups/welcome.html](mockups/welcome.html) | Welcome page, as first drawn |
| [mockups/sign-in.html](mockups/sign-in.html) | Sign-in page (approximates Cognito's) |
| [mockups/notes.html](mockups/notes.html) | Notes page, desktop |
| [mockups/notes-phone.html](mockups/notes-phone.html) | Notes page, 390 px phone |
| [assets/](assets/) | Logo files (SVG) and the original image |

The mockups are the first drawings, kept for reference. The built site differs: the home
page replaced the welcome page, the logo has no card around it, and some wording changed.
They are static pictures that load fonts from Google Fonts and write styles inline, so do
not copy their markup into the app.

A copy of the first drawings is also on a private
[design canvas](https://claude.ai/artifact/4cuDTf7hy9sb5BfgiSKFM2). It is not kept in step.

## Direction: warm, clear, focused

The dove carries the energy. The interface stays quiet: white space, near-black text, and
one main orange action on each screen.

## Logo

| File | Use |
|------|-----|
| `assets/logo-full.svg` | The full logo; white or very light backgrounds, with no box around it. Home and sign-in |
| `assets/logo-horizontal.svg` | Dove beside the name on two lines, for wide, short spaces |
| `assets/dove.svg` | The dove alone, in Flame; header mark |
| `assets/dove-white.svg` | The dove alone, in white, for dark or orange backgrounds |
| `assets/favicon.svg` | The dove in a square, for the browser tab |
| `assets/logo-original.png` | The image supplied by the owner, unchanged, for comparison |

- Backgrounds are transparent. Scale the files freely, but do not stretch or recolor them.
- The site uses copies in `apps/web/src/assets/`, `apps/web/public/`, and
  `infra/modules/auth/branding/`. Replace them together.
- Use the full logo only where its lettering stays readable.
- In headers, pair the dove with the name set as text: "Holy Spirit Supernatural" over
  "SCHOOL OF MINISTRY". On phones, use "HS-SSOM".
- At tab-icon size the dove's thin strokes fade. A simpler small mark may be worth drawing.

### How the vector files were made

They are a **reconstruction** from the 489 px original, not the designer's artwork.

- The dove was traced from the image and smoothed. The part of its body that touched the
  lettering was bridged with a drawn curve. Fine tips may differ slightly.
- The lettering was rebuilt in League Spartan Bold (SIL Open Font License), chosen because
  it looks like the original, and fitted to its measurements. The original font is not
  confirmed. The letters are outlines, so the files need no font.
- `logo-horizontal.svg` is a new arrangement. Its school-name line is Ember, not Flame.

If the designer's original vector file turns up, it should replace these.

## Color

Contrast is measured against white and against the page background (Mist).

| Name | Value | Use | On white | On Mist |
|------|-------|-----|----------|---------|
| Flame | `#FF7F00` | Logo and thin accents. Never text | 2.5:1 | 2.4:1 |
| Ember | `#A84E00` | Buttons, links, the school-name line | 5.6:1 | 5.2:1 |
| Ember dark | `#8A4000` | Link and button hover | 7.5:1 | 6.9:1 |
| Ink | `#1F1A17` | Headings and body text | 17.2:1 | 16.0:1 |
| Stone | `#5C534D` | Dates, help text, quiet buttons | 7.5:1 | 7.0:1 |
| Field line | `#8A817A` | Borders of text fields | 3.8:1 | 3.5:1 |
| Line | `#E6E1DC` | Card and divider borders (decoration only) | | |
| Mist | `#F8F6F4` | Page background | | |
| White | `#FFFFFF` | Cards, header, text on Ember | | |
| Alert | `#B3261E` | Errors, always with words | 6.5:1 | 6.1:1 |

## Type

| Role | Font | Size and weight |
|------|------|-----------------|
| Welcome title | Montserrat | 42 px, 700 |
| Page title | Montserrat | 32 px (27 px on phones), 700 |
| Section title | Montserrat | 22 px, 700 |
| Note text | Source Sans 3 | 18 px (17 px on phones), 400 |
| Body, fields, buttons | Source Sans 3 | 17 px; 600 for labels and buttons |
| Dates and detail | Source Sans 3 | 15 px |

Line height is 1.5 for body text. Keep lines near 65 characters. Use sentence case, except
the "SCHOOL OF MINISTRY" line.

## Shape and spacing

- Corner radius: 8 px for buttons and fields, 12 px for cards.
- Buttons and fields: at least 44 px tall; main actions 48 px (52 px on the welcome page).
- Header: white, 4 px Flame line on top, 1 px Line border below.
- Notes column: one column, at most 720 px wide.
- Gaps: 12 px between related items, 24 px between sections.

## Components

| Component | Look |
|-----------|------|
| Primary button | Ember fill, white text |
| Secondary button | White fill, 2 px Ember border, Ember text |
| Quiet button | No fill or border, underlined Stone text. Used for Delete |
| Text field | Visible label above, 1 px Field line border |
| Card | White, 1 px Line border |
| Keyboard focus | 3 px Ink outline, 3 px away from the control |
| Error | Alert color and a sentence saying what happened and what to do |

## Structure rules

Pages must meet WCAG 2.2 level AA. These rules also draw on Universal Design for Learning
and cognitive load ideas, from general knowledge not checked against those sources.

- One main task on each screen.
- The same order everywhere: header, title, main action, content.
- Every field has a visible label. A placeholder never replaces it.
- Everything works from the keyboard, with visible focus.
- Loading, empty, and error states are written out, never shown by color alone.
- Nothing decorative competes with the writing.

## Screens

### Home

Header, then the school's name, one line of purpose, **Sign in** (primary), **Sign up**
(secondary), and the note about approved email addresses. The full logo sits beside them,
and below them on narrow screens, with no card or border. Short headed sections follow. The
words are fixed by the
[approved home page text](../../specs/003-site-branding/contracts/home-page.md).

### Notes

Header with **Sign out**. Title "Your notes", "Other students cannot see your notes.", the
new-note card with **Add**, then notes newest first. Each note shows its text, date, and
**Delete**. **Load more** follows when there are older notes.

| State | Wording | Treatment |
|-------|---------|-----------|
| Loading | "Loading notes…" | Stone text |
| Empty | "No notes yet" | Stone text where the list would be |
| Saving | "Adding…" | Button disabled |
| Deleting | "Deleting…" | Button disabled |
| List failed | "Your notes could not be loaded." | Alert text, then **Retry** |
| Save failed | "The note was not saved. Try again." | Alert text under the field |
| Delete failed | "The note was not deleted. Try again." | Alert text in that note's card |
| Sign-in expired | "Your sign-in has expired." | Alert text, then **Sign in again** as the main action |

### Other screens

Unknown addresses, signing in, and failures use the same header, one title, a written
message, and the way forward where there is one.

### Sign-in pages

Cognito's managed login pages carry the full logo, the dove as the tab icon, Mist
background, Ember buttons and links, and 8 px and 12 px corners, in a light appearance only.
The settings and image files are in
[infra/modules/auth/branding](../../infra/modules/auth/branding/).

What those pages cannot show:

- **Wording.** Cognito does not let it be changed, apart from choosing a language
  ([AWS documentation](https://docs.aws.amazon.com/cognito/latest/developerguide/managed-login-branding.html)).
- **Fonts.** No font setting was found, so the pages keep Cognito's own.

## Not decided

- An original vector logo file. Until one exists, the reconstruction is used.
- An undo or confirmation step for **Delete**.
- A dark appearance. None is designed.
