# Brand style

The school's brand style for this site, **Bright Flame**. Follow it for new pages. It was
set by [spec 008](../specs/008-bright-flame-branding/spec.md), which replaced the colors,
shapes, header, footer, and home page of spec 003. The colors, fonts, and sizes the site uses
are set in one place: [tokens.css](../../apps/web/src/styles/tokens.css). The values below
explain them; if the two ever differ, that file is right.

## Contents

| Path | What it is |
|------|------------|
| [mockups/bright-flame.html](mockups/bright-flame.html) | The chosen design: home page, desktop |
| [mockups/bright-flame.png](mockups/bright-flame.png) | A picture of that page |
| [mockups/teach-and-weeks.html](mockups/teach-and-weeks.html) | Proposed design for [spec 010](../specs/010-teach-and-weeks/spec.md): teaching a class, and its weeks. Open it in a browser and click through |
| [installable-app.md](installable-app.md) | The design for [spec 021](../specs/021-installable-app/spec.md): the app icons, the app on a phone, and "Keep me signed in on this device" |
| [header-and-footer.md](header-and-footer.md) | The design for [spec 022](../specs/022-header-and-footer/spec.md): the header that stays at the top, the menu on phones, and the footer |
| [assets/](assets/) | Logo files (SVG) and the original image |

## The chosen design

The owner chose this design on 2026-12-09, from three directions.

[![Bright Flame home page: white header with the dove, a Deep flame panel with a large headline, an Ink bar of links, three Peach picture cards, a closing band, and an Ink footer](mockups/bright-flame.png)](mockups/bright-flame.png)

It shows the look, not the exact page. The site differs where
[spec 008](../specs/008-bright-flame-branding/spec.md) says so:

- "Apply now" is **Sign up**. Programs, Events, Give, and Visit are left out until they exist,
  and so is the "Next intake" box.
- The cards show the dove instead of photos, and carry the approved text.
- The bar of links is for members only.
- The words in the design are placeholders, apart from the headline and "Ready to start?".

The mockup loads fonts from Google Fonts and writes styles inline, so do not copy its markup
into the app.

## Direction: bold welcome, calm work

The home page is confident: a Deep flame panel, large headlines, and a clear way to join.
The pages where people work stay quiet: white background, near-black text, no large color
panels, and one main action on each screen.

## Logo

| File | Use |
|------|-----|
| `assets/logo-full.svg` | The full logo; white or very light backgrounds, with no box around it. Sign-in pages |
| `assets/logo-horizontal.svg` | Dove beside the name on two lines, for wide, short spaces |
| `assets/dove.svg` | The dove alone, in Flame; header mark |
| `assets/dove-white.svg` | The dove alone, in white, for Deep flame or Ink backgrounds |
| `assets/favicon.svg` | The dove in a square, for the browser tab |
| `assets/app-icon.svg` | The white dove on Deep flame, for the icon on a phone's home screen |
| `assets/app-icon-maskable.svg` | The same with margins, for Android, which cuts icons into its own shapes |
| `assets/logo-original.png` | The image supplied by the owner, unchanged, for comparison |

- Backgrounds are transparent, except the app icons'. Scale the files freely, but do not stretch or recolor them.
- The PNG files that phones use, in `apps/web/public/icons/`, are made from the two app icon SVGs with `npm run icons`.
  Run it after changing either.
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
- `logo-horizontal.svg` is a new arrangement. Its school-name line is Ember (`#A84E00`), the
  link color of the earlier style, not Flame.

If the designer's original vector file turns up, it should replace these.

## Color

| Name | Value | Use |
|------|-------|-----|
| Deep flame | `#B33A06` | Home panel, main buttons, links, the school-name line |
| Deep flame dark | `#8A2C04` | Link and button hover |
| Flame | `#FF7F00` | Logo and thin lines. Never text |
| Ink | `#1F1A17` | Text, quick-links bar, footer |
| Peach | `#FFF1E3` | Card pictures, closing band, support banner |
| Light flame | `#FF9A3C` | Small headings and marks in the fast tracks, on Ink only |
| White | `#FFFFFF` | Page background, cards, text on Deep flame and Ink |
| Stone | `#5C534D` | Dates, help text, quiet buttons |
| Field line | `#8A817A` | Borders of text fields |
| Line | `#E6E1DC` | Card and divider borders (decoration only) |
| Alert | `#B3261E` | Errors, always with words |
| Green | `#1E7B34` | "Read" only, in the fast tracks: always with its white ring and check |
| Ink line | `#4B423C` | Between the blocks of a bar, on Ink (`--color-ink-line`) |

Text pairs meet WCAG AA, which the tests check: Deep flame, Ink, Stone, and Alert on White
and Peach; White on Deep flame and Ink; Light flame on Ink. Flame on White does not.

## Type

| Role | Font | Size and weight |
|------|------|-----------------|
| Home headline | Montserrat | 56 px (34 px on phones), 900, capitals |
| Page title | Montserrat | 32 px (27 px on phones), 900 |
| Section title | Montserrat | 22 px, 800 |
| Note text | Source Sans 3 | 18 px (17 px on phones), 400 |
| Body, fields, buttons | Source Sans 3 | 17 px; 600 for labels and buttons |
| Dates and detail | Source Sans 3 | 15 px |

Line height is 1.5 for body text. Keep lines near 65 characters. Use sentence case. Capitals
are only for the home page's main headings, and the "SCHOOL OF MINISTRY" line. Titles that
people typed are shown as typed.

## Shape and spacing

- Buttons have fully round ends. Fields have 8 px corners; cards and panels 20 px.
- Buttons and fields: at least 44 px tall; main actions 48 px (52 px on the home page). The
  text editor's toolbar buttons are smaller (36 px), so that they fit one row.
- Header: white, with a 4 px Flame line below. It stays at the top: 64 px high, 56 px under 1024 px.
- Footer: one Ink row with the copyright and **Privacy**. Both are in [header-and-footer.md](header-and-footer.md).
- Notes column: one column, at most 720 px wide.
- Gaps: 12 px between related items, 24 px between sections.

## Components

| Component | Look |
|-----------|------|
| Primary button | Deep flame fill, white text |
| Secondary button | White fill, 2 px Deep flame border and text |
| Quiet button | No fill or border, underlined Stone text. Used for Delete |
| On Deep flame or Ink | Primary: white fill, Deep flame text. Secondary: white outline. Add the class `on-dark` to that part of the page |
| Text field | Visible label above, 1 px Field line border |
| Card | White, 1 px Line border |
| Menu | Under 1024 px, a signed-in person's pages: three lines and the word "Menu", which open a white list with a 2 px Ink edge. The present page is on Peach with a Flame line |
| Account button | At the right end of the header: a 36 px Deep flame circle with the person's picture, or their initials until it has loaded and when there is none, or a plain sign for a person. A Flame ring while its panel is open and on Your account |
| Account panel | White, with a 2 px Ink edge: a cross to close, the circle at 80 px (for an approved person with a small round pencil, to their picture), the name, **Your account**, and **Sign out** |
| Picture | Cut to a square from its middle and shown as a circle: 36 px, 80 px, and 96 px on Your account and on a person's page in Admin |
| Section bar | Below the header in Admin, Support, and Your account, on Ink, when there are two pages or more: equal blocks with a title and a small line (title only under 600 px). The present page is on Deep flame, its title underlined. The fast tracks' bars use the same block |
| Keyboard focus | 3 px Ink outline (white on Deep flame and Ink) |
| Error | Alert color and a sentence saying what happened and what to do |

The account button, the panel, and the section bar are drawn and described in
[spec 023's screens](../specs/023-account-and-navigation/contracts/screens.md).

## Structure rules

Pages must meet WCAG 2.2 level AA. These rules also draw on Universal Design for Learning
and cognitive load ideas, from general knowledge not checked against those sources.

- One main task on each screen.
- The same order everywhere: header, title, main action, content.
- Every field has a visible label. A placeholder never replaces it.
- Everything works from the keyboard, with visible focus.
- Loading, empty, and error states are written out, never shown by color alone.
- Nothing decorative competes with the writing. The home page's dove pictures are the one
  decoration.

## Screens

### Home

In order: the header (visitors get **Sign in** and **Sign up**); a Deep flame panel with the
headline, one line of purpose, **Sign up** (primary), **Sign in**, a note, and the white dove;
for members, whose header has their pages or the menu, an Ink bar of the same links in place of those buttons; three cards, each
with a Peach picture of the dove (a photo can replace it later); for visitors, a "Ready to
start?" band; the footer. The words are fixed by the
[approved text](../specs/008-bright-flame-branding/contracts/pages-and-text.md).

### Notes

Hidden from the site since [spec 011](../specs/011-hide-notes/spec.md). This is how they look when
shown.

The signed-in header. Title "Your notes", "Other students cannot see your notes.", the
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

Cognito's managed login pages carry the full logo, the dove as the tab icon, a white
background, Deep flame buttons with round ends, and Deep flame links, in a light appearance
only. The settings and image files are in
[infra/modules/auth/branding](../../infra/modules/auth/branding/).

What those pages cannot show:

- **Wording.** Cognito does not let it be changed, apart from choosing a language
  ([AWS documentation](https://docs.aws.amazon.com/cognito/latest/developerguide/managed-login-branding.html)).
- **Fonts.** No font setting was found, so the pages keep Cognito's own.
- **The header, footer, and Deep flame panel.** Only colors, shapes, and the logo can be set.

## Not decided

- An original vector logo file. Until one exists, the reconstruction is used.
- An undo or confirmation step for **Delete**.
- A dark appearance. None is designed.
