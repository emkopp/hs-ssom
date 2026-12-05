# Contract: Pages and Brand Rules

Colors, type, spacing, and components are as in the
[brand style](../../../docs/design/README.md). This lists what the build must keep.

## Page frame

| Part | Rule |
|------|------|
| Header | White, 4 px Flame line above, 1 px Line border below. Dove (decorative) and the name as text, linking home: "Holy Spirit Supernatural" over "SCHOOL OF MINISTRY"; below 600 px wide, "HS-SSOM". One optional action on the right |
| Main | One `h1` on each page |
| Footer | The school's name |

## Pages

| Address | Browser tab title | `h1` | Header action |
|---------|-------------------|------|---------------|
| `/` | Holy Spirit Supernatural School of Ministry | Holy Spirit Supernatural School of Ministry | None |
| `/notes` | Your notes · HS-SSOM | Your notes | Sign out (when signed in) |
| `/auth/callback` | Signing in · HS-SSOM | Signing in | None |
| Any other | Page not found · HS-SSOM | Page not found | None |

Home page content: [home-page.md](home-page.md). On the home page the full logo sits beside
the title, and below it on narrow screens, straight on the page background with no card or
border (owner, 2026-12-05; the draft showed a card). Notes page states and wording: the table under
"Screens" in the draft, with "Other students cannot see your notes." under the title.

## Names that must not change

Buttons and fields: "Sign in", "Sign up", "Sign out", "New note", "Add", "Delete", "Retry",
"Load more", "Sign in again". Each note stays a list item.

## Loading rules

- Fonts, images, and styles come only from the site's own address.
- No inline styles and no `data:` files. The Content Security Policy does not change.
- Text appears in a fallback font until the brand font arrives.

## Sign-in page settings

| Setting | Value |
|---------|-------|
| Appearance | Light only |
| Page background | Mist, no image |
| Form | White, Line border, 12 px corners, full logo at the top |
| Primary button | Ember; Ember dark on hover and press; white text |
| Secondary button | White, Ember border and text |
| Links | Ember; Ember dark on hover |
| Focus outline | Ink |
| Button and field corners | 8 px |
| Field border | Field line |
| Tab icon | The dove favicon (SVG) |
| Text | Ink; help text Stone |
| Selected checkboxes | Ember |
