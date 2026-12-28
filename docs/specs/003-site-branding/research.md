# Research: School Branding

Read on 2026-12-05. Items marked **Unproven** are checked during the work; see
[plan.md](plan.md#unproven-items).

## R1. How to style the app

- **Decision**: Plain CSS files. Design values live in one file of CSS variables ("design
  tokens": named colors and sizes that every style refers to), taken from the draft.
- **Rationale**: The site has few screens. No new framework (III.5), and the Content
  Security Policy already allows only style files from the site.
- **Alternatives**: A utility or component framework: needs an ADR and adds weight.
  Styles written in JavaScript or inline: blocked by the policy.

## R2. Fonts

- **Decision**: Montserrat and Source Sans 3 as **variable** fonts (one file covers all
  weights) from the packages `@fontsource-variable/montserrat` 5.3.0 and
  `@fontsource-variable/source-sans-3` 5.3.1, bundled with the site.
- **Rationale**: Served from the site's own address (FR-007). Both packages are licensed
  OFL-1.1; their license files are published with the site (FR-019). The two basic-Latin
  font files are about 38 KB and 29 KB. A browser downloads other alphabets only when a
  page uses them. Versions meet the 7-day rule of ADR 0009.
- **Alternatives**: Google's font service: contacts another company. Copying font files into
  the repository by hand: no version record. System fonts only: not the brand style.

## R3. Images and the security policy

- **Decision**: The logo files are copied from the draft into the web app. The build is told
  never to turn small files into inline `data:` text.
- **Rationale**: The policy allows images and fonts only from the site (`'self'`). By
  default the build inlines small files as `data:` text, which the policy would block
  (FR-018).
- **Also**: the publishing step names file types; it gains `svg` and `woff2`.

## R4. Weight of a first visit

- **Measured** on dev: the script is 142 KB as sent (compressed). With the two basic-Latin
  fonts, the logo, and a small style file, a first visit is expected near 250 KB, within the
  500 KB target (SC-004).

## R5. Sign-in pages

- **Decision**: Replace "use Cognito's default look" with settings and image files in
  OpenTofu: background Mist, Ember buttons and links, Ink focus outline, 8 px and 12 px
  corners, light appearance only, the full logo on the form, and the dove as the tab icon.
- **Facts**: The branding editor allows colors, corner radius, background, logo, and
  favicon; SVG is accepted for the logo, background, and favicon; an asset is at most about
  1 MB and a request 2 MB
  ([editor](https://docs.aws.amazon.com/cognito/latest/developerguide/managed-login-brandingeditor.html),
  [API](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_CreateManagedLoginBranding.html)).
  Wording cannot be changed, apart from the language. No font setting was found.
- **Setting names**: taken from the dev pool's current default style, read with
  `describe-managed-login-branding-by-client --return-merged-resources` (read-only). This
  avoids designing in the console, which II.1 keeps read-only. The OpenTofu resource has
  `settings` and `asset` blocks (`bytes`, `category`, `color_mode`, `extension`), read from
  the pinned provider's schema.
- **Cost**: the documentation read states no charge for branding; the pool already has the
  plan with managed login.
- **Unproven** (U1, U2, U3, U4): in-place update, no repeated plan changes, CI permissions,
  and how the logo looks.

## R6. Accessibility checks

- **Decision**: Three layers. A unit test computes the contrast of every text and
  background pair in the tokens. The release's browser tests run an automated accessibility
  scan (`@axe-core/playwright` 4.14.1) on the home, not-found, and notes pages, and check
  the 320-pixel width, page weight, and that nothing is requested from other addresses. The
  owner does the keyboard and visual checks.
- **Rationale**: Automated scans find only some problems, so a person still checks. The
  scan reports rule names only, so that note text never reaches a public log.
- **Alternatives**: Running a browser on every pull request: slower checks and a second
  test setup, for a site of four screens. Can be added later.

## R7. Layout

- **Decision**: One page frame (header, main, footer) used by every route. Each page
  supplies its header action, so **Sign out** sits in the header of the notes page. Each
  page sets the browser tab's title.
- **Alternatives**: One header in the root layout that inspects sign-in state: it would tie
  every page to sign-in.
