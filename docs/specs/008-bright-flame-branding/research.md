# Research: Bright Flame Branding

## R1. How to change the style

- **Decision**: edit the tokens and the few shared style files. Rename `--color-ember` to
  `--color-deep-flame` (and `-dark`), add `--color-peach` and `--color-flame-light`, and remove
  `--color-mist`: the page background is now white.
- **Rationale**: pages already refer to tokens, so most of them change with no edits of their
  own. A name that no longer describes its color would mislead later work.
- **Alternatives**: keep the old names with new values (confusing); a styling library (a new
  framework, for no gain).

## R2. Contrast

Calculated from FR-001's values; the tests check them exactly.

| Text on background | About | Use |
|--------------------|-------|-----|
| Deep flame on white | 6:1 | Links, secondary buttons |
| White on Deep flame | 6:1 | Home panel, main buttons |
| Deep flame on Peach | 5:1 | Links in cards and the closing band |
| Light flame on Ink | 8:1 | Footer headings |
| White on Ink | 17:1 | Footer, quick-links bar |

Flame on white is about 2.5:1, so it stays for the logo and lines only.

## R3. Dark backgrounds

- **Decision**: on the headline panel, quick-links bar, and footer, the focus outline is white.
  On the panel, the main button is white with Deep flame text, and the second is outlined in
  white.
- **Rationale**: today's Ink outline cannot be seen on Ink, and is under 3:1 on Deep flame
  (WCAG 2.2 AA). A Deep flame button would vanish into the panel.

## R4. Headings and capitals

- **Decision**: use weights 800 and 900 of Montserrat, already downloaded as a variable font.
  Capitals are applied by CSS to the home page's main headings only.
- **Rationale**: no extra download (SC-005). The text in the page stays in sentence case, so
  screen readers and tests read it normally.

## R5. The same button name more than once

- **Decision**: the headline panel and closing band are named regions of the page, and tests
  look for buttons inside a region.
- **Rationale**: visitors now see "Sign up" in the header, panel, and band. A browser test that
  expects one match fails, as happened after spec 006.

## R6. Building with spec 007

- **Decision**: shared styles first, then 007's components, then the rest. 007's new styles use
  tokens only.
- **Rationale**: 007 then looks right the first time and is not restyled afterwards. The one
  clash is the global button style, which 007's icon toolbar must override.

## R7. Sign-in pages

- **Decision**: change colors and button corners in `branding/settings.json`. The logo files and
  field corners stay.
- **Not checked**: the largest button corner the service accepts. Start at 22 px (half a button's
  height, so fully round); if the release refuses it, lower it. Wording and fonts cannot be
  changed there, as recorded in spec 003.
