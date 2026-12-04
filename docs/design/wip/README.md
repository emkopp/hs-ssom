# Design specification (work in progress)

A proposed brand style for HS-SSOM Notes. It is a **draft**: nothing here is approved or
applied to the app, and the project's main documents do not link to it yet.

## Contents

| Path | What it is |
|------|------------|
| [tokens.css](tokens.css) | Colors, fonts, and sizes as CSS variables |
| [mockups/brand-style.html](mockups/brand-style.html) | Brand sheet |
| [mockups/welcome.html](mockups/welcome.html) | Welcome page |
| [mockups/sign-in.html](mockups/sign-in.html) | Sign-in page (approximates Cognito's) |
| [mockups/notes.html](mockups/notes.html) | Notes page, desktop |
| [mockups/notes-phone.html](mockups/notes-phone.html) | Notes page, 390 px phone |
| [assets/](assets/) | Logo files (SVG) and the original image |

Open the mockups in a browser from your computer. They are static pictures of the design:
most buttons do nothing. They load fonts from Google Fonts, and their styles are written
inline, so do not copy their markup into the app. They do not read `tokens.css`: a change
there does not change them.

A copy is also on a private
[design canvas](https://claude.ai/artifact/4cuDTf7hy9sb5BfgiSKFM2). The two are not kept
in step.

## Direction: warm, clear, focused

The dove carries the energy. The interface stays quiet: white space, near-black text, and
one main orange action on each screen.

## Logo

| File | Use |
|------|-----|
| `assets/logo-full.svg` | The full logo; white or very light backgrounds. Welcome and sign-in |
| `assets/logo-horizontal.svg` | Dove beside the name on two lines, for wide, short spaces |
| `assets/dove.svg` | The dove alone, in Flame; header mark |
| `assets/dove-white.svg` | The dove alone, in white, for dark or orange backgrounds |
| `assets/favicon.svg` | The dove in a square, for the browser tab |
| `assets/logo-original.png` | The image supplied by the owner, unchanged, for comparison |

- Backgrounds are transparent. Scale the files freely, but do not stretch or recolor them.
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
- Gaps: 12 to 14 px between related items, 24 px between sections (16 px on phones).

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

These follow WCAG 2.2 level AA, Universal Design for Learning, and cognitive load ideas.
They come from general knowledge and have not been checked against those sources.

- One main task on each screen.
- The same order everywhere: header, title, main action, content.
- Every field has a visible label. A placeholder never replaces it.
- Everything works from the keyboard, with visible focus.
- Loading, empty, and error states are written out, never shown by color alone.
- Nothing decorative competes with the writing.

## Screens

### Welcome

Header, then the title, one line of purpose, **Sign in** (primary), **Sign up**
(secondary), and the note about approved email addresses. The full logo sits in a card
beside them, and below them on narrow screens.

Wording change proposed: drop "A small cloud practice project."

### Sign-in

Cognito's managed login page, with the full logo, Mist background, Ember primary button,
and 8 px and 12 px corners.

- Cognito does not let its wording be changed, apart from choosing a language
  ([AWS documentation](https://docs.aws.amazon.com/cognito/latest/developerguide/managed-login-branding.html)).
- No font setting was found in the branding editor's documentation. Expect Cognito's font.
  The mockup uses Open Sans as a stand-in.
- The mockup's layout and wording are an approximation, not a capture of the real page.

### Notes

Header with **Sign out**. Title "Your notes", the new line "Only you can see these.", the
new-note card with **Add**, then notes newest first. Each note shows its text, date, and
**Delete**. **Load more** follows when there are older notes.

The mockups show only the filled state. The others keep the app's current wording:

| State | Wording | Treatment |
|-------|---------|-----------|
| Loading | "Loading notes…" | Stone text |
| Empty | "No notes yet" | Stone text where the list would be |
| Saving | "Adding…" | Button disabled |
| Deleting | "Deleting…" | Button disabled |
| List failed | "Your notes could not be loaded." | Alert text, then **Retry** |
| Save failed | "The note was not saved. Try again." | Alert text under the field |
| Delete failed | "The note was not deleted. Try again." | Alert text in that note's card |
| Sign-in expired | "Your sign-in has expired." | Alert text, then **Sign in again** |

## Notes for building it

- The site's Content Security Policy does not allow styles inside the page: put styles in
  CSS files.
- Host the fonts with the site instead of loading them from Google, and keep their license
  files with them.
- The sign-in style lives in `aws_cognito_managed_login_branding` in
  `infra/modules/auth/main.tf`, which now uses Cognito's default look. It would take
  settings and image assets instead, released through CI with the usual approval.

## Open questions

- [ ] Is there an original vector logo file? If not, is the reconstruction approved?
- [x] Publish the school's logo in this public repository? The owner decided yes on
      2026-12-04: the school is open to all.
- [ ] Should Delete get an undo or a confirmation step?
- [ ] Approve the two wording changes (welcome and notes)?
- [ ] Is a dark mode wanted? None is designed.

## Moving out of this folder

When the design is settled:

1. Move the specification to `docs/design/` and link it from the main `README.md`.
2. Record any decision that needs approval in a [decision record](../../adr/).
3. Specify and plan the build as its own feature before changing the app.
